import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAtomicHold, releaseHoldById } from "@/lib/bookingEngine";
import {
  attachOwnerTokenCookie,
  generateOwnerToken,
  isPmsAuthorized,
  readGuestSession,
  readOwnerToken,
} from "@/lib/guestSession";
import { checkRateLimit, getClientIdentifier, verifySameOrigin } from "@/lib/security";

const HoldSchema = z.object({
  roomId: z.string().min(1),
  ratePlanId: z.string().min(1),
  checkIn: z.string().min(8),
  checkOut: z.string().min(8),
  adults: z.number().int().min(1).max(6).default(2),
  children: z.number().int().min(0).max(4).default(0),
  climate: z.enum(["AC", "NON_AC"]).default("AC"),
});

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const rl = checkRateLimit(`holds:${getClientIdentifier(request)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many hold requests. Please wait shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Malformed JSON body" }, { status: 400 });
  }

  const parsed = HoldSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid hold request", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const session = readGuestSession(request);
    const existingOwner = readOwnerToken(request);
    const ownerToken = existingOwner ?? generateOwnerToken();

    const result = await createAtomicHold({
      ...parsed.data,
      guestUserId: session?.userId,
      ownerToken,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }

    const response = NextResponse.json(result.hold, { status: 201 });
    if (!existingOwner) {
      attachOwnerTokenCookie(request, response, ownerToken);
    }
    return response;
  } catch (err) {
    console.error("[POST /api/holds] Unexpected error:", err);
    return NextResponse.json({ error: "Could not lock inventory right now" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const rl = checkRateLimit(`holds_del:${getClientIdentifier(request)}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const holdId = request.nextUrl.searchParams.get("holdId");
  if (!holdId) {
    return NextResponse.json({ error: "holdId query param required" }, { status: 400 });
  }

  const session = readGuestSession(request);
  const ownerToken = readOwnerToken(request);
  const status = await releaseHoldById(holdId, {
    guestUserId: session?.userId,
    ownerToken: ownerToken ?? undefined,
    isPms: isPmsAuthorized(request),
  });

  if (status === "forbidden") {
    return NextResponse.json({ error: "Not authorized to release this hold" }, { status: 403 });
  }
  return NextResponse.json({ released: status === "released" });
}
