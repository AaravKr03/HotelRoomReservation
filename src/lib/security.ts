import type { NextRequest } from "next/server";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

function pruneExpiredBuckets(now: number): void {
  for (const [k, b] of buckets.entries()) {
    if (b.resetAt <= now) {
      buckets.delete(k);
    }
  }
  while (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (!oldestKey) break;
    buckets.delete(oldestKey);
  }
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  increment = true
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    if (increment) {
      if (buckets.size >= MAX_BUCKETS) {
        pruneExpiredBuckets(now);
      }
      buckets.set(key, { count: 1, resetAt: now + windowMs });
    } else if (existing) {
      buckets.delete(key);
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  if (increment) {
    existing.count += 1;
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function getClientIdentifier(request: NextRequest): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for");
  if (vercelIp) {
    const first = vercelIp.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (hops.length > 0) {
      // Rightmost hop is appended by the immediate reverse proxy rather than client-spoofed leftmost header.
      return hops[hops.length - 1];
    }
  }
  return "local-client";
}

export function verifySameOrigin(request: NextRequest): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase().trim();
  if (secFetchSite === "cross-site") {
    return false;
  }

  const rawHost =
    request.headers.get("host") ??
    request.headers.get("x-vercel-forwarded-host") ??
    request.headers.get("x-forwarded-host");
  const host = rawHost?.split(",")[0]?.trim();

  const origin = request.headers.get("origin");
  if (origin) {
    if (!host) return false;
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    if (!host) return false;
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }

  // Allow non-browser server-to-server/CLI calls omitting Origin/Referer when not flagged cross-site.
  return true;
}

export function stripControlChars(input: string): string {
  return input.replace(/[\x00-\x1F\x7F]/g, " ").trim();
}
