"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Heart,
  MapPin,
  Star,
  Users,
  Maximize2,
  Clock,
  Sparkles,
  Waves,
  Coffee,
  Sun,
  ShieldCheck,
  ChevronRight,
  X,
  Check,
  ArrowRight,
  Minus,
  Plus,
  Snowflake,
  Wind,
} from "lucide-react";
import type { HotelRoom } from "@/data/hotels";
import { addDaysIso, useBooking } from "@/context/BookingContext";
import { calculatePriceBreakdown, type ClimateChoice } from "@/lib/pricing";
import {
  calculateNights,
  formatMoney,
  formatShortDate,
  cn,
  getMaxBookingDateIso,
  isValidStayDateIso,
} from "@/lib/utils";
import {
  SPRING_BOUNCY,
  SPRING_SMOOTH,
  EASE_EDITORIAL,
} from "@/components/MotionPrimitives";

export function RoomPreviewClient({ room }: { room: HotelRoom }) {
  const router = useRouter();
  const {
    favorites,
    toggleFavorite,
    filters,
    updateFilters,
    setStayNights,
    createHold,
    getEffectiveRoomAllotment,
  } = useBooking();

  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<"overview" | "details">("overview");
  const [selectedPlanId, setSelectedPlanId] = useState(room.ratePlans[0].id);
  const [selectedClimate, setSelectedClimate] = useState<ClimateChoice>(
    room.climateOptions.includes(filters.preferredClimate)
      ? filters.preferredClimate
      : room.climateOptions[0]
  );
  const [amenitiesModalOpen, setAmenitiesModalOpen] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [isReserving, setIsReserving] = useState(false);
  const [reserveError, setReserveError] = useState("");
  const [checkInDraft, setCheckInDraft] = useState(filters.checkIn);
  const [dateError, setDateError] = useState("");

  const todayIso = new Date().toISOString().split("T")[0];
  const maxBookingIso = getMaxBookingDateIso();

  useEffect(() => {
    setCheckInDraft(filters.checkIn);
  }, [filters.checkIn]);

  const nights = calculateNights(filters.checkIn, filters.checkOut);
  const maxGuests = room.maxAdults + room.maxChildren;

  useEffect(() => {
    if (!amenitiesModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAmenitiesModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [amenitiesModalOpen]);

  const isFav = favorites.includes(room.id);
  const { available, stopSell } = getEffectiveRoomAllotment(room);
  const isSoldOut = stopSell || available <= 0;

  const selectedPlan = useMemo(
    () => room.ratePlans.find((p) => p.id === selectedPlanId) ?? room.ratePlans[0],
    [room.ratePlans, selectedPlanId]
  );

  const breakdown = useMemo(
    () =>
      calculatePriceBreakdown(
        room,
        selectedPlan,
        filters.checkIn,
        filters.checkOut,
        1,
        selectedClimate
      ),
    [room, selectedPlan, filters.checkIn, filters.checkOut, selectedClimate]
  );

  const handleBookNow = async () => {
    if (isSoldOut || isReserving) return;
    setReserveError("");
    setIsReserving(true);
    try {
      updateFilters({ preferredClimate: selectedClimate });
      await createHold(room, selectedPlan, selectedClimate);
      router.push("/checkout");
    } catch (err) {
      setReserveError(
        err instanceof Error ? err.message : "Unable to lock suite inventory. Please retry."
      );
      setIsReserving(false);
    }
  };

  const renderHighlightIcon = (icon: string) => {
    switch (icon) {
      case "mapPin":
        return <MapPin className="h-4 w-4 text-[var(--accent)]" />;
      case "waves":
        return <Waves className="h-4 w-4 text-[var(--accent)]" />;
      case "coffee":
        return <Coffee className="h-4 w-4 text-[var(--accent)]" />;
      case "sun":
        return <Sun className="h-4 w-4 text-[var(--accent)]" />;
      case "shield":
        return <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />;
      default:
        return <Sparkles className="h-4 w-4 text-[var(--accent)]" />;
    }
  };

  return (
    <div className="min-h-screen pb-36">
      {/* Top Floating Controls */}
      <div className="pointer-events-none sticky top-3 z-30 mx-auto flex max-w-4xl items-center justify-between px-4 py-2 sm:px-8">
        <motion.button
          whileTap={{ scale: 0.9 }}
          transition={SPRING_BOUNCY}
          onClick={() => router.back()}
          aria-label="Go back"
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-card)] backdrop-blur-xl transition-colors hover:bg-[var(--bg-surface-strong)]"
        >
          <ArrowLeft className="h-[18px] w-[18px]" />
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.82 }}
          transition={SPRING_BOUNCY}
          onClick={() => toggleFavorite(room.id)}
          aria-label="Toggle favorite"
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] backdrop-blur-xl transition-colors hover:bg-[var(--bg-surface-strong)]"
        >
          <Heart
            className={cn(
              "h-[18px] w-[18px] transition-colors",
              isFav
                ? "fill-[var(--accent)] text-[var(--accent)]"
                : "text-[var(--text-primary)]"
            )}
          />
        </motion.button>
      </div>

      <div className="mx-auto max-w-4xl space-y-7 px-5 pt-1 sm:px-8">
        {/* Title + Rating Header */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EASE_EDITORIAL }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-block text-xs uppercase tracking-[0.18em] text-[var(--accent)]">
                {room.propertyName}
              </p>
              <motion.h1
                layoutId={`room-title-${room.id}`}
                transition={SPRING_SMOOTH}
                className="font-editorial mt-1 text-4xl tracking-[0.02em] text-[var(--text-primary)] sm:text-5xl"
              >
                {room.name}
              </motion.h1>
            </div>

            <div className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-bold shadow-xs">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <span className="tabular-nums">{room.rating.toFixed(1)}</span>
              <span className="font-medium text-[var(--text-secondary)]">
                ({room.reviewCount} Reviews)
              </span>
            </div>
          </div>
        </motion.div>

        {/* Rounded Hero Photo Gallery */}
        <motion.div
          layoutId={`room-image-${room.id}`}
          transition={SPRING_SMOOTH}
          className="relative overflow-hidden rounded-[32px] bg-[var(--bg-subtle)] shadow-[var(--shadow-card)]"
        >
          <div className="relative h-[290px] w-full sm:h-[380px]">
            <AnimatePresence mode="wait">
              <motion.img
                key={room.gallery[activePhotoIdx]}
                src={room.gallery[activePhotoIdx]}
                alt={`${room.name} view ${activePhotoIdx + 1}`}
                initial={{ opacity: 0.4, scale: 1.03 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0.4 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                className="h-full w-full object-cover"
              />
            </AnimatePresence>
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />

            <div className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-3 rounded-[22px] border border-white/20 bg-black/35 px-4 py-3 text-white backdrop-blur-md">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{room.location}</p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-white/80">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  {room.distanceLabel}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[11px] font-medium text-white/75">
                  {selectedPlan.name} • {selectedClimate === "AC" ? "AC" : "Non-AC"}
                </p>
                <p className="text-lg font-extrabold tabular-nums">
                  {formatMoney(breakdown.nightlyRateMinor)}
                  <span className="text-xs font-normal text-white/80">/night</span>
                </p>
              </div>
            </div>
          </div>

          <div className="no-scrollbar flex gap-2.5 overflow-x-auto bg-[var(--bg-surface)] p-3">
            {room.gallery.map((imgUrl, idx) => (
              <button
                key={imgUrl}
                onClick={() => setActivePhotoIdx(idx)}
                className={cn(
                  "relative h-14 w-20 shrink-0 overflow-hidden rounded-2xl border-2 transition-all",
                  activePhotoIdx === idx
                    ? "scale-[1.03] border-[var(--accent)]"
                    : "border-transparent opacity-65 hover:opacity-100"
                )}
              >
                <img
                  src={imgUrl}
                  alt={`Thumbnail ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        </motion.div>

        {/* Overview / Details Segmented Tabs */}
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2">
          {(["overview", "details"] as const).map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={cn(
                  "relative rounded-full px-4 py-2 text-sm font-bold capitalize transition-colors",
                  active
                    ? "text-[var(--accent)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="room-tab-indicator"
                    transition={SPRING_SMOOTH}
                    className="absolute inset-0 rounded-full bg-[var(--accent-soft)]"
                  />
                )}
                <span className="relative z-10">{tab}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          {activeTab === "overview" ? (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="space-y-7"
            >
              {/* Key Spec Chips */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-glass)] p-3.5 shadow-xs backdrop-blur-lg">
                  <Users className="h-4 w-4 text-[var(--accent)]" />
                  <div>
                    <p className="text-[11px] text-[var(--text-secondary)]">Capacity</p>
                    <p className="text-xs font-bold">
                      {room.maxAdults} Adults, {room.maxChildren} Kids
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-glass)] p-3.5 shadow-xs backdrop-blur-lg">
                  <Maximize2 className="h-4 w-4 text-[var(--accent)]" />
                  <div>
                    <p className="text-[11px] text-[var(--text-secondary)]">Suite Size</p>
                    <p className="text-xs font-bold">{room.sizeSqm} m²</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-glass)] p-3.5 shadow-xs backdrop-blur-lg">
                  <Clock className="h-4 w-4 text-[var(--accent)]" />
                  <div>
                    <p className="text-[11px] text-[var(--text-secondary)]">Check-in</p>
                    <p className="text-xs font-bold">{room.checkInTime} Local</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-glass)] p-3.5 shadow-xs backdrop-blur-lg">
                  <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                  <div>
                    <p className="text-[11px] text-[var(--text-secondary)]">Availability</p>
                    <p
                      className={cn(
                        "text-xs font-bold",
                        isSoldOut ? "text-rose-500" : "text-emerald-600 dark:text-emerald-400"
                      )}
                    >
                      {isSoldOut ? "Sold Out (PMS)" : `${available} Rooms Open`}
                    </p>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Located in {room.location}
                </h2>
                <p
                  className={cn(
                    "mt-2 text-sm leading-relaxed text-[var(--text-secondary)]",
                    !descriptionExpanded && "line-clamp-3"
                  )}
                >
                  {room.description}
                </p>
                <button
                  onClick={() => setDescriptionExpanded((v) => !v)}
                  className="mt-1 text-xs font-bold text-[var(--accent)]"
                >
                  {descriptionExpanded ? "Show less" : "Read more"}
                </button>
              </div>

              {/* Location Map Preview */}
              <div>
                <h2 className="mb-3 text-base font-bold text-[var(--text-primary)]">
                  Location
                </h2>
                <div className="relative h-44 overflow-hidden rounded-[26px] border border-[var(--border-subtle)] bg-[#E8EEF5] dark:bg-[#1C2230]">
                  <svg className="h-full w-full opacity-55" viewBox="0 0 600 220" fill="none">
                    <path
                      d="M-20 45 C 120 80, 260 15, 420 65 C 500 90, 560 40, 620 55"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      className="text-slate-400/60"
                    />
                    <path
                      d="M-10 155 C 140 120, 290 190, 440 140 C 530 110, 580 150, 620 135"
                      stroke="currentColor"
                      strokeWidth="3"
                      className="text-emerald-500/40"
                    />
                    <path
                      d="M140 -10 L 180 230 M 370 -10 L 340 230"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeDasharray="6 6"
                      className="text-slate-400/50"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <motion.div
                      animate={{ y: [0, -5, 0] }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                      className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg shadow-rose-500/40"
                    >
                      <MapPin className="h-5 w-5" />
                    </motion.div>
                    <div className="mt-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3.5 py-1 text-xs font-bold shadow-sm backdrop-blur-md">
                      {room.propertyName} • {room.coordinates.lat.toFixed(2)}°,{" "}
                      {room.coordinates.lng.toFixed(2)}°
                    </div>
                  </div>
                </div>
              </div>

              {/* Property Highlights */}
              <div>
                <h2 className="mb-3 text-base font-bold text-[var(--text-primary)]">
                  Property highlights
                </h2>
                <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
                  {room.highlights.map((hl) => (
                    <div
                      key={hl.id}
                      className="flex w-64 shrink-0 items-start gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)]">
                        {renderHighlightIcon(hl.icon)}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[var(--text-primary)]">
                          {hl.title}
                        </p>
                        <p className="mt-1 text-xs leading-snug text-[var(--text-secondary)]">
                          {hl.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Amenities Preview */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    Amenities
                  </h2>
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {room.amenities.length} included
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {room.amenities.slice(0, 4).map((am) => (
                    <div
                      key={am.id}
                      className="flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm font-medium"
                    >
                      <Check className="h-4 w-4 text-[var(--accent)]" />
                      <span>{am.label}</span>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => setAmenitiesModalOpen(true)}
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-[var(--accent)] hover:underline"
                >
                  <span>See all {room.amenities.length} amenities</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="details"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="space-y-4 rounded-[26px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
            >
              <h3 className="text-base font-bold">Room Specifications & House Rules</h3>
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-2xl bg-[var(--bg-canvas)] p-3.5">
                  <p className="text-xs text-[var(--text-secondary)]">Bed Setup</p>
                  <p className="mt-0.5 font-bold">{room.bedConfig}</p>
                </div>
                <div className="rounded-2xl bg-[var(--bg-canvas)] p-3.5">
                  <p className="text-xs text-[var(--text-secondary)]">Check-in / Check-out</p>
                  <p className="mt-0.5 font-bold">
                    {room.checkInTime} / {room.checkOutTime}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--bg-canvas)] p-3.5">
                  <p className="text-xs text-[var(--text-secondary)]">Local Lodging Tax</p>
                  <p className="mt-0.5 font-bold">{Math.round(room.taxRate * 100)}% VAT</p>
                </div>
                <div className="rounded-2xl bg-[var(--bg-canvas)] p-3.5">
                  <p className="text-xs text-[var(--text-secondary)]">Municipal City Fee</p>
                  <p className="mt-0.5 font-bold">
                    {formatMoney(room.cityFeePerNightMinor)} / night
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Interactive Stay Configuration: No. of Days, Adults/Children & AC/Non-AC */}
        <section className="space-y-4 rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] backdrop-blur-xl">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">
              Tailor Your Stay
            </p>
            <h2 className="font-editorial text-xl font-medium text-[var(--text-primary)]">
              Days, Guests & Room Climate
            </h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {/* Check-in Date */}
            <label className="block rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Check-in Date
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
                    setDateError(`Choose a valid check-in date (today to ${maxBookingIso}).`);
                    return;
                  }
                  setDateError("");
                  updateFilters({
                    checkIn: val,
                    checkOut: addDaysIso(val, nights),
                  });
                }}
                className="mt-1 w-full bg-transparent text-base font-bold text-[var(--text-primary)] focus:outline-none sm:text-sm"
              />
              {dateError && (
                <p className="mt-1 text-[11px] font-semibold text-rose-500">{dateError}</p>
              )}
            </label>

            {/* Number of Days / Nights Stepper */}
            <div className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Stay Duration
                </span>
                <p className="mt-0.5 text-sm font-bold tabular-nums">
                  {nights} {nights === 1 ? "Day / Night" : "Days / Nights"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setStayNights(nights - 1)}
                  aria-label="Decrease stay days"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => setStayNights(nights + 1)}
                  aria-label="Increase stay days"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Adults Stepper */}
            <div className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <div>
                <p className="text-sm font-bold">Adults</p>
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
                    updateFilters({
                      adults: Math.min(
                        maxGuests - filters.children,
                        filters.adults + 1
                      ),
                    })
                  }
                  aria-label="Increase adults"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Children Stepper */}
            <div className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <div>
                <p className="text-sm font-bold">Children</p>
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
                    updateFilters({
                      children: Math.min(
                        maxGuests - filters.adults,
                        filters.children + 1
                      ),
                    })
                  }
                  aria-label="Increase children"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* AC / Non-AC Climate Selection */}
          <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">
              Climate Control Option
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {room.climateOptions.includes("AC") && (
                <button
                  onClick={() => setSelectedClimate("AC")}
                  className={cn(
                    "flex items-center justify-between rounded-2xl border p-3.5 text-left transition-all",
                    selectedClimate === "AC"
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]/60 ring-2 ring-[var(--accent)]/20"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--accent)]">
                      <Snowflake className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold">Air-Conditioned (AC)</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Silent smart climate suite
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    Included
                  </span>
                </button>
              )}

              {room.climateOptions.includes("NON_AC") && (
                <button
                  onClick={() => setSelectedClimate("NON_AC")}
                  className={cn(
                    "flex items-center justify-between rounded-2xl border p-3.5 text-left transition-all",
                    selectedClimate === "NON_AC"
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]/60 ring-2 ring-[var(--accent)]/20"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-emerald-600 dark:text-emerald-400">
                      <Wind className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold">Non-AC (Natural Breeze)</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Cross-ventilated eco louvres
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    -{formatMoney(room.nonAcDiscountMinor)}/nt
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Rate Plan Selector & Dynamic Price Breakdown */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Choose Your Rate Plan
            </h2>
            <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
              {formatShortDate(filters.checkIn)} – {formatShortDate(filters.checkOut)} ({breakdown.nights}{" "}
              {breakdown.nights === 1 ? "night" : "nights"})
            </span>
          </div>

          <div className="space-y-3">
            {room.ratePlans.map((plan) => {
              const planBreakdown = calculatePriceBreakdown(
                room,
                plan,
                filters.checkIn,
                filters.checkOut,
                1,
                selectedClimate
              );
              const selected = plan.id === selectedPlan.id;
              return (
                <motion.button
                  key={plan.id}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-[24px] border p-4 text-left transition-all",
                    selected
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]/50 ring-2 ring-[var(--accent)]/20"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)]/40"
                  )}
                >
                  <div className="pr-4">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[var(--text-primary)]">
                        {plan.name}
                      </span>
                      {plan.isRefundable && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          Refundable
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {plan.tagline}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-base font-extrabold tabular-nums text-[var(--text-primary)]">
                      {formatMoney(planBreakdown.nightlyRateMinor)}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">per night</p>
                  </div>
                </motion.button>
              );
            })}
          </div>

          {/* Transparent Total Breakdown */}
          <div className="rounded-[24px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-4 text-sm backdrop-blur-xl">
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>
                {formatMoney(breakdown.nightlyRateMinor)} × {breakdown.nights} nights (
                {selectedClimate === "AC" ? "AC Suite" : "Non-AC Breeze"})
              </span>
              <span className="tabular-nums">{formatMoney(breakdown.roomSubtotalMinor)}</span>
            </div>
            <div className="mt-2 flex justify-between text-[var(--text-secondary)]">
              <span>Lodging Taxes & VAT</span>
              <span className="tabular-nums">{formatMoney(breakdown.taxesMinor)}</span>
            </div>
            <div className="mt-2 flex justify-between text-[var(--text-secondary)]">
              <span>City & Resort Fee</span>
              <span className="tabular-nums">{formatMoney(breakdown.cityFeesMinor)}</span>
            </div>
            <div className="mt-3 flex justify-between border-t border-[var(--border-subtle)] pt-3 text-base font-extrabold text-[var(--text-primary)]">
              <span>Total (incl. taxes)</span>
              <span className="tabular-nums">{formatMoney(breakdown.totalMinor)}</span>
            </div>
          </div>
        </section>
      </div>

      {/* Floating Bottom Reserve Sanctuary Pill */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 px-4">
        {reserveError && (
          <div className="pointer-events-auto mx-auto mb-2 max-w-2xl rounded-2xl border border-rose-500/35 bg-[var(--bg-surface-strong)] px-4 py-2 text-center text-xs font-semibold text-rose-600 shadow-lg backdrop-blur-xl dark:text-rose-300">
            {reserveError}
          </div>
        )}
        <div className="pointer-events-auto mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-full border border-[var(--border-glass)] bg-[var(--bg-surface-strong)] py-2 pl-5 pr-2 shadow-[var(--shadow-dock)] backdrop-blur-2xl sm:gap-4 sm:py-2.5 sm:pl-6 sm:pr-2.5">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-[var(--text-secondary)] sm:text-xs">
              {breakdown.nights} {breakdown.nights === 1 ? "night" : "nights"} •{" "}
              {filters.adults}A{filters.children > 0 ? `, ${filters.children}K` : ""} •{" "}
              {selectedClimate === "AC" ? "AC" : "Non-AC"}
            </p>
            <p className="font-block text-2xl tabular-nums tracking-[0.03em] text-[var(--text-primary)] sm:text-[26px]">
              {formatMoney(breakdown.totalMinor)}
            </p>
          </div>

          <motion.button
            whileTap={{ scale: 0.96 }}
            whileHover={{ scale: isSoldOut || isReserving ? 1 : 1.02 }}
            transition={SPRING_BOUNCY}
            disabled={isSoldOut || isReserving}
            onClick={handleBookNow}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 rounded-full px-5 py-3 text-sm font-bold shadow-lg transition-colors sm:gap-2.5 sm:px-7 sm:py-3.5",
              isSoldOut
                ? "cursor-not-allowed bg-slate-400 text-white"
                : "bg-[var(--accent-obsidian)] text-[var(--accent-foreground)] hover:opacity-90 disabled:opacity-70"
            )}
          >
            <span>
              {isSoldOut ? "Sold Out" : isReserving ? "Locking Suite..." : "Reserve Sanctuary"}
            </span>
            {!isSoldOut && !isReserving && <ChevronRight className="h-4 w-4" />}
          </motion.button>
        </div>
      </div>

      {/* Amenities Modal Sheet */}
      <AnimatePresence>
        {amenitiesModalOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAmenitiesModalOpen(false)}
              className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="All Suite and Property Amenities"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={SPRING_SMOOTH}
              className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[80vh] max-w-2xl overflow-y-auto rounded-t-[32px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-6 shadow-2xl backdrop-blur-2xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-bold">All Suite & Property Amenities</h3>
                <button
                  onClick={() => setAmenitiesModalOpen(false)}
                  aria-label="Close amenities dialog"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-subtle)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {room.amenities.map((am) => (
                  <div
                    key={am.id}
                    className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5"
                  >
                    <span className="text-sm font-semibold">{am.label}</span>
                    <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--accent)]">
                      {am.category}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
