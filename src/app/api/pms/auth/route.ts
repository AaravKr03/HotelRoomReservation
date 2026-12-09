import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  attachPmsSessionCookie,
  clearPmsSessionCookie,
  isPmsAuthorized,
  isPmsConfigured,
  verifyPmsCredentials,
} from "@/lib/guestSession";
import {
  checkRateLimit,
  getClientIdentifier,
  verifySameOrigin,
} from "@/lib/security";

const AuthSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
});

export async function GET(request: NextRequest) {
  return NextResponse.json({ authorized: isPmsAuthorized(request) });
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  if (!isPmsConfigured()) {
    return NextResponse.json(
      { error: "Staff portal credentials are not configured on the server" },
      { status: 503 }
    );
  }

  const clientIp = getClientIdentifier(request);
  const rl = checkRateLimit(`pms_auth_fail:${clientIp}`, 5, 15 * 60_000, false);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many failed staff login attempts. Locked for 15 minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = AuthSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Staff username and password are required" },
        { status: 400 }
      );
    }

    if (!verifyPmsCredentials(parsed.data.username, parsed.data.password)) {
      checkRateLimit(`pms_auth_fail:${clientIp}`, 5, 15 * 60_000, true);
      return NextResponse.json({ error: "Invalid staff credentials" }, { status: 401 });
    }

    const res = NextResponse.json({ authorized: true });
    attachPmsSessionCookie(request, res, parsed.data.username.trim());
    return res;
  } catch {
    return NextResponse.json({ error: "Malformed JSON body" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const res = NextResponse.json({ authorized: false });
  clearPmsSessionCookie(res);
  return res;
}
