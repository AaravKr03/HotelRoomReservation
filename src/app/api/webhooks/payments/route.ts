import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { HOTEL_ROOMS } from "@/data/hotels";
import { calculatePriceBreakdown, type ClimateChoice } from "@/lib/pricing";
import {
  BookingConfirmationError,
  confirmBookingTransaction,
  findExistingReservationForWebhook,
  getActiveHold,
  verifyWebhookSignature,
} from "@/lib/bookingEngine";
import {
  getActivePaymentProvider,
  isStripeConfigured,
  verifyStripePaymentIntentSucceeded,
  verifyStripeWebhookSignature,
} from "@/lib/stripeServer";

const CustomWebhookSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal("payment_intent.succeeded"),
  paymentIntentId: z.string().min(1),
  holdId: z.string().min(1),
  idempotencyKey: z.string().min(1),
  amountMinor: z.number().int().positive().optional(),
  currency: z.string().optional(),
  guestName: z.string().trim().min(2).max(120),
  guestEmail: z.string().trim().email().max(160),
  specialRequests: z.string().trim().max(500).optional(),
  provider: z.enum(["stripe_sandbox", "stripe"]).optional(),
  cardBrand: z.string().max(32).optional(),
  cardLast4: z.string().regex(/^[A-Za-z0-9]{4}$/).optional(),
});

const StripeBaseEventSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  data: z
    .object({
      object: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
});

const StripePaymentSucceededSchema = z.object({
  id: z.string().min(1),
  type: z.literal("payment_intent.succeeded"),
  data: z.object({
    object: z.object({
      id: z.string().min(1),
      metadata: z
        .object({
          holdId: z.string().min(1).optional(),
          guestName: z.string().optional(),
          guestEmail: z.string().optional(),
        })
        .optional(),
    }),
  }),
});

