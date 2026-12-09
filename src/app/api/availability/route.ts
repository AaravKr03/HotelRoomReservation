import { NextRequest, NextResponse } from "next/server";
import { HOTEL_ROOMS } from "@/data/hotels";
import { calculatePriceBreakdown, type ClimateChoice } from "@/lib/pricing";
import { getRoomAvailability, validateStayDates } from "@/lib/bookingEngine";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const checkIn =
    searchParams.get("checkIn") ?? new Date().toISOString().split("T")[0];
  const checkOut =
    searchParams.get("checkOut") ??
    new Date(Date.now() + 3 * 86400000).toISOString().split("T")[0];

  const dateValidation = validateStayDates(checkIn, checkOut);
  if (!dateValidation.ok) {
    return NextResponse.json({ error: dateValidation.error }, { status: 400 });
  }

  const rawAdults = Number(searchParams.get("adults") ?? "2");
  const rawChildren = Number(searchParams.get("children") ?? "0");
  const adults = Number.isFinite(rawAdults)
    ? Math.max(1, Math.min(6, Math.trunc(rawAdults)))
    : 2;
  const children = Number.isFinite(rawChildren)
    ? Math.max(0, Math.min(4, Math.trunc(rawChildren)))
    : 0;
  const guests = adults + children;
  const climateParam = (searchParams.get("climate") ?? "ALL").toUpperCase();
  const query = (searchParams.get("q") ?? "").toLowerCase();

  const matchingRooms = HOTEL_ROOMS.filter((room) => {
    if (room.maxAdults + room.maxChildren < guests) return false;
    if (
      (climateParam === "AC" || climateParam === "NON_AC") &&
      !room.climateOptions.includes(climateParam as ClimateChoice)
    ) {
      return false;
    }
    if (query) {
      const hay = `${room.name} ${room.propertyName} ${room.location} ${room.country} ${room.category}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const results = await Promise.all(
    matchingRooms.map(async (room) => {
      const availability = await getRoomAvailability(room.id, checkIn, checkOut);
      const chosenClimate: ClimateChoice =
        climateParam === "NON_AC" && room.climateOptions.includes("NON_AC")
          ? "NON_AC"
          : room.climateOptions[0];
      const quote = calculatePriceBreakdown(
        room,
        room.ratePlans[0],
        checkIn,
        checkOut,
        1,
        chosenClimate
      );
      return {
        ...room,
        availability,
        quote,
      };
    })
  );

  return NextResponse.json({ checkIn, checkOut, adults, children, guests, results });
}
