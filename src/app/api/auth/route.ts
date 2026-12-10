import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureDemoGuestUser, hashPassword, verifyPassword } from "@/lib/auth";
import {
  attachGuestSessionCookie,
  clearGuestSessionCookies,
  readGuestSession,
} from "@/lib/guestSession";
import {
  checkRateLimit,
  getClientIdentifier,
  stripControlChars,
  verifySameOrigin,
} from "@/lib/security";

const DUMMY_SCRYPT_HASH = `scrypt:${"00".repeat(16)}:${"00".repeat(64)}`;

const AuthActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("signup"),
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(160),
    password: z.string().min(8).max(128),
  }),
  z.object({
    action: z.literal("login"),
    email: z.string().trim().email().max(160),
    password: z.string().min(1).max(128),
  }),
  z.object({
    action: z.literal("demo"),
  }),
]);

export async function GET(request: NextRequest) {
  const session = readGuestSession(request);
  if (!session) {
    return NextResponse.json({ user: null });
  }

  const user = await prisma.guestUser.findUnique({
    where: { id: session.userId },
    select: { id: true, name: true, email: true, avatarUrl: true, isDemo: true },
  });

  return NextResponse.json({ user: user ?? null });
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const clientIp = getClientIdentifier(request);
  const rl = checkRateLimit(`guest_auth:${clientIp}`, 15, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many authentication attempts. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = AuthActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Please provide valid authentication details (8+ char password).",
        },
        { status: 400 }
      );
    }

    if (parsed.data.action === "demo") {
      const demo = await ensureDemoGuestUser();
      const user = {
        id: demo.id,
        name: demo.name,
        email: demo.email,
        avatarUrl: demo.avatarUrl,
        isDemo: demo.isDemo,
      };
      const res = NextResponse.json({ user });
      attachGuestSessionCookie(request, res, user);
      return res;
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();

    if (parsed.data.action === "signup") {
      // Derive scrypt hash upfront so existing vs new accounts exhibit uniform response timing.
      const passwordHash = hashPassword(parsed.data.password);
      const existing = await prisma.guestUser.findUnique({
        where: { email: normalizedEmail },
      });
      if (existing) {
        return NextResponse.json(
          {
            error:
              "Unable to complete registration with those details. Please check your input or sign in.",
          },
          { status: 400 }
        );
      }

      const created = await prisma.guestUser.create({
        data: {
          name: stripControlChars(parsed.data.name),
          email: normalizedEmail,
          passwordHash,
          avatarUrl: null,
          isDemo: false,
        },
        select: { id: true, name: true, email: true, avatarUrl: true, isDemo: true },
      });

      const res = NextResponse.json({ user: created }, { status: 201 });
      attachGuestSessionCookie(request, res, created);
      return res;
    }

    const found = await prisma.guestUser.findUnique({
      where: { email: normalizedEmail },
    });
    const passwordMatches = verifyPassword(
      parsed.data.password,
      found?.passwordHash ?? DUMMY_SCRYPT_HASH
    );
    if (!found || !passwordMatches) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const user = {
      id: found.id,
      name: found.name,
      email: found.email,
      avatarUrl: found.avatarUrl,
      isDemo: found.isDemo,
    };
    const res = NextResponse.json({ user });
    attachGuestSessionCookie(request, res, user);
    return res;
  } catch {
    return NextResponse.json({ error: "Malformed JSON body" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const res = NextResponse.json({ user: null });
  clearGuestSessionCookies(res);
  return res;
}
