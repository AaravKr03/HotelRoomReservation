"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Bell, Moon, Sun, CheckCircle2, Sparkles, User } from "lucide-react";
import { useBooking } from "@/context/BookingContext";
import { SPRING_BOUNCY, SPRING_SMOOTH } from "@/components/MotionPrimitives";

export function HeaderBar() {
  const { theme, toggleTheme, reservations, currentUser, setAuthModalOpen } = useBooking();
  const [notifOpen, setNotifOpen] = useState(false);

  const latestConfirmed = reservations.find((r) => r.status === "CONFIRMED");

  return (
    <header className="relative z-30 flex items-center justify-between px-4 pt-4 pb-3 sm:px-10 sm:pt-6 sm:pb-4">
      <div className="flex items-center gap-4">
        <Link href="/" className="group flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--border-luxury)] bg-[#1F3B2E] text-[#C7D5A6] shadow-sm transition-transform duration-300 group-hover:scale-105 dark:bg-[#C7D5A6] dark:text-[#1F3B2E]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <p className="font-block text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
              Avelo Collection
            </p>
            <h1 className="font-editorial text-2xl text-[var(--text-primary)] sm:text-[26px]">
              Private Sanctuaries
            </h1>
          </div>
        </Link>
      </div>

      <div className="flex items-center gap-3">
        {/* Guest Auth / Profile Pill */}
        <motion.button
          whileTap={{ scale: 0.95 }}
          transition={SPRING_BOUNCY}
          onClick={() => setAuthModalOpen(true)}
          aria-label={currentUser ? "Manage guest account" : "Sign in"}
          className="flex items-center gap-2 rounded-full border border-[var(--border-glass)] bg-[var(--bg-glass)] py-1.5 pl-1.5 pr-3.5 shadow-xs backdrop-blur-xl transition-colors hover:border-[var(--border-luxury)]"
        >
          {currentUser ? (
            <>
              {currentUser.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={`${currentUser.name} Avatar`}
                  className="h-7 w-7 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-obsidian)] font-block text-xs text-[var(--accent-foreground)]">
                  {currentUser.name.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="hidden text-xs font-semibold text-[var(--text-primary)] sm:inline">
                Welcome, {currentUser.name.split(" ")[0]}
              </span>
            </>
          ) : (
            <>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                <User className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Sign In
              </span>
            </>
          )}
        </motion.button>

        {/* Light / Dark Mode Switch */}
        <motion.button
          whileTap={{ scale: 0.9 }}
          transition={SPRING_BOUNCY}
          onClick={toggleTheme}
          aria-label="Toggle color theme"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--bg-glass)] text-[var(--text-primary)] shadow-xs backdrop-blur-xl transition-colors hover:border-[var(--border-luxury)]"
        >
          <AnimatePresence mode="wait" initial={false}>
            {theme === "light" ? (
              <motion.span
                key="moon"
                initial={{ rotate: -30, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: 30, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.18 }}
              >
                <Moon className="h-[17px] w-[17px]" />
              </motion.span>
            ) : (
              <motion.span
                key="sun"
                initial={{ rotate: 30, opacity: 0, scale: 0.7 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: -30, opacity: 0, scale: 0.7 }}
                transition={{ duration: 0.18 }}
              >
                <Sun className="h-[17px] w-[17px] text-[var(--accent)]" />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>

        {/* Notification Bell */}
        <div className="relative">
          <motion.button
            whileTap={{ scale: 0.9 }}
            transition={SPRING_BOUNCY}
            onClick={() => setNotifOpen((o) => !o)}
            aria-label="Notifications"
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--bg-glass)] text-[var(--text-primary)] shadow-xs backdrop-blur-xl transition-colors hover:border-[var(--border-luxury)]"
          >
            <Bell className="h-[17px] w-[17px]" />
            {latestConfirmed && (
              <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[var(--accent)]" />
            )}
          </motion.button>

          <AnimatePresence>
            {notifOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={SPRING_SMOOTH}
                className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] origin-top-right rounded-[26px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-dock)] backdrop-blur-2xl sm:w-80"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--text-secondary)]">
                    Concierge Alerts
                  </span>
                  <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--accent)]">
                    PMS Synced
                  </span>
                </div>
                {latestConfirmed ? (
                  <div className="flex items-start gap-3 rounded-2xl bg-[var(--bg-subtle)] p-3.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <div className="text-xs">
                      <p className="font-bold text-[var(--text-primary)]">
                        Booking {latestConfirmed.confirmationCode} Confirmed
                      </p>
                      <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">
                        {latestConfirmed.roomName} synced with hotel front desk (
                        {latestConfirmed.pmsReservationId}).
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)]">
                    No new concierge notifications.
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
