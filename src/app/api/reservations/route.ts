import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { HOTEL_ROOMS } from "@/data/hotels";
import { calculatePriceBreakdown } from "@/lib/pricing";
import {
  confirmBookingTransaction,
  getActiveHold,
  listReservationsForGuest,
  verifyIntentToken,
} from "@/lib/bookingEngine";
import {
  attachAuthorizedBookingCookie,
  readAuthorizedBookingCodes,
  readGuestSession,
  readOwnerToken,
} from "@/lib/guestSession";
import { checkRateLimit, getClientIdentifier, verifySameOrigin } from "@/lib/security";

const ReservationSchema = z.object({
  holdId: z.string().min(1),
  paymentIntentId: z.string().min(1),
  intentToken: z.string().min(16),
  roomId: z.string().min(1),
  ratePlanId: z.string().min(1),
  checkIn: z.string().min(8),
  checkOut: z.string().min(8),
  adults: z.number().int().min(1).max(6).default(2),
  children: z.number().int().min(0).max(4).default(0),
  climate: z.enum(["AC", "NON_AC"]).default("AC"),
  guestName: z.string().trim().min(2).max(120),
  guestEmail: z.string().trim().email().max(160),
  specialRequests: z.string().trim().max(500).optional(),
  paymentLast4: z.string().regex(/^\d{4}$/).optional(),
  paymentBrand: z.string().max(32).optional(),
});

export async function GET(request: NextRequest) {
  const session = readGuestSession(request);
  const ownerToken = readOwnerToken(request);
  const codes = readAuthorizedBookingCodes(request);

  const reservations = await listReservationsForGuest({
    userId: session?.userId,
    ownerToken: ownerToken ?? undefined,
    codes,
  });
  return NextResponse.json({ reservations });
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const rl = checkRateLimit(`reservations_post:${getClientIdentifier(request)}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many booking attempts. Please wait." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const idempotencyKey =
      request.headers.get("idempotency-key") ??
      `idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const body = await request.json();
    const parsed = ReservationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Missing payment authorization or invalid payload" },
        { status: 400 }
      );
    }

    const room = HOTEL_ROOMS.find((r) => r.id === parsed.data.roomId);
    if (!room) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }
    const plan =
      room.ratePlans.find((p) => p.id === parsed.data.ratePlanId) ?? room.ratePlans[0];
    const breakdown = calculatePriceBreakdown(
      room,
      plan,
      parsed.data.checkIn,
      parsed.data.checkOut,
      1,
      parsed.data.climate
    );

    if (
      !verifyIntentToken(
        {
          holdId: parsed.data.holdId,
          paymentIntentId: parsed.data.paymentIntentId,
          amountMinor: breakdown.totalMinor,
        },
        parsed.data.intentToken
      )
    ) {
      return NextResponse.json(
        { error: "Unauthorized reservation request: invalid payment token" },
        { status: 403 }
      );
    }

    const hold = await getActiveHold(parsed.data.holdId);
    const session = readGuestSession(request);
    const ownerToken = readOwnerToken(request);
    if (hold) {
      const userOwns = Boolean(
        session?.userId && hold.guestUserId && hold.guestUserId === session.userId
      );
      const tokenOwns = Boolean(
        ownerToken && hold.ownerToken && hold.ownerToken === ownerToken
      );
      if ((hold.guestUserId || hold.ownerToken) && !userOwns && !tokenOwns) {
        return NextResponse.json(
          { error: "Not authorized to convert this inventory hold" },
          { status: 403 }
        );
      }
    }

    const record = await confirmBookingTransaction({
      ...parsed.data,
      guestUserId: session?.userId ?? hold?.guestUserId ?? undefined,
      ownerToken: ownerToken ?? (hold?.ownerToken || undefined),
      idempotencyKey,
      cardBrand: parsed.data.paymentBrand,
      cardLast4: parsed.data.paymentLast4,
    });

    const response = NextResponse.json(record, { status: 201 });
    attachAuthorizedBookingCookie(request, response, record.confirmationCode);
    return response;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to confirm booking";
    return NextResponse.json({ error: msg }, { status: 409 });
  }
}
