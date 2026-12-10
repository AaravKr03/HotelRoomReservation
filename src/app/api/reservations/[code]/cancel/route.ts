import { NextRequest, NextResponse } from "next/server";
import {
  cancelReservationByCode,
  getReservationWithAccessByCode,
} from "@/lib/bookingEngine";
import { isAuthorizedForBooking, isPmsAuthorized } from "@/lib/guestSession";
import { checkRateLimit, getClientIdentifier, verifySameOrigin } from "@/lib/security";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected" }, { status: 403 });
  }
  const rl = checkRateLimit(`cancel_post:${getClientIdentifier(request)}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many cancellation attempts. Please wait shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }
  const { code } = await params;
  const loaded = await getReservationWithAccessByCode(code);

  if (
    !loaded ||
    (!isAuthorizedForBooking(request, loaded.access) && !isPmsAuthorized(request))
  ) {
    return NextResponse.json(
      { error: "Not authorized to cancel this reservation" },
      { status: 403 }
    );
  }

  const updated = await cancelReservationByCode(code);
  if (!updated) {
    return NextResponse.json({ error: "Reservation not found" }, { status: 404 });
  }
  return NextResponse.json({ reservation: updated });
}
