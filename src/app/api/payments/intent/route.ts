import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { HOTEL_ROOMS } from "@/data/hotels";
import { calculatePriceBreakdown } from "@/lib/pricing";
import { getActiveHold, signIntentToken, validateStayDates } from "@/lib/bookingEngine";

const IntentSchema = z.object({
  holdId: z.string().min(1),
  roomId: z.string().min(1),
  ratePlanId: z.string().min(1),
  checkIn: z.string().min(8),
  checkOut: z.string().min(8),
  adults: z.number().int().min(1).max(6).default(2),
  children: z.number().int().min(0).max(4).default(0),
  climate: z.enum(["AC", "NON_AC"]).default("AC"),
  method: z.enum(["UPI", "CARD"]).default("UPI"),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = IntentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payment intent request" }, { status: 400 });
    }

    const dateCheck = validateStayDates(parsed.data.checkIn, parsed.data.checkOut);
    if (!dateCheck.ok) {
      return NextResponse.json({ error: dateCheck.error }, { status: 400 });
    }

    const room = HOTEL_ROOMS.find((r) => r.id === parsed.data.roomId);
    if (!room) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    const activeHold = await getActiveHold(parsed.data.holdId);
    if (!activeHold || activeHold.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Room hold has expired or is invalid. Please re-select your suite." },
        { status: 409 }
      );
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

    const paymentIntentId = `pi_${crypto.randomBytes(8).toString("hex")}`;
    const clientSecret = `${paymentIntentId}_secret_${crypto.randomBytes(8).toString("hex")}`;
    const intentToken = signIntentToken({
      holdId: activeHold.holdId,
      paymentIntentId,
      amountMinor: breakdown.totalMinor,
    });

    const inrAmount = Math.round((breakdown.totalMinor / 100) * 85);
    const upiId = "7004411930@fam";
    const upiDeepLink = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
      "Avelo Stays"
    )}&am=${inrAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(
      `Booking ${activeHold.holdId}`
    )}`;

    return NextResponse.json({
      provider:
        parsed.data.method === "UPI"
          ? "upi_gateway"
          : process.env.STRIPE_SECRET_KEY
            ? "stripe"
            : "stripe_sandbox",
      paymentIntentId,
      clientSecret,
      intentToken,
      amountMinor: breakdown.totalMinor,
      inrAmount,
      currency: "USD",
      upiId,
      qrUrl: "/images/upi-qr.jpg",
      upiDeepLink,
    });
  } catch {
    return NextResponse.json({ error: "Malformed JSON body" }, { status: 400 });
  }
}
