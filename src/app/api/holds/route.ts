import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAtomicHold, releaseHoldById } from "@/lib/bookingEngine";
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
  try {
    const body = await request.json();
    const parsed = HoldSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid hold request", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await createAtomicHold(parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }

    return NextResponse.json(result.hold, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Malformed JSON body" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const holdId = request.nextUrl.searchParams.get("holdId");
  if (!holdId) {
    return NextResponse.json({ error: "holdId query param required" }, { status: 400 });
  }
  const released = await releaseHoldById(holdId);
  return NextResponse.json({ released });
}
