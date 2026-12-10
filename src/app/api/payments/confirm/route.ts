import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  BookingConfirmationError,
  confirmBookingTransaction,
} from "@/lib/bookingEngine";
import { verifyHoldPaymentAuthorization } from "@/lib/paymentVerification";
import {
  attachAuthorizedBookingCookie,
  readGuestSession,
  readOwnerToken,
} from "@/lib/guestSession";
import { checkRateLimit, getClientIdentifier, verifySameOrigin } from "@/lib/security";

const ConfirmSchema = z.object({
  holdId: z.string().min(1),
  paymentIntentId: z.string().min(1),
  intentToken: z.string().min(16),
  provider: z.enum(["stripe", "stripe_sandbox"]).optional(),
  roomId: z.string().min(1),
  ratePlanId: z.string().min(1),
  checkIn: z.string().min(8),
  checkOut: z.string().min(8),
  adults: z.number().int().min(1).max(6),
  children: z.number().int().min(0).max(4),
  climate: z.enum(["AC", "NON_AC"]),
  guestName: z.string().trim().min(2).max(120),
  guestEmail: z.string().trim().email().max(160),
  specialRequests: z.string().trim().max(500).optional(),
  cardBrand: z.enum(["Visa", "Mastercard", "Amex"]).default("Visa"),
  cardLast4: z
    .string()
    .trim()
    .regex(/^\d{4}$/)
    .default("4242"),
});

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const rl = checkRateLimit(`confirm:${getClientIdentifier(request)}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many payment confirmation attempts. Please wait." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }
  try {
    const body = await request.json();
    const parsed = ConfirmSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payment confirmation payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const session = readGuestSession(request);
    const ownerToken = readOwnerToken(request);
    const caller = {
      guestUserId: session?.userId,
      ownerToken: ownerToken ?? undefined,
    };

    const authResult = await verifyHoldPaymentAuthorization({
      holdId: data.holdId,
      paymentIntentId: data.paymentIntentId,
      intentToken: data.intentToken,
      clientProvider: data.provider,
      caller,
      fallbackCardBrand: data.cardBrand,
      fallbackCardLast4: data.cardLast4,
    });
    if (!authResult.ok) {
      return NextResponse.json(
        { error: authResult.error, ...(authResult.code ? { code: authResult.code } : {}) },
        { status: authResult.statusCode }
      );
    }

    const idempotencyKey =
      request.headers.get("idempotency-key") ?? authResult.hold.holdId;

    const reservation = await confirmBookingTransaction({
      idempotencyKey,
      holdId: authResult.hold.holdId,
      requireHold: true,
      caller,
      roomId: data.roomId,
      ratePlanId: data.ratePlanId,
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      adults: data.adults,
      children: data.children,
      climate: data.climate,
      guestName: data.guestName,
      guestEmail: data.guestEmail,
      specialRequests: data.specialRequests,
      paymentIntentId: data.paymentIntentId,
      webhookEventId: `evt_${crypto.createHash("sha256").update(data.paymentIntentId).digest("hex").slice(0, 16)}`,
      provider: authResult.provider,
      cardBrand: authResult.cardBrand,
      cardLast4: authResult.cardLast4,
    });

    const response = NextResponse.json({ reservation }, { status: 201 });
    attachAuthorizedBookingCookie(request, response, reservation.confirmationCode);
    return response;
  } catch (err) {
    if (err instanceof BookingConfirmationError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    console.error("[POST /api/payments/confirm] Unexpected error:", err);
    return NextResponse.json({ error: "Payment confirmation failed" }, { status: 409 });
  }
}
