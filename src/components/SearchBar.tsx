"use client";

import React from "react";
import { motion } from "framer-motion";
import { Search, SlidersHorizontal, Calendar, Users, Snowflake, Wind, X } from "lucide-react";
import { useBooking } from "@/context/BookingContext";
import { calculateNights, formatShortDate } from "@/lib/utils";
import { SPRING_BOUNCY } from "@/components/MotionPrimitives";

export function SearchBar({ onOpenFilter }: { onOpenFilter: () => void }) {
  const { filters, updateFilters } = useBooking();
  const nights = calculateNights(filters.checkIn, filters.checkOut);
  const guestLabel =
    filters.children > 0
      ? `${filters.adults}A, ${filters.children}K`
      : `${filters.adults} ${filters.adults === 1 ? "Adult" : "Adults"}`;

  return (
    <div className="w-full">
      <div className="flex flex-col gap-2.5 rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-2.5 shadow-[var(--shadow-dock)] backdrop-blur-2xl sm:flex-row sm:items-center sm:rounded-full sm:p-2">
        {/* Destination / Suite Search Input */}
        <div className="relative flex flex-1 items-center px-3 py-1.5 sm:py-1">
          <Search className="mr-3 h-[18px] w-[18px] shrink-0 text-[var(--accent)]" />
          <input
            type="text"
            value={filters.query}
            onChange={(e) => updateFilters({ query: e.target.value })}
            placeholder="Search Santorini, Kyoto, private pool..."
            className="w-full bg-transparent text-base font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none sm:text-sm"
          />
          {filters.query && (
            <button
              onClick={() => updateFilters({ query: "" })}
              aria-label="Clear search"
              className="ml-2 rounded-full p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="hidden h-7 w-px bg-[var(--border-subtle)] sm:block" />

        {/* Days, Adults/Children, and AC/Non-AC Interactive Pills */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 px-1 sm:justify-start sm:px-0">
          <button
            onClick={onOpenFilter}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] backdrop-blur-md transition-colors hover:opacity-90"
          >
            <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span className="tabular-nums">
              {formatShortDate(filters.checkIn)} • {nights}N
            </span>
          </button>

          <button
            onClick={onOpenFilter}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] backdrop-blur-md transition-colors hover:opacity-90"
          >
            <Users className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span className="tabular-nums">{guestLabel}</span>
          </button>

          <button
            onClick={() => {
              const next =
                filters.climateFilter === "ALL"
                  ? "AC"
                  : filters.climateFilter === "AC"
                    ? "NON_AC"
                    : "ALL";
              updateFilters({
                climateFilter: next,
                ...(next !== "ALL" ? { preferredClimate: next } : {}),
              });
            }}
            aria-label="Toggle AC or Non-AC filter"
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-luxury)] bg-[var(--accent-soft)] px-3 py-2 text-xs font-bold text-[var(--accent)] transition-colors hover:opacity-90"
          >
            {filters.climateFilter === "NON_AC" ? (
              <>
                <Wind className="h-3.5 w-3.5" />
                <span>Non-AC</span>
              </>
            ) : filters.climateFilter === "AC" ? (
              <>
                <Snowflake className="h-3.5 w-3.5" />
                <span>AC</span>
              </>
            ) : (
              <>
                <Snowflake className="h-3.5 w-3.5" />
                <span>Climate Control</span>
              </>
            )}
          </button>

          <motion.button
            whileTap={{ scale: 0.92 }}
            whileHover={{ scale: 1.03 }}
            transition={SPRING_BOUNCY}
            onClick={onOpenFilter}
            aria-label="Open stay and room filters"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-obsidian)] text-[var(--accent-foreground)] shadow-md transition-colors hover:bg-[var(--accent)] hover:text-white"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </motion.button>
        </div>
      </div>
    </div>
  );
}
