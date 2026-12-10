import crypto from "node:crypto";

export type PaymentProvider = "stripe" | "stripe_sandbox";

export function isStripeConfigured(): boolean {
  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  return Boolean(secret && (secret.startsWith("sk_test_") || secret.startsWith("sk_live_")));
}

export function isStripeClientConfigured(): boolean {
  return (
    isStripeConfigured() &&
    Boolean(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim().startsWith("pk_"))
  );
}

export function getActivePaymentProvider(): PaymentProvider {
  return isStripeClientConfigured() ? "stripe" : "stripe_sandbox";
}

export async function createStripePaymentIntent(params: {
  amountMinor: number;
  holdId: string;
  roomId: string;
  ratePlanId: string;
  description: string;
}): Promise<{ paymentIntentId: string; clientSecret: string }> {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error("STRIPE_SECRET_KEY is not configured");
  }

  const form = new URLSearchParams();
  form.set("amount", String(params.amountMinor));
  form.set("currency", "usd");
  form.set("automatic_payment_methods[enabled]", "true");
  form.set("description", params.description);
  form.set("metadata[holdId]", params.holdId);
  form.set("metadata[roomId]", params.roomId);
  form.set("metadata[ratePlanId]", params.ratePlanId);

  const res = await fetch("https://api.stripe.com/v1/payment_intents", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const message =
      (errBody as { error?: { message?: string } })?.error?.message ??
      "Stripe PaymentIntent creation failed";
    throw new Error(message);
  }

  const data = (await res.json()) as { id: string; client_secret: string };
  return {
    paymentIntentId: data.id,
    clientSecret: data.client_secret,
  };
}

export async function verifyStripePaymentIntentSucceeded(
  paymentIntentId: string,
  expectedAmountMinor: number,
  expectedHoldId: string,
  expectedCurrency = "usd"
): Promise<
  | {
      ok: true;
      cardBrand: string;
      cardLast4: string;
      amountMinor: number;
      currency: string;
      holdId: string;
    }
  | { ok: false; error: string; statusCode: number }
> {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    return { ok: false, error: "Stripe secret key unavailable", statusCode: 503 };
  }

  const res = await fetch(
    `https://api.stripe.com/v1/payment_intents/${encodeURIComponent(
      paymentIntentId
    )}?expand[]=latest_charge`,
    {
      headers: { Authorization: `Bearer ${secretKey}` },
    }
  );
  if (!res.ok) {
    return {
      ok: false,
      error: "Unable to verify PaymentIntent with Stripe",
      statusCode: 502,
    };
  }

  const pi = (await res.json()) as {
    id?: string;
    status?: string;
    amount?: number;
    amount_received?: number;
    currency?: string;
    metadata?: { holdId?: string };
    latest_charge?: {
      payment_method_details?: {
        card?: { brand?: string; last4?: string };
      };
    };
  };

  if (pi.status !== "succeeded") {
    return {
      ok: false,
      error: `Stripe PaymentIntent status is '${pi.status ?? "unknown"}'`,
      statusCode: 402,
    };
  }

  const actualCurrency = (pi.currency ?? "").toLowerCase();
  if (actualCurrency !== expectedCurrency.toLowerCase()) {
    return {
      ok: false,
      error: `Stripe PaymentIntent currency mismatch (expected ${expectedCurrency}, got ${actualCurrency || "none"})`,
      statusCode: 409,
    };
  }

  if (
    pi.amount !== expectedAmountMinor ||
    (typeof pi.amount_received === "number" && pi.amount_received < expectedAmountMinor)
  ) {
    return {
      ok: false,
      error: "Stripe PaymentIntent amount mismatch",
      statusCode: 409,
    };
  }

  if (typeof pi.metadata?.holdId !== "string" || pi.metadata.holdId !== expectedHoldId) {
    return {
      ok: false,
      error: "Stripe PaymentIntent holdId metadata is missing or does not match",
      statusCode: 409,
    };
  }

  const card = pi.latest_charge?.payment_method_details?.card;
  const rawBrand = (card?.brand ?? "visa").toLowerCase();
  const cardBrand =
    rawBrand === "mastercard"
      ? "Mastercard"
      : rawBrand === "amex"
        ? "Amex"
        : "Visa";

  return {
    ok: true,
    cardBrand,
    cardLast4: card?.last4 ?? "4242",
    amountMinor: pi.amount,
    currency: actualCurrency,
    holdId: pi.metadata.holdId,
  };
}

export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  toleranceSeconds = 300
): boolean {
  if (!signatureHeader || !webhookSecret) return false;

  const parts = signatureHeader.split(",").map((s) => s.trim());
  let timestamp = "";
  const v1Signatures: string[] = [];

  for (const part of parts) {
    const [k, v] = part.split("=");
    if (k === "t" && v) timestamp = v;
    if (k === "v1" && v) v1Signatures.push(v);
  }

  const tsNum = Number(timestamp);
  if (!timestamp || !Number.isFinite(tsNum) || v1Signatures.length === 0) {
    return false;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > toleranceSeconds) {
    return false;
  }

  const signedPayload = `${timestamp}.${rawBody}`;
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(signedPayload, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  return v1Signatures.some((sig) => {
    const candidateBuf = Buffer.from(sig, "utf8");
    return (
      candidateBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, candidateBuf)
    );
  });
}
