import { describe, it, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  attachAuthorizedBookingCookie,
  attachGuestSessionCookie,
  constantTimeMatch,
  getSessionSecret,
  isAuthorizedForBooking,
  isPmsAuthorized,
  isPmsConfigured,
  readAuthorizedBookingCodes,
  readGuestSession,
  verifyPmsCredentials,
} from "@/lib/guestSession";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { checkRateLimit, getClientIdentifier, verifySameOrigin } from "@/lib/security";
import {
  signIntentToken,
  signWebhookPayload,
  verifyIntentToken,
  verifyWebhookSignature,
} from "@/lib/bookingEngine";
import { HOTEL_ROOMS } from "@/data/hotels";
import { calculatePriceBreakdown } from "@/lib/pricing";
import { verifyHoldPaymentAuthorization } from "@/lib/paymentVerification";
import {
  verifyStripePaymentIntentSucceeded,
  verifyStripeWebhookSignature,
} from "@/lib/stripeServer";

function makeMockCookieResponse() {
  const store = new Map<string, string>();
  return {
    store,
    cookies: {
      set(name: string, value: string) {
        store.set(name, value);
      },
      delete(name: string) {
        store.delete(name);
      },
    },
  };
}

function makeMockRequest(opts: {
  cookies?: Map<string, string>;
  headers?: Record<string, string>;
  protocol?: string;
}) {
  const headerMap = new Map<string, string>(
    Object.entries(opts.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])
  );
  return {
    nextUrl: { protocol: opts.protocol ?? "https:" },
    headers: {
      get(name: string) {
        return headerMap.get(name.toLowerCase()) ?? null;
      },
    },
    cookies: {
      get(name: string) {
        const val = opts.cookies?.get(name);
        return val !== undefined ? { value: val } : undefined;
      },
    },
  } as unknown as Parameters<typeof readGuestSession>[0];
}

describe("PMS credential hardening", () => {
  const prevUser = process.env.PMS_STAFF_USERNAME;
  const prevKey = process.env.PMS_ADMIN_KEY;
  const prevSession = process.env.SESSION_SECRET;

  beforeEach(() => {
    process.env.SESSION_SECRET = "test-session-secret-minimum-32-chars-ok";
  });

  afterEach(() => {
    process.env.PMS_STAFF_USERNAME = prevUser;
    process.env.PMS_ADMIN_KEY = prevKey;
    process.env.SESSION_SECRET = prevSession;
  });

  it("rejects hardcoded 2026 default and any password under 12 characters", () => {
    process.env.PMS_STAFF_USERNAME = "frontdesk";
    process.env.PMS_ADMIN_KEY = "2026";
    assert.equal(isPmsConfigured(), false);
    assert.equal(verifyPmsCredentials("frontdesk", "2026"), false);

    delete process.env.PMS_ADMIN_KEY;
    assert.equal(isPmsConfigured(), false);
    assert.equal(verifyPmsCredentials("frontdesk", "2026"), false);
  });

  it("accepts matching staff username and strong env-provided secret only", () => {
    process.env.PMS_STAFF_USERNAME = "frontdesk";
    process.env.PMS_ADMIN_KEY = "Strong-Staff-Secret-Key-99!";
    assert.equal(isPmsConfigured(), true);
    assert.equal(verifyPmsCredentials("frontdesk", "Strong-Staff-Secret-Key-99!"), true);
    assert.equal(verifyPmsCredentials("FRONTDESK", "Strong-Staff-Secret-Key-99!"), true);
    assert.equal(verifyPmsCredentials("frontdesk", "wrong-secret-key-99!"), false);
    assert.equal(verifyPmsCredentials("admin", "Strong-Staff-Secret-Key-99!"), false);
  });
});

