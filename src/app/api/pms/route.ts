import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getPmsDashboardData,
  getPublicInventorySummary,
  updatePmsInventory,
} from "@/lib/bookingEngine";
import { isPmsAuthorized } from "@/lib/guestSession";
import { verifySameOrigin } from "@/lib/security";

const PmsPatchSchema = z.object({
  roomId: z.string().min(1),
  allotmentDelta: z.number().int().min(-10).max(50).optional(),
  stopSell: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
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
    const msg = err instanceof Error ? err.message : "PMS update failed";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
