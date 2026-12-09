import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { HOTEL_ROOMS } from "@/data/hotels";
import { calculatePriceBreakdown } from "@/lib/pricing";
import {
  confirmBookingTransaction,
  getActiveHold,
  verifyIntentToken,
} from "@/lib/bookingEngine";
import {
  attachAuthorizedBookingCookie,
  readGuestSession,
  readOwnerToken,
} from "@/lib/guestSession";
import { checkRateLimit, getClientIdentifier, verifySameOrigin } from "@/lib/security";
import {
  isStripeConfigured,
  verifyStripePaymentIntentSucceeded,
} from "@/lib/stripeServer";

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
    const room = HOTEL_ROOMS.find((r) => r.id === data.roomId);
    if (!room) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }
    const plan =
      room.ratePlans.find((p) => p.id === data.ratePlanId) ?? room.ratePlans[0];
    const breakdown = calculatePriceBreakdown(
      room,
      plan,
      data.checkIn,
      data.checkOut,
      1,
      data.climate
    );

    const tokenValid = verifyIntentToken(
      {
        holdId: data.holdId,
        paymentIntentId: data.paymentIntentId,
        amountMinor: breakdown.totalMinor,
      },
      data.intentToken
    );
    if (!tokenValid) {
      return NextResponse.json(
        { error: "Invalid or tampered payment authorization token" },
        { status: 403 }
      );
    }

    const hold = await getActiveHold(data.holdId);
    if (!hold || (hold.status !== "ACTIVE" && hold.status !== "CONVERTED")) {
      return NextResponse.json(
        { error: "Inventory hold expired before confirmation" },
        { status: 409 }
      );
    }

    const session = readGuestSession(request);
    const ownerToken = readOwnerToken(request);
    const userOwns = Boolean(
      session?.userId && hold.guestUserId && hold.guestUserId === session.userId
    );
    const tokenOwns = Boolean(
      ownerToken && hold.ownerToken && hold.ownerToken === ownerToken
    );
    if ((hold.guestUserId || hold.ownerToken) && !userOwns && !tokenOwns) {
      return NextResponse.json(
        { error: "Not authorized to confirm this hold" },
        { status: 403 }
      );
    }

    let cardBrand: string = data.cardBrand;
    let cardLast4: string = data.cardLast4;
    let provider: "stripe" | "stripe_sandbox" = "stripe_sandbox";

    if (
      data.provider === "stripe" &&
      isStripeConfigured()
    ) {
      const verified = await verifyStripePaymentIntentSucceeded(
        data.paymentIntentId,
        breakdown.totalMinor,
        data.holdId
      );
      if (!verified.ok) {
        return NextResponse.json({ error: verified.error }, { status: 402 });
      }
      cardBrand = verified.cardBrand;
      cardLast4 = verified.cardLast4;
      provider = "stripe";
    }

    const idempotencyKey =
      request.headers.get("idempotency-key") ?? data.holdId;

    const reservation = await confirmBookingTransaction({
      idempotencyKey,
      holdId: data.holdId,
      guestUserId: session?.userId ?? hold.guestUserId ?? undefined,
      ownerToken: ownerToken ?? (hold.ownerToken || undefined),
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
      provider,
      cardBrand,
      cardLast4,
    });

    const response = NextResponse.json({ reservation }, { status: 201 });
    attachAuthorizedBookingCookie(request, response, reservation.confirmationCode);
    return response;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Payment confirmation failed";
    return NextResponse.json({ error: msg }, { status: 409 });
  }
}