describe("Guest session, scrypt passwords & IDOR authorization", () => {
  it("hashes and verifies scrypt passwords cleanly", () => {
    const hash = hashPassword("MyLuxuryStay#2026");
    assert.ok(hash.startsWith("scrypt:"));
    assert.equal(verifyPassword("MyLuxuryStay#2026", hash), true);
    assert.equal(verifyPassword("WrongPassword", hash), false);
  });

  it("starts anonymous visitors with empty authorized bookings (no HTL-8492K leak)", () => {
    const anonReq = makeMockRequest({});
    assert.deepEqual(readAuthorizedBookingCodes(anonReq), []);
    assert.equal(
      isAuthorizedForBooking(anonReq, {
        confirmationCode: "HTL-8492K",
        guestUserId: "user_demo",
        ownerToken: "own_demo",
      }),
      false
    );
  });

  it("isolates User A bookings from User B and rejects tampered cookies", () => {
    process.env.SESSION_SECRET = "test-session-secret-minimum-32-chars-ok";

    const resA = makeMockCookieResponse();
    const reqInit = makeMockRequest({});
    attachGuestSessionCookie(reqInit, resA as never, {
      id: "user_A",
      email: "a@example.com",
      name: "Alice",
      avatarUrl: null,
      isDemo: false,
    });
    attachAuthorizedBookingCookie(reqInit, resA as never, "HTL-USER-A1");

    const reqA = makeMockRequest({ cookies: resA.store });
    assert.equal(readGuestSession(reqA)?.userId, "user_A");
    assert.equal(
      isAuthorizedForBooking(reqA, {
        confirmationCode: "HTL-USER-A1",
        guestUserId: "user_A",
        ownerToken: "own_a",
      }),
      true
    );

    const resB = makeMockCookieResponse();
    attachGuestSessionCookie(reqInit, resB as never, {
      id: "user_B",
      email: "b@example.com",
      name: "Bob",
      avatarUrl: null,
      isDemo: false,
    });
    const reqB = makeMockRequest({ cookies: resB.store });
    assert.equal(
      isAuthorizedForBooking(reqB, {
        confirmationCode: "HTL-USER-A1",
        guestUserId: "user_A",
        ownerToken: "own_a",
      }),
      false
    );

    // Tampered session signature must fail closed
    const tamperedCookies = new Map(resA.store);
    const orig = tamperedCookies.get("avelo_guest_session")!;
    tamperedCookies.set("avelo_guest_session", `${orig.slice(0, -4)}dead`);
    assert.equal(readGuestSession(makeMockRequest({ cookies: tamperedCookies })), null);
  });
});

