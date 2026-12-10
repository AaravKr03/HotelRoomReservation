"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Minus, Plus, ShieldCheck, Snowflake, Wind } from "lucide-react";
import { addDaysIso, useBooking } from "@/context/BookingContext";
import {
  calculateNights,
  cn,
  getMaxBookingDateIso,
  isValidStayDateIso,
} from "@/lib/utils";
import { SPRING_SMOOTH } from "@/components/MotionPrimitives";

export function FilterSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { filters, updateFilters, setStayNights } = useBooking();
  const nights = calculateNights(filters.checkIn, filters.checkOut);
  const [checkInDraft, setCheckInDraft] = useState(filters.checkIn);
  const [checkOutDraft, setCheckOutDraft] = useState(filters.checkOut);
  const [dateError, setDateError] = useState("");

  const todayIso = new Date().toISOString().split("T")[0];
  const maxBookingIso = getMaxBookingDateIso();

  useEffect(() => {
    setCheckInDraft(filters.checkIn);
    setCheckOutDraft(filters.checkOut);
  }, [filters.checkIn, filters.checkOut, open]);

  useEffect(() => {
    if (open) setDateError("");
  }, [open]);

  const validateRawDiff = (startIso: string, endIso: string): string | null => {
    if (!isValidStayDateIso(startIso) || !isValidStayDateIso(endIso)) {
      return `Please enter a valid stay date between today and ${maxBookingIso}.`;
    }
    if (startIso < todayIso) {
      return "Check-in date cannot be in the past.";
    }
    const diff = Math.round(
      (new Date(`${endIso}T00:00:00Z`).getTime() -
        new Date(`${startIso}T00:00:00Z`).getTime()) /
        (1000 * 60 * 60 * 24)
    );
    if (!Number.isFinite(diff) || diff < 1) {
      return "Check-out must be at least 1 night after check-in.";
    }
    if (diff > 30) {
      return "Online stays can be booked for up to 30 nights.";
    }
    return null;
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[60] bg-black/45 backdrop-blur-xs"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Stay and Filter Options"
            initial={{ y: "100%", opacity: 0.5 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0.5 }}
            transition={SPRING_SMOOTH}
            className="fixed inset-x-0 bottom-0 z-[60] mx-auto flex max-h-[86vh] max-w-xl flex-col overflow-hidden rounded-t-[32px] border border-[var(--border-glass)] bg-[var(--bg-surface)] shadow-2xl backdrop-blur-2xl sm:bottom-6 sm:rounded-[32px]"
          >
            <div className="px-6 pt-5 pb-3">
              <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[var(--bg-subtle)] sm:hidden" />

              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-xl font-medium text-[var(--text-primary)]">
                  Stay & Filter Options
                </h2>
                <button
                  onClick={onClose}
                  aria-label="Close filters"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 pb-4">
              {/* Dates & Number of Days/Nights */}
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <label className="block rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Check-in
                    </span>
                    <input
                      type="date"
                      min={todayIso}
                      max={maxBookingIso}
                      value={checkInDraft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCheckInDraft(val);
                        if (!isValidStayDateIso(val) || val < todayIso) {
                          setDateError(`Please select a valid check-in date (today to ${maxBookingIso}).`);
                          return;
                        }
                        const nextOut = addDaysIso(val, nights);
                        setDateError("");
                        setCheckOutDraft(nextOut);
                        updateFilters({ checkIn: val, checkOut: nextOut });
                      }}
                      className="mt-1 w-full bg-transparent text-sm font-bold text-[var(--text-primary)] focus:outline-none"
                    />
                  </label>

                  <label
                    className={cn(
                      "block rounded-2xl border bg-[var(--bg-canvas)] p-3",
                      dateError ? "border-rose-500/70" : "border-[var(--border-subtle)]"
                    )}
                  >
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Check-out
                    </span>
                    <input
                      type="date"
                      min={addDaysIso(filters.checkIn, 1)}
                      max={addDaysIso(filters.checkIn, 30)}
                      value={checkOutDraft}
                      aria-invalid={Boolean(dateError)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCheckOutDraft(val);
                        const err = validateRawDiff(filters.checkIn, val);
                        if (err) {
                          setDateError(err);
                          return;
                        }
                        setDateError("");
                        updateFilters({ checkOut: val });
                      }}
                      className="mt-1 w-full bg-transparent text-sm font-bold text-[var(--text-primary)] focus:outline-none"
                    />
                  </label>
                </div>
                {dateError && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500">
                    <span>{dateError}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setCheckInDraft(filters.checkIn);
                        setCheckOutDraft(filters.checkOut);
                        setDateError("");
                      }}
                      className="shrink-0 font-bold underline"
                    >
                      Reset
                    </button>
                  </div>
                )}
              </div>

              {/* Explicit Number of Days / Nights Selector */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      Number of Days (Nights)
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Automatically updates check-out date
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setStayNights(nights - 1)}
                      aria-label="Decrease nights"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-12 text-center text-sm font-extrabold tabular-nums">
                      {nights} {nights === 1 ? "Day" : "Days"}
                    </span>
                    <button
                      onClick={() => setStayNights(nights + 1)}
                      aria-label="Increase nights"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {[1, 2, 3, 5, 7].map((preset) => (
                    <button
                      key={preset}
                      onClick={() => setStayNights(preset)}
                      className={cn(
                        "rounded-full px-3 py-1 text-xs font-bold transition-colors",
                        nights === preset
                          ? "bg-[var(--accent-obsidian)] text-[var(--accent-foreground)]"
                          : "bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      )}
                    >
                      {preset} {preset === 1 ? "Night" : "Nights"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Adults & Children Steppers */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">Adults</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">Age 13+</p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={() =>
                        updateFilters({ adults: Math.max(1, filters.adults - 1) })
                      }
                      aria-label="Decrease adults"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-5 text-center text-sm font-bold tabular-nums">
                      {filters.adults}
                    </span>
                    <button
                      onClick={() =>
                        updateFilters({ adults: Math.min(6, filters.adults + 1) })
                      }
                      aria-label="Increase adults"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">Children</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">Ages 0–12</p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={() =>
                        updateFilters({ children: Math.max(0, filters.children - 1) })
                      }
                      aria-label="Decrease children"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-5 text-center text-sm font-bold tabular-nums">
                      {filters.children}
                    </span>
                    <button
                      onClick={() =>
                        updateFilters({ children: Math.min(4, filters.children + 1) })
                      }
                      aria-label="Increase children"
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* AC vs Non-AC Climate Preference */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Room Climate Preference
                </p>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {[
                    { id: "ALL" as const, label: "Any Room", icon: null },
                    { id: "AC" as const, label: "AC Suite", icon: Snowflake },
                    { id: "NON_AC" as const, label: "Non-AC", icon: Wind },
                  ].map((opt) => {
                    const active = filters.climateFilter === opt.id;
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        onClick={() =>
                          updateFilters({
                            climateFilter: opt.id,
                            ...(opt.id !== "ALL"
                              ? { preferredClimate: opt.id }
                              : {}),
                          })
                        }
                        className={cn(
                          "flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition-all",
                          active
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                        )}
                      >
                        {Icon && <Icon className="h-3.5 w-3.5" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Max Nightly Budget */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[var(--text-primary)]">
                    Max Nightly Rate
                  </span>
                  <span className="text-sm font-extrabold tabular-nums text-[var(--accent)]">
                    ${filters.maxNightlyUsd}/night
                  </span>
                </div>
                <input
                  type="range"
                  min={150}
                  max={500}
                  step={10}
                  value={filters.maxNightlyUsd}
                  onChange={(e) =>
                    updateFilters({ maxNightlyUsd: Number(e.target.value) })
                  }
                  className="mt-3 w-full accent-[var(--accent)]"
                />
              </div>

              {/* Free Cancellation Toggle */}
              <button
                onClick={() =>
                  updateFilters({ onlyRefundable: !filters.onlyRefundable })
                }
                className="flex w-full items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-left"
              >
                <div className="flex items-center gap-3">
                  <ShieldCheck className="h-5 w-5 text-[var(--accent)]" />
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      Free Cancellation Only
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Show flexible rate plans
                    </p>
                  </div>
                </div>
                <div
                  className={`flex h-6 w-11 items-center rounded-full p-1 transition-colors ${
                    filters.onlyRefundable
                      ? "bg-[var(--accent)]"
                      : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <motion.div
                    layout
                    transition={SPRING_SMOOTH}
                    className={`h-4 w-4 rounded-full bg-white shadow-sm ${
                      filters.onlyRefundable ? "ml-auto" : "ml-0"
                    }`}
                  />
                </div>
              </button>
            </div>

            <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-glass)] px-6 py-4 backdrop-blur-xl">
              <button
                onClick={() => {
                  if (dateError) {
                    // Reject invalid keyboard date and restore last valid date cleanly
                    setCheckInDraft(filters.checkIn);
                    setCheckOutDraft(filters.checkOut);
                    setDateError("");
                    return;
                  }
                  onClose();
                }}
                className="w-full rounded-full bg-[var(--accent-obsidian)] py-3.5 text-sm font-bold text-[var(--accent-foreground)] shadow-lg transition-opacity hover:opacity-90"
              >
                {dateError ? "Revert Invalid Date & Keep Stay" : "Apply Selection"}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
