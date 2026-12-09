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
import { attachAuthorizedBookingCookie } from "@/lib/guestSession";
import { checkRateLimit, getClientIdentifier, verifySameOrigin } from "@/lib/security";

const ConfirmSchema = z.object({
  holdId: z.string().min(1),
  paymentIntentId: z.string().min(1),
  intentToken: z.string().min(16),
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
  paymentMethod: z.enum(["UPI", "CARD"]).default("UPI"),
  upiUtr: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{0,24}$/)
    .optional(),
  cardBrand: z.enum(["UPI", "Visa", "Mastercard", "Amex"]).optional(),
  cardLast4: z
    .string()
    .trim()
    .regex(/^\d{4}$/)
    .optional(),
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

    const idempotencyKey =
      request.headers.get("idempotency-key") ?? data.holdId;

    const cleanUtr = data.upiUtr?.trim() ?? "";
    const last4 =
      data.paymentMethod === "UPI"
        ? cleanUtr.length >= 4
          ? cleanUtr.slice(-4)
          : "1930"
        : data.cardLast4 ?? "4242";

    const reservation = await confirmBookingTransaction({
      idempotencyKey,
      holdId: data.holdId,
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
      provider: data.paymentMethod === "UPI" ? "upi_gateway" : "stripe_sandbox",
      cardBrand: data.paymentMethod === "UPI" ? "UPI" : data.cardBrand ?? "Visa",
      cardLast4: last4,
    });

    const response = NextResponse.json({ reservation }, { status: 201 });
    attachAuthorizedBookingCookie(request, response, reservation.confirmationCode);
    return response;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Payment confirmation failed";
    return NextResponse.json({ error: msg }, { status: 409 });
  }
}
