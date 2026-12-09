import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

const GUEST_BOOKINGS_COOKIE = "avelo_guest_bookings";
const GUEST_SESSION_COOKIE = "avelo_guest_session";
const OWNER_TOKEN_COOKIE = "avelo_owner_token";
const PMS_COOKIE_NAME = "avelo_pms_session";

const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString("hex");

export interface GuestSessionPayload {
  userId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  isDemo: boolean;
  exp: number;
}

export function getSessionSecret(): string {
  const dedicated = process.env.SESSION_SECRET?.trim();
  if (dedicated && dedicated.length >= 16) return dedicated;

  const fallbackWebhook = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (fallbackWebhook && fallbackWebhook.length >= 16) return fallbackWebhook;

  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be configured in production");
  }
  return EPHEMERAL_DEV_SECRET;
}

function signValue(value: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(value)
    .digest("hex");
}

export function constantTimeMatch(aStr: string, bStr: string): boolean {
  const aHash = crypto.createHash("sha256").update(aStr, "utf8").digest();
  const bHash = crypto.createHash("sha256").update(bStr, "utf8").digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

function setSecureCookie(
  request: NextRequest,
  response: NextResponse,
  name: string,
  value: string,
  maxAgeSeconds: number
): void {
  const isHttps =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https";

  response.cookies.set(name, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

// ---------------------------------------------------------------------------
// Authenticated Guest Session Cookie
// ---------------------------------------------------------------------------

export function readGuestSession(request: NextRequest): GuestSessionPayload | null {
  const raw = request.cookies.get(GUEST_SESSION_COOKIE)?.value;
  if (!raw) return null;
  const dotIdx = raw.lastIndexOf(".");
  if (dotIdx <= 0) return null;

  const encoded = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  try {
    if (!constantTimeMatch(signValue(encoded), sig)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (
      typeof parsed?.userId === "string" &&
      typeof parsed?.email === "string" &&
      typeof parsed?.name === "string" &&
      Number(parsed?.exp) > Date.now()
    ) {
      return {
        userId: parsed.userId,
        email: parsed.email,
        name: parsed.name,
        avatarUrl: typeof parsed.avatarUrl === "string" ? parsed.avatarUrl : null,
        isDemo: Boolean(parsed.isDemo),
        exp: Number(parsed.exp),
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function attachGuestSessionCookie(
  request: NextRequest,
  response: NextResponse,
  user: { id: string; email: string; name: string; avatarUrl: string | null; isDemo: boolean }
): void {
  const payload: GuestSessionPayload = {
    userId: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    isDemo: user.isDemo,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 14,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signValue(encoded);
  setSecureCookie(request, response, GUEST_SESSION_COOKIE, `${encoded}.${sig}`, 60 * 60 * 24 * 14);
}

export function clearGuestSessionCookies(response: NextResponse): void {
  response.cookies.delete(GUEST_SESSION_COOKIE);
  response.cookies.delete(GUEST_BOOKINGS_COOKIE);
  response.cookies.delete(OWNER_TOKEN_COOKIE);
}

// ---------------------------------------------------------------------------
// Anonymous / Per-Browser Owner Token (for guest checkout before sign-in)
// ---------------------------------------------------------------------------

export function readOwnerToken(request: NextRequest): string | null {
  const raw = request.cookies.get(OWNER_TOKEN_COOKIE)?.value;
  if (!raw) return null;
  const dotIdx = raw.lastIndexOf(".");
  if (dotIdx <= 0) return null;

  const token = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  if (!constantTimeMatch(signValue(token), sig)) return null;
  return token;
}

export function attachOwnerTokenCookie(
  request: NextRequest,
  response: NextResponse,
  token: string
): void {
  const sig = signValue(token);
  setSecureCookie(request, response, OWNER_TOKEN_COOKIE, `${token}.${sig}`, 60 * 60 * 24 * 30);
}

export function generateOwnerToken(): string {
  return `own_${crypto.randomBytes(16).toString("hex")}`;
}

// ---------------------------------------------------------------------------
// Per-Browser Authorized Booking Codes (no hardcoded global fallback!)
// ---------------------------------------------------------------------------

export function readAuthorizedBookingCodes(request: NextRequest): string[] {
  const raw = request.cookies.get(GUEST_BOOKINGS_COOKIE)?.value;
  if (!raw) return [];
  const dotIdx = raw.lastIndexOf(".");
  if (dotIdx <= 0) return [];

  const encoded = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  try {
    const json = Buffer.from(encoded, "base64url").toString("utf8");
    if (!constantTimeMatch(signValue(json), sig)) return [];
    const parsed = JSON.parse(json);
    if (Array.isArray(parsed)) {
      return Array.from(new Set(parsed.filter((c): c is string => typeof c === "string")));
    }
  } catch {
    return [];
  }
  return [];
}

export function attachAuthorizedBookingCookie(
  request: NextRequest,
  response: NextResponse,
  confirmationCode: string
): void {
  const existing = readAuthorizedBookingCodes(request);
  const merged = Array.from(new Set([...existing, confirmationCode])).slice(-20);
  const json = JSON.stringify(merged);
  const encoded = Buffer.from(json, "utf8").toString("base64url");
  const sig = signValue(json);

  setSecureCookie(request, response, GUEST_BOOKINGS_COOKIE, `${encoded}.${sig}`, 60 * 60 * 24 * 30);
}

export function isAuthorizedForBooking(
  request: NextRequest,
  reservation: {
    confirmationCode: string;
    guestUserId?: string | null;
    ownerToken?: string | null;
  }
): boolean {
  const session = readGuestSession(request);
  if (session && reservation.guestUserId && session.userId === reservation.guestUserId) {
    return true;
  }

  const ownerToken = readOwnerToken(request);
  if (ownerToken && reservation.ownerToken && ownerToken === reservation.ownerToken) {
    return true;
  }

  const codes = readAuthorizedBookingCodes(request);
  return codes.includes(reservation.confirmationCode);
}

// ---------------------------------------------------------------------------
// Staff PMS Authentication (Username + Password + Signed HttpOnly Session)
// ---------------------------------------------------------------------------

export function verifyPmsCredentials(username: string, password: string): boolean {
  const envUser = process.env.PMS_STAFF_USERNAME?.trim();
  const envPass = process.env.PMS_ADMIN_KEY?.trim();

  if (process.env.NODE_ENV === "production") {
    if (!envUser || !envPass || envPass.length < 4) {
      return false;
    }
    return (
      constantTimeMatch(username.trim().toLowerCase(), envUser.toLowerCase()) &&
      constantTimeMatch(password.trim(), envPass)
    );
  }

  const expectedUser = envUser || "frontdesk";
  const expectedPass = envPass && envPass.length >= 4 ? envPass : "2026";
  return (
    constantTimeMatch(username.trim().toLowerCase(), expectedUser.toLowerCase()) &&
    constantTimeMatch(password.trim(), expectedPass)
  );
}

export function isPmsAuthorized(request: NextRequest): boolean {
  const headerKey = request.headers.get("x-pms-admin-key");
  const envPass = process.env.PMS_ADMIN_KEY?.trim();
  if (headerKey && envPass && constantTimeMatch(headerKey, envPass)) {
    return true;
  }

  const raw = request.cookies.get(PMS_COOKIE_NAME)?.value;
  if (!raw) return false;
  const dotIdx = raw.lastIndexOf(".");
  if (dotIdx <= 0) return false;

  const payload = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  if (!constantTimeMatch(signValue(payload), sig)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return parsed?.role === "pms_admin" && Number(parsed?.exp) > Date.now();
  } catch {
    return false;
  }
}

export function attachPmsSessionCookie(
  request: NextRequest,
  response: NextResponse,
  username: string
): void {
  const payload = Buffer.from(
    JSON.stringify({
      role: "pms_admin",
      staff: username,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    }),
    "utf8"
  ).toString("base64url");
  const sig = signValue(payload);
  setSecureCookie(request, response, PMS_COOKIE_NAME, `${payload}.${sig}`, 60 * 60 * 12);
}

export function clearPmsSessionCookie(response: NextResponse): void {
  response.cookies.delete(PMS_COOKIE_NAME);
}
