"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Home, Heart, Compass, Server } from "lucide-react";
import { useBooking } from "@/context/BookingContext";
import { SPRING_SMOOTH } from "@/components/MotionPrimitives";
import { cn } from "@/lib/utils";

export function FloatingDock() {
  const pathname = usePathname();
  const { favorites, reservations } = useBooking();

  if (pathname.startsWith("/rooms/") || pathname.startsWith("/checkout")) {
    return null;
  }

  const activeTripsCount = reservations.filter((r) => r.status !== "CANCELLED").length;

  const navItems = [
    {
      href: "/",
      label: "Home",
      activeLabel: "Discover",
      icon: Home,
      isActive: pathname === "/",
    },
    {
      href: "/saved",
      label: "Saved",
      activeLabel:
        favorites.length === 1
          ? "1 Place"
          : `${favorites.length} Places`,
      icon: Heart,
      badge: favorites.length,
      isActive: pathname.startsWith("/saved"),
    },
    {
      href: "/trips",
      label: "Trips",
      activeLabel:
        activeTripsCount > 0 ? `${activeTripsCount} Trips` : "Trips",
      icon: Compass,
      badge: activeTripsCount,
      isActive: pathname.startsWith("/trips") || pathname.startsWith("/bookings"),
    },
    {
      href: "/pms",
      label: "Hotel PMS",
      activeLabel: "PMS Sync",
      icon: Server,
      isActive: pathname.startsWith("/pms"),
    },
  ];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-3">
      <motion.nav
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ ...SPRING_SMOOTH, delay: 0.15 }}
        aria-label="Primary navigation"
        className="pointer-events-auto flex max-w-[calc(100vw-1.5rem)] items-center gap-1 rounded-full bg-[var(--bg-dock)] p-1.5 text-white/75 shadow-[var(--shadow-dock)] backdrop-blur-2xl sm:gap-1.5 sm:p-2"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              className={cn(
                "relative flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-colors sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm",
                item.isActive
                  ? "text-[#1F3B2E]"
                  : "text-[#DCD2B5]/80 hover:text-white"
              )}
            >
              {item.isActive && (
                <motion.span
                  layoutId="dock-active-pill"
                  transition={SPRING_SMOOTH}
                  className="absolute inset-0 rounded-full bg-[#C7D5A6] shadow-md"
                />
              )}
              <span className="relative z-10 flex items-center gap-2">
                <Icon
                  className={cn(
                    "h-[17px] w-[17px] transition-transform",
                    item.isActive && item.href === "/saved" && "fill-current"
                  )}
                />
                <AnimatePresence mode="popLayout" initial={false}>
                  {item.isActive ? (
                    <motion.span
                      key={item.activeLabel}
                      initial={{ opacity: 0, width: 0, x: -4 }}
                      animate={{ opacity: 1, width: "auto", x: 0 }}
                      exit={{ opacity: 0, width: 0, x: -4 }}
                      transition={SPRING_SMOOTH}
                      className="overflow-hidden whitespace-nowrap text-[13px] font-bold tracking-tight"
                    >
                      {item.activeLabel}
                    </motion.span>
                  ) : null}
                </AnimatePresence>
                {!item.isActive && item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C7D5A6] px-1 text-[10px] font-extrabold text-[#1F3B2E]">
                    {item.badge}
                  </span>
                )}
              </span>
            </Link>
          );
        })}
      </motion.nav>
    </div>
  );
}
