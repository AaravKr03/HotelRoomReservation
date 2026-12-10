import { HOTEL_ROOMS } from "@/data/hotels";
import {
  assertHoldOwnership,
  getActiveHold,
  type HoldCallerContext,
  verifyIntentToken,
} from "@/lib/bookingEngine";
import { calculatePriceBreakdown, type ClimateChoice } from "@/lib/pricing";
import {
  getActivePaymentProvider,
  type PaymentProvider,
  verifyStripePaymentIntentSucceeded,
} from "@/lib/stripeServer";

export type HoldPaymentVerificationResult =
  | {
      ok: true;
      hold: NonNullable<Awaited<ReturnType<typeof getActiveHold>>>;
      provider: PaymentProvider;
      cardBrand: string;
      cardLast4: string;
      totalMinor: number;
    }
  | { ok: false; error: string; code?: string; statusCode: number };

/**
 * Shared server-side verification for booking confirmations.
 * Binds provider, amount, paymentIntentId, and hold ownership to server state
 * and always verifies live Stripe charges when Stripe is active.
 */
export async function verifyHoldPaymentAuthorization(input: {
  holdId: string;
  paymentIntentId: string;
  intentToken: string;
  clientProvider?: PaymentProvider;
  caller: HoldCallerContext;
  fallbackCardBrand?: string;
  fallbackCardLast4?: string;
}): Promise<HoldPaymentVerificationResult> {
  const hold = await getActiveHold(input.holdId);
  if (!hold) {
    return {
      ok: false,
      error: "Inventory hold expired or is invalid. Please re-select your suite.",
      code: "HOLD_NOT_FOUND",
      statusCode: 409,
    };
  }

  assertHoldOwnership(hold, input.caller);

  const room = HOTEL_ROOMS.find((r) => r.id === hold.roomTypeId);
  if (!room) {
    return { ok: false, error: "Room not found", statusCode: 404 };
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

  const serverProvider = getActivePaymentProvider();
  if (input.clientProvider && input.clientProvider !== serverProvider) {
    return {
      ok: false,
      error: "Payment provider mismatch",
      statusCode: 403,
    };
  }

  const tokenValid = verifyIntentToken(
    {
      holdId: hold.holdId,
      paymentIntentId: input.paymentIntentId,
      amountMinor: breakdown.totalMinor,
      provider: serverProvider,
    },
    input.intentToken
  );
  if (!tokenValid) {
    return {
      ok: false,
      error: "Invalid or tampered payment authorization token",
      statusCode: 403,
    };
  }

  if (serverProvider === "stripe") {
    const verified = await verifyStripePaymentIntentSucceeded(
      input.paymentIntentId,
      breakdown.totalMinor,
      hold.holdId,
      "usd"
    );
    if (!verified.ok) {
      return {
        ok: false,
        error: verified.error,
        statusCode: verified.statusCode,
      };
    }
    return {
      ok: true,
      hold,
      provider: "stripe",
      cardBrand: verified.cardBrand,
      cardLast4: verified.cardLast4,
      totalMinor: breakdown.totalMinor,
    };
  }

  return {
    ok: true,
    hold,
    provider: "stripe_sandbox",
    cardBrand: input.fallbackCardBrand ?? "Visa",
    cardLast4: input.fallbackCardLast4 ?? "4242",
    totalMinor: breakdown.totalMinor,
  };
}