export async function POST(request: NextRequest) {
  // 1. Verify webhook signature unconditionally
  const rawBody = await request.text();
  const stripeSignature = request.headers.get("stripe-signature");
  const aveloSignature = request.headers.get("x-avelo-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";

  const validStripe = Boolean(
    stripeSignature &&
      webhookSecret &&
      verifyStripeWebhookSignature(rawBody, stripeSignature, webhookSecret)
  );
  const validAvelo = Boolean(
    aveloSignature && verifyWebhookSignature(rawBody, aveloSignature)
  );

  if (!validStripe && !validAvelo) {
    return NextResponse.json(
      { error: "Unauthorized webhook signature" },
      { status: 401 }
    );
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Malformed JSON webhook body" }, { status: 400 });
  }

  try {
    if (validStripe) {
      // 2. Confirm expected Stripe event type
      const baseEvent = StripeBaseEventSchema.safeParse(rawJson);
      if (!baseEvent.success) {
        return NextResponse.json({ error: "Invalid Stripe event envelope" }, { status: 400 });
      }
      if (baseEvent.data.type !== "payment_intent.succeeded") {
        return NextResponse.json(
          { received: true, ignored: true, eventType: baseEvent.data.type },
          { status: 200 }
        );
      }

      const parsed = StripePaymentSucceededSchema.safeParse(rawJson);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Malformed payment_intent.succeeded payload" },
          { status: 400 }
        );
      }

      const webhookEventId = parsed.data.id;
      const paymentIntentId = parsed.data.data.object.id;
      const meta = parsed.data.data.object.metadata;
      const expectedHoldId = meta?.holdId;

      if (!expectedHoldId) {
        return NextResponse.json(
          { error: "PaymentIntent missing required holdId metadata" },
          { status: 400 }
        );
      }

      // Handle duplicate webhook deliveries safely before contacting Stripe/mutating DB
      const duplicate = await findExistingReservationForWebhook({
        webhookEventId,
        paymentIntentId,
        idempotencyKey: expectedHoldId,
      });
      if (duplicate) {
        return NextResponse.json(
          { received: true, duplicate: true, reservation: duplicate },
          { status: 200 }
        );
      }

      // 3-6 (cont.). Load canonical hold for expected amount, currency, and holdId check
      const hold = await getActiveHold(expectedHoldId);
      if (!hold || hold.status !== "ACTIVE" || hold.expiresAt <= new Date()) {
        const alreadyConverted = await findExistingReservationForWebhook({
          paymentIntentId,
          idempotencyKey: expectedHoldId,
        });
        if (alreadyConverted) {
          return NextResponse.json(
            { received: true, duplicate: true, reservation: alreadyConverted },
            { status: 200 }
          );
        }
        return NextResponse.json(
          { error: "Inventory hold is missing or expired" },
          { status: 409 }
        );
      }

      const room = HOTEL_ROOMS.find((r) => r.id === hold.roomTypeId);
      if (!room) {
        return NextResponse.json({ error: "Room type not found for hold" }, { status: 404 });
      }
      const plan =
        room.ratePlans.find((p) => p.id === hold.ratePlanId) ?? room.ratePlans[0];
      const breakdown = calculatePriceBreakdown(
        room,
        plan,
        hold.checkIn,
        hold.checkOut,
        1,
        hold.climate as ClimateChoice
      );

      // 3, 4, 5, 6. Independently retrieve & verify PaymentIntent with Stripe API
      if (!isStripeConfigured()) {
        return NextResponse.json(
          { error: "STRIPE_SECRET_KEY is required to verify Stripe webhooks" },
          { status: 503 }
        );
      }

      const verified = await verifyStripePaymentIntentSucceeded(
        paymentIntentId,
        breakdown.totalMinor,
        hold.holdId,
        "usd"
      );
      if (!verified.ok) {
        return NextResponse.json({ error: verified.error }, { status: verified.statusCode });
      }

      // 7. Only then perform transactional reservation confirmation
      const reservation = await confirmBookingTransaction({
        idempotencyKey: hold.holdId,
        holdId: hold.holdId,
        requireHold: true,
        caller: { trustedWebhook: true },
        guestName: meta?.guestName?.trim() || "Verified Stripe Guest",
        guestEmail: meta?.guestEmail?.trim() || "guest@stripe-verified.local",
        paymentIntentId,
        webhookEventId,
        provider: "stripe",
        cardBrand: verified.cardBrand,
        cardLast4: verified.cardLast4,
      });

      return NextResponse.json({ received: true, reservation }, { status: 201 });
    }

    // Internal signed sandbox webhook path (`x-avelo-signature`)
    const customParsed = CustomWebhookSchema.safeParse(rawJson);
    if (!customParsed.success) {
      return NextResponse.json(
        { error: "Invalid webhook payload", issues: customParsed.error.flatten() },
        { status: 400 }
      );
    }

    if (
      getActivePaymentProvider() === "stripe" ||
      customParsed.data.provider === "stripe"
    ) {
      return NextResponse.json(
        { error: "Stripe payments must be delivered with a valid stripe-signature header" },
        { status: 403 }
      );
    }

    const dupCustom = await findExistingReservationForWebhook({
      webhookEventId: customParsed.data.eventId,
      paymentIntentId: customParsed.data.paymentIntentId,
      idempotencyKey: customParsed.data.idempotencyKey,
    });
    if (dupCustom) {
      return NextResponse.json(
        { received: true, duplicate: true, reservation: dupCustom },
        { status: 200 }
      );
    }

    const hold = await getActiveHold(customParsed.data.holdId);
    if (!hold || hold.status !== "ACTIVE" || hold.expiresAt <= new Date()) {
      return NextResponse.json(
        { error: "Inventory hold is missing or expired" },
        { status: 409 }
      );
    }

    if (
      customParsed.data.currency &&
      customParsed.data.currency.toLowerCase() !== "usd"
    ) {
      return NextResponse.json({ error: "Currency mismatch" }, { status: 409 });
    }
    if (
      customParsed.data.amountMinor !== undefined &&
      customParsed.data.amountMinor !== hold.totalMinor
    ) {
      return NextResponse.json({ error: "Amount mismatch against hold" }, { status: 409 });
    }

    const reservation = await confirmBookingTransaction({
      idempotencyKey: customParsed.data.idempotencyKey,
      holdId: hold.holdId,
      requireHold: true,
      caller: { trustedWebhook: true },
      guestName: customParsed.data.guestName,
      guestEmail: customParsed.data.guestEmail,
      specialRequests: customParsed.data.specialRequests,
      paymentIntentId: customParsed.data.paymentIntentId,
      webhookEventId: customParsed.data.eventId,
      provider: "stripe_sandbox",
      cardBrand: customParsed.data.cardBrand,
      cardLast4: customParsed.data.cardLast4,
    });

    return NextResponse.json({ received: true, reservation }, { status: 201 });
  } catch (err) {
    if (err instanceof BookingConfirmationError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    console.error("[POST /api/webhooks/payments] Unexpected error:", err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 409 });
  }
}
