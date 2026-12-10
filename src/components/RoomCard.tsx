"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Heart, Star, MapPin } from "lucide-react";
import type { HotelRoom } from "@/data/hotels";
import { useBooking } from "@/context/BookingContext";
import { getEffectiveNightlyMinor } from "@/lib/pricing";
import { formatMoney, cn } from "@/lib/utils";
import { SPRING_BOUNCY, SPRING_SMOOTH } from "@/components/MotionPrimitives";

interface RoomCardProps {
  room: HotelRoom;
  variant?: "carousel" | "grid";
  index?: number;
}

export function RoomCard({ room, variant = "carousel", index = 0 }: RoomCardProps) {
  const { favorites, toggleFavorite, filters, getEffectiveRoomAllotment } = useBooking();
  const isFav = favorites.includes(room.id);
  const { available, stopSell } = getEffectiveRoomAllotment(room);
  const displayNightlyMinor = getEffectiveNightlyMinor(room, filters.climateFilter);

  return (
    <motion.div
      layout
      layoutId={`room-card-${room.id}`}
      transition={SPRING_SMOOTH}
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -5 }}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-[30px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-card)] backdrop-blur-xl transition-all duration-300 hover:border-[var(--border-luxury)]",
        variant === "carousel"
          ? "w-[82vw] max-w-[310px] shrink-0 snap-start sm:w-[330px]"
          : "w-full"
      )}
    >
      {/* Image Container */}
      <Link href={`/rooms/${room.slug}`} className="relative block overflow-hidden rounded-[24px]">
        <motion.div
          layoutId={`room-image-${room.id}`}
          transition={SPRING_SMOOTH}
          className={cn(
            "relative w-full overflow-hidden bg-[var(--bg-subtle)]",
            variant === "carousel" ? "h-[235px]" : "h-[245px]"
          )}
        >
          <img
            src={room.heroImage}
            alt={room.name}
            loading={index < 2 ? "eager" : "lazy"}
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />

          {/* Availability / Category Badge */}
          <div className="absolute left-3.5 top-3.5">
            {stopSell || available === 0 ? (
              <span className="rounded-full bg-rose-600/90 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-md">
                Sold Out
              </span>
            ) : available <= 2 ? (
              <span className="rounded-full border border-[#C7D5A6]/45 bg-[#1F3B2E]/80 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#C7D5A6] backdrop-blur-md">
                Only {available} Left
              </span>
            ) : (
              <span className="rounded-full border border-white/20 bg-[#1F3B2E]/65 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#DCD2B5] backdrop-blur-md">
                {room.category}
              </span>
            )}
          </div>

          {/* Frosted Glass Bottom Location Pill */}
          <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-2xl border border-white/25 bg-[#1F3B2E]/55 px-3.5 py-2.5 text-white backdrop-blur-lg">
            <div className="min-w-0">
              <p className="truncate text-xs font-bold tracking-tight">
                {room.propertyName}
              </p>
              <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-[#DCD2B5]">
                <MapPin className="h-3 w-3 shrink-0 text-[#C7D5A6]" />
                {room.location}
              </p>
            </div>
            <span className="shrink-0 rounded-xl border border-white/20 bg-white/15 px-2.5 py-1 text-[11px] font-bold tabular-nums">
              {room.sizeSqm} m²
            </span>
          </div>
        </motion.div>
      </Link>

      {/* Heart Button */}
      <motion.button
        whileTap={{ scale: 0.78 }}
        transition={SPRING_BOUNCY}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleFavorite(room.id);
        }}
        aria-label={isFav ? "Remove from saved" : "Save room"}
        className="absolute right-6 top-6 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-white/85 text-[#141210] shadow-sm backdrop-blur-md transition-colors hover:bg-white dark:bg-black/60 dark:text-white"
      >
        <Heart
          className={cn(
            "h-[17px] w-[17px] transition-all",
            isFav
              ? "scale-110 fill-[var(--accent)] text-[var(--accent)]"
              : "text-slate-700 dark:text-white"
          )}
        />
      </motion.button>

      {/* Card Body */}
      <Link href={`/rooms/${room.slug}`} className="mt-4 px-1.5 pb-1.5">
        <div>
          <motion.h3
            layoutId={`room-title-${room.id}`}
            transition={SPRING_SMOOTH}
            className="font-editorial line-clamp-1 text-lg font-semibold tracking-tight text-[var(--text-primary)]"
          >
            {room.name}
          </motion.h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {room.distanceLabel}
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              From
            </span>
            <span className="text-lg font-extrabold tabular-nums tracking-tight text-[var(--text-primary)]">
              {formatMoney(displayNightlyMinor)}
            </span>
            <span className="text-xs text-[var(--text-secondary)]">/ night</span>
          </div>

          <div className="flex items-center gap-1 rounded-full bg-[var(--accent-obsidian)] px-2.5 py-1 text-xs font-bold tabular-nums text-[var(--accent-foreground)] shadow-xs">
            <Star className="h-3 w-3 fill-[#C7D5A6] text-[#C7D5A6] dark:fill-[#1F3B2E] dark:text-[#1F3B2E]" />
            <span>{room.rating.toFixed(1)}</span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