describe("Webhook signatures, CSRF origin check & rate limiter", () => {
  it("verifies valid HMAC webhook payloads and rejects forged ones", () => {
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_secret_at_least_16_chars";
    const body = JSON.stringify({ eventId: "evt_1", type: "payment_intent.succeeded" });
    const sig = signWebhookPayload(body);

    assert.equal(verifyWebhookSignature(body, sig), true);
    assert.equal(verifyWebhookSignature(body, "forged-sig"), false);
    assert.equal(verifyWebhookSignature(`${body} `, sig), false);
    assert.equal(verifyWebhookSignature(body, null), false);
  });

  it("verifies official Stripe-Signature timestamps and rejects expired timestamps", () => {
    const secret = "whsec_test_stripe_secret_value";
    const payload = JSON.stringify({ id: "evt_stripe_1", type: "payment_intent.succeeded" });
    const nowTs = Math.floor(Date.now() / 1000);
    const validSig = crypto
      .createHmac("sha256", secret)
      .update(`${nowTs}.${payload}`)
      .digest("hex");
    assert.equal(
      verifyStripeWebhookSignature(payload, `t=${nowTs},v1=${validSig}`, secret),
      true
    );

    const oldTs = nowTs - 600;
    const staleSig = crypto
      .createHmac("sha256", secret)
      .update(`${oldTs}.${payload}`)
      .digest("hex");
    assert.equal(
      verifyStripeWebhookSignature(payload, `t=${oldTs},v1=${staleSig}`, secret),
      false
    );
  });

  it("validates x-forwarded-host against Origin and enforces rate limits", () => {
    const sameOriginReq = makeMockRequest({
      headers: {
        origin: "https://hotel-seven-swart.vercel.app",
        "x-forwarded-host": "hotel-seven-swart.vercel.app",
      },
    });
    const crossOriginReq = makeMockRequest({
      headers: {
        origin: "https://evil.example.com",
        "x-forwarded-host": "hotel-seven-swart.vercel.app",
      },
    });
    assert.equal(verifySameOrigin(sameOriginReq), true);
    assert.equal(verifySameOrigin(crossOriginReq), false);
    assert.equal(constantTimeMatch("abc", "abc"), true);
    assert.equal(constantTimeMatch("abc", "abcd"), false);

    const key = `test-rl-${Date.now()}`;
    assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
    assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
    const blocked = checkRateLimit(key, 2, 60_000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);
  });

  it("verifies PaymentIntent status, amount, currency, and strict holdId metadata with Stripe API", async () => {
    const prevSecret = process.env.STRIPE_SECRET_KEY;
    const prevFetch = globalThis.fetch;
    process.env.STRIPE_SECRET_KEY = "sk_test_mock_key_12345";

    let mockPiResponse: Record<string, unknown> = {};
    globalThis.fetch = (async () =>
      new Response(JSON.stringify(mockPiResponse), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    try {
      // 1. Non-succeeded status rejected
      mockPiResponse = {
        id: "pi_1",
        status: "requires_payment_method",
        amount: 85860,
        currency: "usd",
        metadata: { holdId: "hold_123" },
      };
      const badStatus = await verifyStripePaymentIntentSucceeded("pi_1", 85860, "hold_123", "usd");
      assert.equal(badStatus.ok, false);

      // 2. Wrong currency rejected
      mockPiResponse = {
        id: "pi_1",
        status: "succeeded",
        amount: 85860,
        currency: "jpy",
        metadata: { holdId: "hold_123" },
      };
      const badCurrency = await verifyStripePaymentIntentSucceeded("pi_1", 85860, "hold_123", "usd");
      assert.equal(badCurrency.ok, false);

      // 3. Wrong amount / partial amount_received rejected
      mockPiResponse = {
        id: "pi_1",
        status: "succeeded",
        amount: 85860,
        amount_received: 50000,
        currency: "usd",
        metadata: { holdId: "hold_123" },
      };
      const badAmount = await verifyStripePaymentIntentSucceeded("pi_1", 85860, "hold_123", "usd");
      assert.equal(badAmount.ok, false);

      // 4. Missing or mismatched holdId metadata rejected
      mockPiResponse = {
        id: "pi_1",
        status: "succeeded",
        amount: 85860,
        currency: "usd",
        metadata: {},
      };
      const missingHold = await verifyStripePaymentIntentSucceeded("pi_1", 85860, "hold_123", "usd");
      assert.equal(missingHold.ok, false);

      mockPiResponse.metadata = { holdId: "hold_other" };
      const wrongHold = await verifyStripePaymentIntentSucceeded("pi_1", 85860, "hold_123", "usd");
      assert.equal(wrongHold.ok, false);

      // 5. Exact valid PaymentIntent accepted
      mockPiResponse = {
        id: "pi_1",
        status: "succeeded",
        amount: 85860,
        amount_received: 85860,
        currency: "usd",
        metadata: { holdId: "hold_123" },
        latest_charge: {
          payment_method_details: { card: { brand: "mastercard", last4: "5555" } },
        },
      };
      const valid = await verifyStripePaymentIntentSucceeded("pi_1", 85860, "hold_123", "usd");
      assert.equal(valid.ok, true);
      if (valid.ok) {
        assert.equal(valid.cardBrand, "Mastercard");
        assert.equal(valid.cardLast4, "5555");
      }
    } finally {
      globalThis.fetch = prevFetch;
      process.env.STRIPE_SECRET_KEY = prevSecret;
    }
  });
});

describe("Security audit regression hardening", () => {
  it("binds intent tokens to provider and blocks stripe_sandbox downgrade when Stripe is active", async () => {
    const prevSession = process.env.SESSION_SECRET;
    const prevSecret = process.env.STRIPE_SECRET_KEY;
    const prevPk = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
    const prevFetch = globalThis.fetch;

    process.env.SESSION_SECRET = "test-session-secret-minimum-32-chars-ok";
    process.env.STRIPE_SECRET_KEY = "sk_test_mock_key_12345";
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = "pk_test_mock_key_12345";

    const d1 = new Date(Date.now() + 10 * 86400000).toISOString().split("T")[0];
    const d2 = new Date(Date.now() + 12 * 86400000).toISOString().split("T")[0];
    const room = HOTEL_ROOMS.find((r) => r.id === "room-kyoto-ryokan")!;
    const plan = room.ratePlans.find((p) => p.id === "flex")!;
    const breakdown = calculatePriceBreakdown(room, plan, d1, d2, 1, "AC");

    const token = signIntentToken({
      holdId: "hold_sec_1",
      paymentIntentId: "pi_sec_1",
      amountMinor: breakdown.totalMinor,
      provider: "stripe",
    });

    assert.equal(
      verifyIntentToken(
        {
          holdId: "hold_sec_1",
          paymentIntentId: "pi_sec_1",
          amountMinor: breakdown.totalMinor,
          provider: "stripe_sandbox",
        },
        token
      ),
      false
    );

    const roomTypeDesc = Object.getOwnPropertyDescriptor(prisma, "roomType");
    const txDesc = Object.getOwnPropertyDescriptor(prisma, "$transaction");

    Object.defineProperty(prisma, "roomType", {
      configurable: true,
      writable: true,
      value: { count: async () => HOTEL_ROOMS.length },
    });
    Object.defineProperty(prisma, "$transaction", {
      configurable: true,
      writable: true,
      value: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          inventoryHold: {
            findMany: async () => [],
            findUnique: async () => ({
              id: "hold_row_1",
              holdId: "hold_sec_1",
              roomTypeId: room.id,
              ratePlanId: plan.id,
              checkIn: d1,
              checkOut: d2,
              adults: 2,
              children: 0,
              climate: "AC",
              totalMinor: breakdown.totalMinor,
              guestUserId: "user_A",
              ownerToken: null,
              status: "ACTIVE",
              expiresAt: new Date(Date.now() + 600_000),
            }),
          },
        }),
    });

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          id: "pi_sec_1",
          status: "requires_payment_method",
          amount: breakdown.totalMinor,
          currency: "usd",
          metadata: { holdId: "hold_sec_1" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    try {
      const downgradeAttempt = await verifyHoldPaymentAuthorization({
        holdId: "hold_sec_1",
        paymentIntentId: "pi_sec_1",
        intentToken: token,
        clientProvider: "stripe_sandbox",
        caller: { guestUserId: "user_A" },
      });
      assert.equal(downgradeAttempt.ok, false);
      assert.equal(downgradeAttempt.statusCode, 403);

      const unpaidAttempt = await verifyHoldPaymentAuthorization({
        holdId: "hold_sec_1",
        paymentIntentId: "pi_sec_1",
        intentToken: token,
        clientProvider: "stripe",
        caller: { guestUserId: "user_A" },
      });
      assert.equal(unpaidAttempt.ok, false);
      assert.equal(unpaidAttempt.statusCode, 402);
    } finally {
      if (roomTypeDesc) Object.defineProperty(prisma, "roomType", roomTypeDesc);
      else delete (prisma as unknown as Record<string, unknown>).roomType;
      if (txDesc) Object.defineProperty(prisma, "$transaction", txDesc);
      else delete (prisma as unknown as Record<string, unknown>).$transaction;
      mock.restoreAll();
      globalThis.fetch = prevFetch;
      process.env.SESSION_SECRET = prevSession;
      process.env.STRIPE_SECRET_KEY = prevSecret;
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = prevPk;
    }
  });

  it("rejects raw x-pms-admin-key header bypass and separates SESSION_SECRET from webhook secret", () => {
    const prevKey = process.env.PMS_ADMIN_KEY;
    const prevSession = process.env.SESSION_SECRET;
    const prevWebhook = process.env.STRIPE_WEBHOOK_SECRET;
    const prevNodeEnv = (process.env as Record<string, string | undefined>).NODE_ENV;

    try {
      process.env.PMS_ADMIN_KEY = "Strong-Staff-Secret-Key-99!";
      const headerBypassReq = makeMockRequest({
        headers: { "x-pms-admin-key": "Strong-Staff-Secret-Key-99!" },
      });
      assert.equal(isPmsAuthorized(headerBypassReq), false);

      delete process.env.SESSION_SECRET;
      process.env.STRIPE_WEBHOOK_SECRET = "whsec_isolated_webhook_secret_1234";
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      assert.throws(() => getSessionSecret(), /SESSION_SECRET must be configured/);
    } finally {
      process.env.PMS_ADMIN_KEY = prevKey;
      process.env.SESSION_SECRET = prevSession;
      process.env.STRIPE_WEBHOOK_SECRET = prevWebhook;
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
    }
  });

  it("hardens client IP extraction against leftmost spoofing and enforces Sec-Fetch-Site/Referer", () => {
    const spoofedXffReq = makeMockRequest({
      headers: { "x-forwarded-for": "1.2.3.4, 203.0.113.9" },
    });
    assert.equal(getClientIdentifier(spoofedXffReq), "203.0.113.9");

    const vercelIpReq = makeMockRequest({
      headers: {
        "x-forwarded-for": "1.2.3.4",
        "x-vercel-forwarded-for": "198.51.100.42",
      },
    });
    assert.equal(getClientIdentifier(vercelIpReq), "198.51.100.42");

    const crossSiteFetchReq = makeMockRequest({
      headers: { "sec-fetch-site": "cross-site", host: "hotel-seven-swart.vercel.app" },
    });
    assert.equal(verifySameOrigin(crossSiteFetchReq), false);

    const crossRefererReq = makeMockRequest({
      headers: {
        referer: "https://evil.example.com/attack",
        host: "hotel-seven-swart.vercel.app",
      },
    });
    assert.equal(verifySameOrigin(crossRefererReq), false);

    const spoofedForwardedHostReq = makeMockRequest({
      headers: {
        origin: "https://evil.example.com",
        host: "hotel-seven-swart.vercel.app",
        "x-forwarded-host": "evil.example.com",
      },
    });
    assert.equal(verifySameOrigin(spoofedForwardedHostReq), false);
  });
});
