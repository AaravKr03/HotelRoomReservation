import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { HOTEL_ROOMS } from "@/data/hotels";
import { calculatePriceBreakdown, type ClimateChoice } from "@/lib/pricing";
import {
  assertHoldOwnership,
  BookingConfirmationError,
  getActiveHold,
  signIntentToken,
  validateStayDates,
} from "@/lib/bookingEngine";
import { readGuestSession, readOwnerToken } from "@/lib/guestSession";
import { checkRateLimit, getClientIdentifier, verifySameOrigin } from "@/lib/security";
import { createStripePaymentIntent, isStripeConfigured } from "@/lib/stripeServer";

const IntentSchema = z.object({
  holdId: z.string().min(1),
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
  const rl = checkRateLimit(`intent:${getClientIdentifier(request)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many payment intent requests" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = IntentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payment intent request" }, { status: 400 });
    }

    const activeHold = await getActiveHold(parsed.data.holdId);
    if (!activeHold || activeHold.status !== "ACTIVE" || activeHold.expiresAt <= new Date()) {
      return NextResponse.json(
        { error: "Room hold has expired or is invalid. Please re-select your suite." },
        { status: 409 }
      );
    }

    const session = readGuestSession(request);
    const ownerToken = readOwnerToken(request);
    assertHoldOwnership(activeHold, {
      guestUserId: session?.userId,
      ownerToken: ownerToken ?? undefined,
    });

    if (
      parsed.data.roomId !== activeHold.roomTypeId ||
      parsed.data.ratePlanId !== activeHold.ratePlanId ||
      parsed.data.checkIn !== activeHold.checkIn ||
      parsed.data.checkOut !== activeHold.checkOut ||
      parsed.data.adults !== activeHold.adults ||
      parsed.data.children !== activeHold.children ||
      parsed.data.climate !== activeHold.climate
    ) {
      return NextResponse.json(
        { error: "Payment request details do not match locked inventory hold" },
        { status: 409 }
      );
    }

    const dateCheck = validateStayDates(activeHold.checkIn, activeHold.checkOut);
    if (!dateCheck.ok) {
      return NextResponse.json({ error: dateCheck.error }, { status: 400 });
    }

    const room = HOTEL_ROOMS.find((r) => r.id === activeHold.roomTypeId);
    if (!room) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    const plan =
      room.ratePlans.find((p) => p.id === activeHold.ratePlanId) ?? room.ratePlans[0];
    const breakdown = calculatePriceBreakdown(
      room,
      plan,
      activeHold.checkIn,
      activeHold.checkOut,
      1,
      activeHold.climate as ClimateChoice
    );

    const stripeEnabled =
      isStripeConfigured() &&
      Boolean(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim().startsWith("pk_"));

    let paymentIntentId: string;
    let clientSecret: string;
    let provider: "stripe" | "stripe_sandbox" = "stripe_sandbox";

    if (stripeEnabled) {
      const pi = await createStripePaymentIntent({
        amountMinor: breakdown.totalMinor,
        holdId: activeHold.holdId,
        roomId: room.id,
        ratePlanId: plan.id,
        description: `Avelo Stays: ${room.name} (${activeHold.checkIn} to ${activeHold.checkOut})`,
      });
      paymentIntentId = pi.paymentIntentId;
      clientSecret = pi.clientSecret;
      provider = "stripe";
    } else {
      paymentIntentId = `pi_${crypto.randomBytes(8).toString("hex")}`;
      clientSecret = `${paymentIntentId}_secret_${crypto.randomBytes(8).toString("hex")}`;
    }

    const intentToken = signIntentToken({
      holdId: activeHold.holdId,
      paymentIntentId,
      amountMinor: breakdown.totalMinor,
    });

    return NextResponse.json({
      provider,
      paymentIntentId,
      clientSecret,
      intentToken,
      amountMinor: breakdown.totalMinor,
      currency: "USD",
    });
  } catch (err) {
    if (err instanceof BookingConfirmationError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    const message = err instanceof Error ? err.message : "Malformed JSON body";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
