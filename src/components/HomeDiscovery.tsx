"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Star,
  Sparkles,
  ShieldCheck,
  Clock,
  Award,
  ArrowUpRight,
} from "lucide-react";
import { DESTINATION_STORIES, HOTEL_ROOMS } from "@/data/hotels";
import { useBooking } from "@/context/BookingContext";
import { HeaderBar } from "@/components/HeaderBar";
import { SearchBar } from "@/components/SearchBar";
import { FilterSheet } from "@/components/FilterSheet";
import { RoomCard } from "@/components/RoomCard";
import {
  StaggerReveal,
  StaggerItem,
  SPRING_SMOOTH,
} from "@/components/MotionPrimitives";
import { cn, formatMoney } from "@/lib/utils";

const CATEGORIES = ["All", "Cliffside", "Suites", "Villas", "Cabins", "Boutique"];

const HERO_SLIDES = [
  {
    id: "santorini",
    eyebrow: "2026 Private Collection • Oia, Santorini",
    title: "Architectural sanctuaries, reserved effortlessly.",
    subtitle: "Private heated caldera plunge suites with real-time front-desk sync.",
    roomSlug: "azure-caldera-cliff-suite",
    price: "$240",
    image:
      "https://images.unsplash.com/photo-1613395877344-13d4a8e0d49e?auto=format&fit=crop&w=1800&q=85",
  },
  {
    id: "kyoto",
    eyebrow: "Editorial Retreat • Higashiyama, Kyoto",
    title: "Timeless cedar serenity & mineral springs.",
    subtitle: "Crafted Hinoki soaking baths steps from Kyoto's historic lantern paths.",
    roomSlug: "kamo-hinoki-onsen-suite",
    price: "$199",
    image:
      "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1800&q=85",
  },
  {
    id: "bali",
    eyebrow: "Rainforest Horizon • Ubud, Bali",
    title: "Suspended above emerald dawn mist.",
    subtitle: "Open-air Balinese teak pavilions with cantilevered jungle infinity pools.",
    roomSlug: "ubud-mist-bamboo-pavilion",
    price: "$165",
    image:
      "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1800&q=85",
  },
];

