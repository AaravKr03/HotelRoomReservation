import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getPmsDashboardData,
  getPublicInventorySummary,
  updatePmsInventory,
} from "@/lib/bookingEngine";
import { isPmsAuthorized } from "@/lib/guestSession";
import { checkRateLimit, getClientIdentifier, verifySameOrigin } from "@/lib/security";

const PmsPatchSchema = z.object({
  roomId: z.string().min(1),
  allotmentDelta: z.number().int().min(-10).max(50).optional(),
  stopSell: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  const rl = checkRateLimit(`pms_get:${getClientIdentifier(request)}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }
  const authorized = isPmsAuthorized(request);
  if (!authorized) {
    const publicSummary = await getPublicInventorySummary();
    return NextResponse.json({
      authorized: false,
      roomSummary: publicSummary,
      reservations: [],
      syncLogs: [],
    });
  }

  const data = await getPmsDashboardData();
  return NextResponse.json({ authorized: true, ...data });
}

export async function PATCH(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const rl = checkRateLimit(`pms_patch:${getClientIdentifier(request)}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many PMS update requests" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }
  if (!isPmsAuthorized(request)) {
    return NextResponse.json(
      { error: "Front-desk PMS authentication required" },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const parsed = PmsPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid PMS update", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const updated = await updatePmsInventory(parsed.data);
    return NextResponse.json({ authorized: true, ...updated });
  } catch (err) {
    if (err instanceof Error && err.message === "Room type not found") {
      return NextResponse.json({ error: "Room type not found" }, { status: 404 });
    }
    console.error("[PATCH /api/pms] Unexpected error:", err);
    return NextResponse.json({ error: "PMS update failed" }, { status: 400 });
  }
}
