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

export function getEffectiveNightlyMinor(
  room: HotelRoom,
  climateFilter: "ALL" | ClimateChoice = "ALL"
): number {
  if (climateFilter === "NON_AC" && room.climateOptions.includes("NON_AC")) {
    return Math.max(1000, room.baseNightlyMinor - room.nonAcDiscountMinor);
  }
  return room.baseNightlyMinor;
}

export function roomMatchesSearch(
  room: HotelRoom,
  opts: {
    query: string;
    category: string;
    climateFilter: "ALL" | ClimateChoice;
    maxNightlyUsd: number;
    totalGuests: number;
    onlyRefundable?: boolean;
  }
): boolean {
  if (opts.category !== "All" && room.category !== opts.category) {
    return false;
  }
  if (
    opts.climateFilter !== "ALL" &&
    !room.climateOptions.includes(opts.climateFilter)
  ) {
    return false;
  }
  if (opts.onlyRefundable && !room.ratePlans.some((p) => p.isRefundable)) {
    return false;
  }

  const effectiveNightlyMinor = getEffectiveNightlyMinor(room, opts.climateFilter);
  if (effectiveNightlyMinor / 100 > opts.maxNightlyUsd) {
    return false;
  }
  if (room.maxAdults + room.maxChildren < opts.totalGuests) {
    return false;
  }

  const q = opts.query.trim().toLowerCase();
  if (q) {
    const amenitiesText = room.amenities.map((a) => `${a.label} ${a.category}`).join(" ");
    const highlightsText = room.highlights
      .map((h) => `${h.title} ${h.description}`)
      .join(" ");
    const hay =
      `${room.name} ${room.propertyName} ${room.location} ${room.country} ${room.region} ${room.category} ${room.description} ${amenitiesText} ${highlightsText}`.toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);
    if (!tokens.every((token) => hay.includes(token))) {
      return false;
    }
  }
  return true;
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
