import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  confirmBookingTransaction,
  verifyWebhookSignature,
} from "@/lib/bookingEngine";

const WebhookSchema = z.object({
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
  provider: z.enum(["upi_gateway", "stripe_sandbox", "stripe"]).optional(),
  cardBrand: z.string().max(32).optional(),
  cardLast4: z.string().regex(/^[A-Za-z0-9]{4}$/).optional(),
});

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-avelo-signature");

  // Unconditional HMAC-SHA256 verification required on all webhook calls
  if (!signature || !verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json(
      { error: "Unauthorized webhook signature" },
      { status: 401 }
    );
  }

  try {
    const parsed = WebhookSchema.safeParse(JSON.parse(rawBody));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid webhook payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const reservation = await confirmBookingTransaction({
      ...parsed.data,
      webhookEventId: parsed.data.eventId,
    });

    return NextResponse.json({ received: true, reservation }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Webhook processing failed";
    return NextResponse.json({ error: message }, { status: 409 });
  }
}
