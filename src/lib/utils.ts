import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMoney(minorUnits: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: minorUnits % 100 === 0 ? 0 : 2,
  }).format(minorUnits / 100);
}

export function getMaxBookingDateIso(): string {
  const maxYear = new Date().getUTCFullYear() + 3;
  return `${maxYear}-12-31`;
}

export function isValidStayDateIso(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const year = Number(isoDate.slice(0, 4));
  const maxYear = new Date().getUTCFullYear() + 3;
  if (!Number.isInteger(year) || year < 2024 || year > maxYear) return false;
  const d = new Date(`${isoDate}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().split("T")[0] === isoDate;
}

export function calculateNights(checkIn: string, checkOut: string): number {
  if (!isValidStayDateIso(checkIn) || !isValidStayDateIso(checkOut)) {
    return 1;
  }
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  if (!Number.isFinite(diff)) return 1;
  return Math.max(1, Math.min(30, diff));
}

export function formatShortDate(isoDate: string): string {
  if (!isValidStayDateIso(isoDate)) {
    return "Select date";
  }
  const d = new Date(`${isoDate}T00:00:00`);
  if (!Number.isFinite(d.getTime())) return "Select date";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
