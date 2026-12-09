import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  attachPmsSessionCookie,
  clearPmsSessionCookie,
  getPmsPasscode,
  isPmsAuthorized,
} from "@/lib/guestSession";
import {
  checkRateLimit,
  getClientIdentifier,
  verifySameOrigin,
} from "@/lib/security";

const AuthSchema = z.object({
  passcode: z.string().min(1).max(64),
});

export async function GET(request: NextRequest) {
  return NextResponse.json({ authorized: isPmsAuthorized(request) });
}

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }

  const clientIp = getClientIdentifier(request);
  const rl = checkRateLimit(`pms_auth:${clientIp}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait a minute." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = AuthSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Passcode is required" }, { status: 400 });
    }

    if (parsed.data.passcode.trim() !== getPmsPasscode()) {
      return NextResponse.json({ error: "Invalid PMS staff passcode" }, { status: 401 });
    }

    const res = NextResponse.json({ authorized: true });
    attachPmsSessionCookie(request, res);
    return res;
  } catch {
    return NextResponse.json({ error: "Malformed JSON body" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const res = NextResponse.json({ authorized: false });
  clearPmsSessionCookie(res);
  return res;
}
