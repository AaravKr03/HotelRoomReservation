import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  BookingConfirmationError,
  confirmBookingTransaction,
  listReservationsForGuest,
} from "@/lib/bookingEngine";
import { verifyHoldPaymentAuthorization } from "@/lib/paymentVerification";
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
  provider: z.enum(["stripe", "stripe_sandbox"]).optional(),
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

    const session = readGuestSession(request);
    const ownerToken = readOwnerToken(request);
    const caller = {
      guestUserId: session?.userId,
      ownerToken: ownerToken ?? undefined,
    };

    const authResult = await verifyHoldPaymentAuthorization({
      holdId: parsed.data.holdId,
      paymentIntentId: parsed.data.paymentIntentId,
      intentToken: parsed.data.intentToken,
      clientProvider: parsed.data.provider,
      caller,
      fallbackCardBrand: parsed.data.paymentBrand,
      fallbackCardLast4: parsed.data.paymentLast4,
    });
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error, ...(authResult.code ? { code: authResult.code } : {}) },
        { status: authResult.statusCode }
      );
    }

    const record = await confirmBookingTransaction({
      ...parsed.data,
      holdId: authResult.hold.holdId,
      requireHold: true,
      caller,
      idempotencyKey,
      provider: authResult.provider,
      cardBrand: authResult.cardBrand,
      cardLast4: authResult.cardLast4,
    });

    const response = NextResponse.json(record, { status: 201 });
    attachAuthorizedBookingCookie(request, response, record.confirmationCode);
    return response;
  } catch (err) {
    if (err instanceof BookingConfirmationError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    console.error("[POST /api/reservations] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to confirm reservation right now." },
      { status: 409 }
    );
  }
}
