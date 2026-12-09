import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  BookingConfirmationError,
  confirmBookingTransaction,
  verifyWebhookSignature,
} from "@/lib/bookingEngine";
import { verifyStripeWebhookSignature } from "@/lib/stripeServer";

const CustomWebhookSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal("payment_intent.succeeded"),
  paymentIntentId: z.string().min(1),
  holdId: z.string().optional(),
  idempotencyKey: z.string().min(1),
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
  provider: z.enum(["stripe_sandbox", "stripe"]).optional(),
  cardBrand: z.string().max(32).optional(),
  cardLast4: z.string().regex(/^[A-Za-z0-9]{4}$/).optional(),
});

const StripeEventSchema = z.object({
  id: z.string().min(1),
  type: z.literal("payment_intent.succeeded"),
  data: z.object({
    object: z.object({
      id: z.string().min(1),
      metadata: z
        .object({
          holdId: z.string().optional(),
          roomId: z.string().optional(),
          ratePlanId: z.string().optional(),
          checkIn: z.string().optional(),
          checkOut: z.string().optional(),
          guestName: z.string().optional(),
          guestEmail: z.string().optional(),
        })
        .optional(),
    }),
  }),
});

export async function POST(request: NextRequest) {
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

  // Unconditional HMAC-SHA256 / Stripe-Signature verification required
  if (!validStripe && !validAvelo) {
    return NextResponse.json(
      { error: "Unauthorized webhook signature" },
      { status: 401 }
    );
  }

  try {
    const rawJson = JSON.parse(rawBody);
    const customParsed = CustomWebhookSchema.safeParse(rawJson);
    if (customParsed.success) {
      const reservation = await confirmBookingTransaction({
        ...customParsed.data,
        requireHold: Boolean(customParsed.data.holdId),
        caller: { trustedWebhook: true },
        webhookEventId: customParsed.data.eventId,
      });
      return NextResponse.json({ received: true, reservation }, { status: 201 });
    }

    const stripeParsed = StripeEventSchema.safeParse(rawJson);
    if (stripeParsed.success) {
      const meta = stripeParsed.data.data.object.metadata;
      if (meta?.roomId && meta?.ratePlanId && meta?.checkIn && meta?.checkOut) {
        const reservation = await confirmBookingTransaction({
          idempotencyKey: meta.holdId || stripeParsed.data.data.object.id,
          holdId: meta.holdId,
          requireHold: Boolean(meta.holdId),
          caller: { trustedWebhook: true },
          roomId: meta.roomId,
          ratePlanId: meta.ratePlanId,
          checkIn: meta.checkIn,
          checkOut: meta.checkOut,
          adults: 2,
          children: 0,
          climate: "AC",
          guestName: meta.guestName || "Verified Stripe Guest",
          guestEmail: meta.guestEmail || "guest@stripe-verified.local",
          paymentIntentId: stripeParsed.data.data.object.id,
          webhookEventId: stripeParsed.data.id,
          provider: "stripe",
        });
        return NextResponse.json({ received: true, reservation }, { status: 201 });
      }
      return NextResponse.json({ received: true, acknowledged: true }, { status: 200 });
    }

    return NextResponse.json({ error: "Unsupported webhook payload" }, { status: 400 });
  } catch (err) {
    if (err instanceof BookingConfirmationError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    const message = err instanceof Error ? err.message : "Webhook processing failed";
    return NextResponse.json({ error: message }, { status: 409 });
  }
}