export function HomeDiscovery() {
  const { filters, updateFilters } = useBooking();
  const [filterOpen, setFilterOpen] = useState(false);
  const [showAllRecommended, setShowAllRecommended] = useState(false);
  const [isHydratedShimmer, setIsHydratedShimmer] = useState(true);
  const [heroIdx, setHeroIdx] = useState(0);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const scrollCarousel = (dir: -1 | 1) => {
    carouselRef.current?.scrollBy({ left: dir * 350, behavior: "smooth" });
  };

  useEffect(() => {
    const timer = setTimeout(() => setIsHydratedShimmer(false), 320);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const rot = setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => clearInterval(rot);
  }, []);

  const totalGuests = filters.adults + filters.children;

  const filteredRooms = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    return HOTEL_ROOMS.filter((room) => {
      if (filters.category !== "All" && room.category !== filters.category) {
        return false;
      }
      if (
        filters.climateFilter !== "ALL" &&
        !room.climateOptions.includes(filters.climateFilter)
      ) {
        return false;
      }
      if (room.baseNightlyMinor / 100 > filters.maxNightlyUsd) return false;
      if (room.maxAdults + room.maxChildren < totalGuests) return false;
      if (q) {
        const hay = `${room.name} ${room.propertyName} ${room.location} ${room.country} ${room.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filters, totalGuests]);

  const activeHero = HERO_SLIDES[heroIdx];
  const featuredSpotlight = HOTEL_ROOMS[2];

  return (
    <div className="min-h-screen">
      <HeaderBar />

      {/* Cinematic Luxury Hero with Synchronized Right-to-Left Fade Slide */}
      <section className="relative px-3.5 pt-1 sm:px-10">
        <div className="relative h-[400px] overflow-hidden rounded-[28px] border border-[var(--border-subtle)] bg-[#1F3B2E] shadow-[var(--shadow-card)] sm:h-[490px] sm:rounded-[36px]">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={activeHero.id}
              initial={{ opacity: 0, x: 72 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -72 }}
              transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0"
            >
              <img
                src={activeHero.image}
                alt={activeHero.title}
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#112119]/90 via-[#1F3B2E]/35 to-black/15" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#112119]/75 via-[#1F3B2E]/25 to-transparent" />

              {/* Synchronized Text Layer */}
              <div className="relative z-10 flex h-full flex-col justify-between p-4 pb-16 sm:p-10 sm:pb-24">
                <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#C7D5A6]/35 bg-[#1F3B2E]/65 px-3 py-1 text-[10px] font-semibold tracking-wide text-[#DCD2B5] backdrop-blur-md sm:px-3.5 sm:py-1.5 sm:text-[11px]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#C7D5A6]" />
                  <span className="truncate">{activeHero.eyebrow}</span>
                </div>

                <div className="max-w-2xl">
                  <h2 className="font-editorial text-[28px] font-medium leading-[1.08] tracking-tight text-[#F4EFE2] sm:text-5xl">
                    {activeHero.title}
                  </h2>
                  <p className="mt-3 max-w-lg text-xs leading-relaxed text-[#DCD2B5] sm:text-sm">
                    {activeHero.subtitle}
                  </p>
                  <div className="mt-4 flex items-center gap-3">
                    <Link
                      href={`/rooms/${activeHero.roomSlug}`}
                      className="inline-flex items-center gap-2 rounded-full border border-[#C7D5A6]/60 bg-[#1F3B2E]/60 px-4 py-2 text-xs font-semibold text-[#F4EFE2] backdrop-blur-md transition-all hover:bg-[#C7D5A6] hover:text-[#1F3B2E]"
                    >
                      <span>Preview Suite • From {activeHero.price}/night</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Hero Slide Dots + Arrows */}
          <div className="absolute right-5 top-5 z-20 flex items-center gap-2.5 sm:right-9 sm:top-9">
            <span className="hidden font-block text-sm tracking-[0.14em] text-[#F4EFE2]/90 sm:inline">
              {`0${heroIdx + 1} / 0${HERO_SLIDES.length}`}
            </span>
            <div className="hidden items-center gap-1 sm:flex">
              {HERO_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setHeroIdx(idx)}
                  aria-label={`Show ${s.id} hero`}
                  className="flex min-h-[24px] min-w-[24px] items-center justify-center rounded-full px-1"
                >
                  <span
                    className={cn(
                      "block h-1.5 rounded-full transition-all duration-300",
                      idx === heroIdx
                        ? "w-8 bg-[#C7D5A6]"
                        : "w-2 bg-white/45 hover:bg-white/80"
                    )}
                  />
                </button>
              ))}
            </div>
            <button
              onClick={() => setHeroIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
              aria-label="Next featured sanctuary"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#C7D5A6]/35 bg-[#1F3B2E]/65 text-[#F4EFE2] backdrop-blur-md transition-colors hover:bg-[#C7D5A6] hover:text-[#1F3B2E]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Floating Concierge Search Bar overlapping Hero bottom */}
        <div className="relative z-20 mx-auto -mt-8 max-w-4xl px-1.5 sm:-mt-10 sm:px-6">
          <SearchBar onOpenFilter={() => setFilterOpen(true)} />
        </div>
      </section>

      {isHydratedShimmer ? (
        <div className="space-y-8 px-5 pt-10 sm:px-10">
          <div className="flex gap-4 overflow-hidden">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="skeleton-shimmer h-24 w-24 shrink-0 rounded-3xl" />
            ))}
          </div>
          <div className="flex gap-5 overflow-hidden">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton-shimmer h-80 w-[310px] shrink-0 rounded-[30px]" />
            ))}
          </div>
        </div>
      ) : (
        <StaggerReveal className="space-y-10 pt-8">
          {/* Curated Destinations */}
          <StaggerItem>
            <section className="px-5 sm:px-10">
              <div className="mb-4 flex items-end justify-between">
                <div>
                  <p className="font-block text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
                    Destinations
                  </p>
                  <h2 className="font-editorial mt-0.5 text-3xl tracking-[0.02em] text-[var(--text-primary)]">
                    Curated Enclaves
                  </h2>
                </div>
                {filters.query && (
                  <button
                    onClick={() => updateFilters({ query: "", category: "All" })}
                    className="text-xs font-semibold text-[var(--accent)] hover:underline"
                  >
                    Clear filter
                  </button>
                )}
              </div>

              <div className="no-scrollbar flex gap-4 overflow-x-auto pb-1">
                {DESTINATION_STORIES.map((dest) => {
                  const isSelected =
                    filters.query.toLowerCase() === dest.name.toLowerCase();
                  return (
                    <motion.button
                      key={dest.id}
                      whileTap={{ scale: 0.95 }}
                      onClick={() =>
                        updateFilters({
                          query: isSelected ? "" : dest.name,
                        })
                      }
                      className="group flex shrink-0 items-center gap-3 rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-glass)] p-2 pr-4 shadow-xs backdrop-blur-lg transition-all hover:border-[var(--border-luxury)]"
                    >
                      <div
                        className={cn(
                          "relative h-14 w-14 overflow-hidden rounded-xl border-2 transition-all",
                          isSelected
                            ? "border-[var(--accent)]"
                            : "border-transparent"
                        )}
                      >
                        <img
                          src={dest.image}
                          alt={dest.name}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                        />
                      </div>
                      <div className="text-left">
                        <p
                          className={cn(
                            "text-sm font-bold",
                            isSelected
                              ? "text-[var(--accent)]"
                              : "text-[var(--text-primary)]"
                          )}
                        >
                          {dest.name}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {dest.propertyCount} sanctuaries
                        </p>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </section>
          </StaggerItem>

          {/* Category Filter Pills + Recommended Stays */}
          <StaggerItem>
            <section>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3 px-5 sm:px-10">
                <div>
                  <p className="font-block text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
                    Signature Portfolio
                  </p>
                  <div className="mt-0.5 flex items-center gap-2.5">
                    <h2 className="font-editorial text-3xl tracking-[0.02em] text-[var(--text-primary)] sm:text-[34px]">
                      {showAllRecommended ? "All Available Suites" : "Recommended Stays"}
                    </h2>
                    <span className="rounded-full border border-[var(--border-luxury)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[var(--accent)]">
                      {filteredRooms.length}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!showAllRecommended && filteredRooms.length > 0 && (
                    <div className="hidden items-center gap-1.5 sm:flex">
                      <button
                        onClick={() => scrollCarousel(-1)}
                        aria-label="Scroll stays left"
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--bg-glass)] text-[var(--text-primary)] shadow-xs backdrop-blur-lg transition-colors hover:border-[var(--border-luxury)]"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => scrollCarousel(1)}
                        aria-label="Scroll stays right"
                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--bg-glass)] text-[var(--text-primary)] shadow-xs backdrop-blur-lg transition-colors hover:border-[var(--border-luxury)]"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  <button
                    onClick={() => setShowAllRecommended((s) => !s)}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-glass)] bg-[var(--bg-glass)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] shadow-xs backdrop-blur-lg transition-colors hover:border-[var(--border-luxury)] hover:text-[var(--accent)]"
                  >
                    <span>{showAllRecommended ? "Carousel view" : "Show all"}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Architectural Category Pills */}
              <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto px-5 sm:px-10">
                {CATEGORIES.map((cat) => {
                  const active = filters.category === cat;
                  return (
                    <button
                      key={cat}
                      onClick={() => updateFilters({ category: cat })}
                      className={cn(
                        "relative shrink-0 rounded-full px-4 py-2 text-xs font-bold tracking-wide transition-colors",
                        active
                          ? "text-[var(--accent-foreground)]"
                          : "border border-[var(--border-glass)] bg-[var(--bg-glass)] text-[var(--text-secondary)] backdrop-blur-md hover:border-[var(--border-luxury)] hover:text-[var(--text-primary)]"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="category-active-pill"
                          transition={SPRING_SMOOTH}
                          className="absolute inset-0 rounded-full bg-[var(--accent-obsidian)]"
                        />
                      )}
                      <span className="relative z-10">{cat}</span>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                {filteredRooms.length === 0 ? (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="mx-5 rounded-[30px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center sm:mx-10"
                  >
                    <p className="font-editorial text-lg font-medium text-[var(--text-primary)]">
                      No suites match your current selection
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Try clearing your search query or adjusting guest/climate filters.
                    </p>
                    <button
                      onClick={() =>
                        updateFilters({
                          query: "",
                          category: "All",
                          climateFilter: "ALL",
                          maxNightlyUsd: 500,
                          adults: 2,
                          children: 0,
                        })
                      }
                      className="mt-5 rounded-full bg-[var(--accent-obsidian)] px-6 py-2.5 text-xs font-bold text-[var(--accent-foreground)]"
                    >
                      Reset Selection
                    </button>
                  </motion.div>
                ) : showAllRecommended ? (
                  <motion.div
                    key="grid"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="grid grid-cols-1 gap-6 px-5 sm:grid-cols-2 sm:px-10 lg:grid-cols-3"
                  >
                    {filteredRooms.map((room, idx) => (
                      <RoomCard key={room.id} room={room} variant="grid" index={idx} />
                    ))}
                  </motion.div>
                ) : (
                  <motion.div
                    ref={carouselRef}
                    key="carousel"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="no-scrollbar flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 pb-4 sm:px-10"
                  >
                    {filteredRooms.map((room, idx) => (
                      <RoomCard
                        key={room.id}
                        room={room}
                        variant="carousel"
                        index={idx}
                      />
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </StaggerItem>

          {/* The Avelo Standard */}
          <StaggerItem>
            <section className="px-5 sm:px-10">
              <div className="grid gap-4 rounded-[30px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] backdrop-blur-xl sm:grid-cols-3 sm:p-7">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold">Instant Booking Confirmation</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      Your reservation is held instantly with zero risk of overbooking.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold">Flexible Sanctuary Terms</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      Compare AC & Non-AC configurations with refundable and breakfast plans.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold">Official Tax Invoices</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      Immediate itemized PDF receipts and express check-in QR itinerary passes.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </StaggerItem>

          {/* Featured Horizon Spotlight Card */}
          <StaggerItem>
            <section className="px-5 pb-4 sm:px-10">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <p className="font-block text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
                    Editor&apos;s Spotlight
                  </p>
                  <h2 className="font-editorial mt-0.5 text-3xl tracking-[0.02em] text-[var(--text-primary)]">
                    Explore New Horizons
                  </h2>
                </div>
                <Sparkles className="h-5 w-5 text-[var(--accent)]" />
              </div>

              <Link href={`/rooms/${featuredSpotlight.slug}`} className="block">
                <motion.div
                  whileHover={{ scale: 1.008 }}
                  whileTap={{ scale: 0.99 }}
                  transition={SPRING_SMOOTH}
                  className="relative h-[300px] overflow-hidden rounded-[34px] border border-[var(--border-subtle)] shadow-[var(--shadow-card)] sm:h-[360px]"
                >
                  <img
                    src={featuredSpotlight.heroImage}
                    alt={featuredSpotlight.name}
                    className="h-full w-full object-cover transition-transform duration-700 hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

                  <div className="absolute inset-x-6 bottom-6 flex flex-col gap-4 sm:inset-x-8 sm:bottom-8 sm:flex-row sm:items-end sm:justify-between">
                    <div className="text-white">
                      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C7D5A6]">
                        {featuredSpotlight.location} • From{" "}
                        {formatMoney(featuredSpotlight.baseNightlyMinor)}/night
                      </p>
                      <h3 className="font-editorial mt-1 text-3xl tracking-[0.02em] sm:text-[42px]">
                        {featuredSpotlight.name}
                      </h3>
                      <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#C7D5A6]/35 bg-[#1F3B2E]/65 px-3.5 py-1 text-xs font-semibold backdrop-blur-md">
                        <Star className="h-3.5 w-3.5 fill-[#C7D5A6] text-[#C7D5A6]" />
                        <span className="tabular-nums">
                          {featuredSpotlight.rating.toFixed(1)}
                        </span>
                        <span className="text-[#DCD2B5]">
                          ({featuredSpotlight.reviewCount} Verified Guests)
                        </span>
                      </div>
                    </div>

                    <div className="inline-flex items-center justify-between gap-4 self-start rounded-full border border-[#C7D5A6]/35 bg-[#1F3B2E]/55 py-1.5 pl-5 pr-1.5 text-sm font-bold text-[#F4EFE2] backdrop-blur-md transition-colors hover:bg-[#1F3B2E]/80 sm:self-end">
                      <span>Explore Villa</span>
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#C7D5A6] text-[#1F3B2E]">
                        <ChevronRight className="h-4 w-4" />
                      </span>
                    </div>
                  </div>
                </motion.div>
              </Link>
            </section>
          </StaggerItem>
        </StaggerReveal>
      )}

      <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} />
    </div>
  );
}
