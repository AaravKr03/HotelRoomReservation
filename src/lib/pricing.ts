import type { HotelRoom, RatePlan } from "@/data/hotels";
import { calculateNights } from "@/lib/utils";

export type ClimateChoice = "AC" | "NON_AC";

export interface PriceBreakdown {
  nights: number;
  climate: ClimateChoice;
  nightlyRateMinor: number;
  climateAdjustmentPerNightMinor: number;
  roomSubtotalMinor: number;
  taxesMinor: number;
  cityFeesMinor: number;
  totalMinor: number;
  savingsMinor: number;
}

export function calculatePriceBreakdown(
  room: HotelRoom,
  ratePlan: RatePlan,
  checkIn: string,
  checkOut: string,
  roomsCount = 1,
  climate: ClimateChoice = "AC"
): PriceBreakdown {
  const nights = calculateNights(checkIn, checkOut);
  const standardNightly = room.baseNightlyMinor;
  const effectiveClimate: ClimateChoice = room.climateOptions.includes(climate)
    ? climate
    : room.climateOptions[0];
  const climateAdjustmentPerNightMinor =
    effectiveClimate === "NON_AC" ? -room.nonAcDiscountMinor : 0;

  const nightlyRateMinor = Math.max(
    1000,
    Math.round(standardNightly * ratePlan.priceMultiplier) +
      climateAdjustmentPerNightMinor
  );
  const roomSubtotalMinor = nightlyRateMinor * nights * roomsCount;
  const taxesMinor = Math.round(roomSubtotalMinor * room.taxRate);
  const cityFeesMinor = room.cityFeePerNightMinor * nights * roomsCount;
  const totalMinor = roomSubtotalMinor + taxesMinor + cityFeesMinor;
  const standardSubtotal = standardNightly * nights * roomsCount;
  const savingsMinor = Math.max(0, standardSubtotal - roomSubtotalMinor);

  return {
    nights,
    climate: effectiveClimate,
    nightlyRateMinor,
    climateAdjustmentPerNightMinor,
    roomSubtotalMinor,
    taxesMinor,
    cityFeesMinor,
    totalMinor,
    savingsMinor,
  };
}
