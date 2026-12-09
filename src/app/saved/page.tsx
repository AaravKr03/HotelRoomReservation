"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Heart, Compass } from "lucide-react";
import { HOTEL_ROOMS } from "@/data/hotels";
import { useBooking } from "@/context/BookingContext";
import { HeaderBar } from "@/components/HeaderBar";
import { RoomCard } from "@/components/RoomCard";
import { StaggerReveal, StaggerItem } from "@/components/MotionPrimitives";

export default function SavedPlacesPage() {
  const { favorites } = useBooking();
  const savedRooms = HOTEL_ROOMS.filter((r) => favorites.includes(r.id));

  return (
    <div className="min-h-screen">
      <HeaderBar />

      <div className="px-5 pt-2 sm:px-8">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="font-block text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
              Personal Curation
            </p>
            <h2 className="font-editorial mt-0.5 text-3xl tracking-[0.02em] text-[var(--text-primary)] sm:text-4xl">
              Saved Places
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
              {savedRooms.length} curated{" "}
              {savedRooms.length === 1 ? "sanctuary" : "sanctuaries"} bookmarked
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-bold text-[var(--accent)]">
            <Heart className="h-3.5 w-3.5 fill-current" />
            {savedRooms.length}
          </span>
        </div>

        {savedRooms.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-[28px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center shadow-[var(--shadow-card)]"
          >
            <Compass className="mx-auto h-10 w-10 text-[var(--accent)]" />
            <h3 className="mt-3 text-base font-bold">No saved rooms yet</h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Tap the heart icon on any hotel suite to save it here.
            </p>
            <Link
              href="/"
              className="mt-5 inline-block rounded-full bg-[var(--accent)] px-6 py-2.5 text-xs font-bold text-white"
            >
              Explore Stays
            </Link>
          </motion.div>
        ) : (
          <StaggerReveal className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {savedRooms.map((room, idx) => (
              <StaggerItem key={room.id}>
                <RoomCard room={room} variant="grid" index={idx} />
              </StaggerItem>
            ))}
          </StaggerReveal>
        )}
      </div>
    </div>
  );
}
