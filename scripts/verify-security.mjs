import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ROOT = process.cwd();

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walkFiles(full) : [full];
  });
}

function scanClientBundles() {
  const staticDir = path.join(ROOT, ".next", "static");
  if (!fs.existsSync(staticDir)) {
    throw new Error(".next/static not found — run `npm run build` before scanning bundles.");
  }
  const jsFiles = walkFiles(staticDir).filter((f) => f.endsWith(".js"));
  assert.ok(jsFiles.length > 0, "Expected built JS chunks in .next/static");

  const forbidden = [
    "sk_live_",
    "sk_test_",
    "whsec_",
    "DATABASE_URL",
    "SESSION_SECRET",
    "PMS_ADMIN_KEY",
    "PMS_STAFF_USERNAME",
    "STRIPE_WEBHOOK_SECRET",
    "STRIPE_SECRET_KEY",
  ];

  const hits = [];
  for (const file of jsFiles) {
    const content = fs.readFileSync(file, "utf8");
    for (const token of forbidden) {
      if (content.includes(token)) {
        hits.push(`${path.relative(ROOT, file)} -> ${token}`);
      }
    }
  }
  assert.equal(hits.length, 0, `Forbidden secrets found in client JS:\n${hits.join("\n")}`);
  console.log(`[PASS] Client bundle secret scan (${jsFiles.length} JS chunks clean)`);
}

function checkTrackedEnvFiles() {
  const tracked = execSync("git ls-files .env*", { cwd: ROOT, encoding: "utf8" })
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((f) => f && f !== ".env.example");
  assert.equal(tracked.length, 0, `Tracked secret env files found in git:\n${tracked.join("\n")}`);
  console.log("[PASS] Git tracked .env* check (0 secret .env files tracked)");
}

class CookieJar {
  constructor() {
    this.map = new Map();
  }
  absorb(res) {
    const setCookies =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : [];
    for (const raw of setCookies) {
      const [pair] = raw.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) {
        const k = pair.slice(0, eq).trim();
        const v = pair.slice(eq + 1).trim();
        if (v === "") this.map.delete(k);
        else this.map.set(k, v);
      }
    }
  }
  header() {
    return Array.from(this.map.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }
}

async function fetchWithJar(url, jar, init = {}) {
  const headers = new Headers(init.headers ?? {});
  const cookie = jar?.header();
  if (cookie) headers.set("cookie", cookie);
  const res = await fetch(url, { ...init, headers });
  jar?.absorb(res);
  return res;
}

async function runLiveE2E(baseUrl) {
  const base = baseUrl.replace(/\/$/, "");
  console.log(`\nRunning live E2E & security assertions against ${base} ...`);

  // 1. Security headers + robots tag check
  const homeRes = await fetch(`${base}/`);
  assert.equal(homeRes.status, 200, "GET / should return 200");
  for (const h of [
    "strict-transport-security",
    "content-security-policy",
    "x-frame-options",
    "x-content-type-options",
    "referrer-policy",
    "cross-origin-opener-policy",
  ]) {
    assert.ok(homeRes.headers.get(h), `Missing security header: ${h}`);
  }
  const pmsPageRes = await fetch(`${base}/pms`);
  assert.match(pmsPageRes.headers.get("x-robots-tag") ?? "", /noindex/i, "/pms must send noindex");
  console.log("[PASS] Security headers & /pms X-Robots-Tag verified");

  // 2. Fresh anonymous browser has 0 reservations & no HTL-8492K leak
  const anonRes = await fetch(`${base}/api/reservations`);
  assert.equal(anonRes.status, 200);
  const anonJson = await anonRes.json();
  assert.equal(anonJson.reservations.length, 0, "Unauthenticated visitor must see 0 bookings");

  const leakReceipt = await fetch(`${base}/api/reservations/HTL-8492K/receipt`);
  assert.equal(leakReceipt.status, 403, "Anonymous receipt access must return 403");
  console.log("[PASS] Anonymous session isolation & seeded receipt lock verified");

  // 3. PMS unauthenticated lock & brute-force rate limit
  const pmsGet = await fetch(`${base}/api/pms`);
  const pmsData = await pmsGet.json();
  assert.equal(pmsData.authorized, false);
  assert.equal(pmsData.reservations.length, 0);

  const pmsPatch = await fetch(`${base}/api/pms`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId: "room-santorini-cliff", stopSell: true }),
  });
  assert.equal(pmsPatch.status, 401, "Unauthenticated PMS PATCH must return 401");

  let got429 = false;
  for (let i = 0; i < 6; i++) {
    const attempt = await fetch(`${base}/api/pms/auth`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "attacker", password: `wrong-${i}` }),
    });
    if (attempt.status === 429) got429 = true;
    else assert.equal(attempt.status, 401);
  }
  assert.ok(got429, "6th failed PMS login attempt must return 429");
  console.log("[PASS] PMS gate, unauthorized PATCH rejection & 429 lockout verified");

  // 4. Unsigned / forged webhook rejected with 401
  const webhookRes = await fetch(`${base}/api/webhooks/payments`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-avelo-signature": "forged" },
    body: JSON.stringify({ type: "payment_intent.succeeded" }),
  });
  assert.equal(webhookRes.status, 401, "Invalid webhook signature must return 401");
  console.log("[PASS] Webhook HMAC rejection verified");

  // 5. Full Guest A booking -> Postgres -> PDF Receipt + Guest B IDOR block
  const jarA = new CookieJar();
  const suffix = Date.now();
  const signupA = await fetchWithJar(`${base}/api/auth`, jarA, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "signup",
      name: "Alice Audit",
      email: `alice.${suffix}@example.com`,
      password: "AuditPassword123!",
    }),
  });
  assert.equal(signupA.status, 201, "Guest A signup failed");

  const d1 = new Date(Date.now() + 25 * 86400000).toISOString().split("T")[0];
  const d2 = new Date(Date.now() + 27 * 86400000).toISOString().split("T")[0];
  const holdRes = await fetchWithJar(`${base}/api/holds`, jarA, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId: "room-kyoto-ryokan",
      ratePlanId: "flex",
      checkIn: d1,
      checkOut: d2,
      adults: 2,
      children: 0,
      climate: "AC",
    }),
  });
  assert.equal(holdRes.status, 201, "Hold creation failed");
  const hold = await holdRes.json();

  const jarB = new CookieJar();
  const signupB = await fetchWithJar(`${base}/api/auth`, jarB, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "signup",
      name: "Bob Intruder",
      email: `bob.${suffix}@example.com`,
      password: "AuditPassword123!",
    }),
  });
  assert.equal(signupB.status, 201, "Guest B signup failed");

  const stealHoldRes = await fetchWithJar(
    `${base}/api/holds?holdId=${encodeURIComponent(hold.holdId)}`,
    jarB,
    { method: "DELETE" }
  );
  assert.equal(stealHoldRes.status, 403, "Guest B must not release Guest A hold");

  const intentRes = await fetchWithJar(`${base}/api/payments/intent`, jarA, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      holdId: hold.holdId,
      roomId: "room-kyoto-ryokan",
      ratePlanId: "flex",
      checkIn: d1,
      checkOut: d2,
      adults: 2,
      children: 0,
      climate: "AC",
    }),
  });
  assert.equal(intentRes.status, 200);
  const intent = await intentRes.json();

  let bookingCode = null;
  if (intent.provider === "stripe_sandbox") {
    const confirmRes = await fetchWithJar(`${base}/api/payments/confirm`, jarA, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": hold.holdId,
      },
      body: JSON.stringify({
        holdId: hold.holdId,
        paymentIntentId: intent.paymentIntentId,
        intentToken: intent.intentToken,
        provider: intent.provider,
        roomId: "room-kyoto-ryokan",
        ratePlanId: "flex",
        checkIn: d1,
        checkOut: d2,
        adults: 2,
        children: 0,
        climate: "AC",
        guestName: "Alice Audit",
        guestEmail: `alice.${suffix}@example.com`,
        cardBrand: "Visa",
        cardLast4: "4242",
      }),
    });
    assert.equal(confirmRes.status, 201, "Payment confirmation failed");
    const confirmed = await confirmRes.json();
    bookingCode = confirmed.reservation.confirmationCode;

    const pdfA = await fetchWithJar(
      `${base}/api/reservations/${encodeURIComponent(bookingCode)}/receipt?format=pdf`,
      jarA
    );
    assert.equal(pdfA.status, 200, "Guest A should download own PDF receipt");
    const pdfHead = Buffer.from(await pdfA.arrayBuffer()).subarray(0, 5).toString("utf8");
    assert.equal(pdfHead, "%PDF-", "Receipt response must be valid PDF");

    const idorReceipt = await fetchWithJar(
      `${base}/api/reservations/${encodeURIComponent(bookingCode)}/receipt`,
      jarB
    );
    assert.equal(idorReceipt.status, 403, "Guest B receipt IDOR must return 403");

    const idorCancel = await fetchWithJar(
      `${base}/api/reservations/${encodeURIComponent(bookingCode)}/cancel`,
      jarB,
      { method: "POST" }
    );
    assert.equal(idorCancel.status, 403, "Guest B cancel IDOR must return 403");

    // Clean up test booking & inventory
    const cleanup = await fetchWithJar(
      `${base}/api/reservations/${encodeURIComponent(bookingCode)}/cancel`,
      jarA,
      { method: "POST" }
    );
    assert.equal(cleanup.status, 200, "Guest A should cancel own test booking");
    console.log(`[PASS] End-to-end booking, PDF receipt & cross-user IDOR blocking verified (${bookingCode})`);
  } else {
    // Release hold when live Stripe Elements interaction is required
    await fetchWithJar(
      `${base}/api/holds?holdId=${encodeURIComponent(hold.holdId)}`,
      jarA,
      { method: "DELETE" }
    );
    console.log("[PASS] Live Stripe PaymentIntent & hold IDOR checks verified");
  }
}

async function main() {
  const urlFlagIdx = process.argv.indexOf("--base-url");
  const baseUrl = urlFlagIdx >= 0 ? process.argv[urlFlagIdx + 1] : "";

  scanClientBundles();
  checkTrackedEnvFiles();

  if (baseUrl) {
    await runLiveE2E(baseUrl);
  }
}

main().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
