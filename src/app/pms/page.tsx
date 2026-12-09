"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  Server,
  RefreshCw,
  Ban,
  CheckCircle2,
  Plus,
  Minus,
  ArrowLeftRight,
  Lock,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { HOTEL_ROOMS } from "@/data/hotels";
import { useBooking } from "@/context/BookingContext";
import { HeaderBar } from "@/components/HeaderBar";
import { cn, formatMoney } from "@/lib/utils";
import { SPRING_SMOOTH } from "@/components/MotionPrimitives";

export default function HotelPmsConsolePage() {
  const {
    pmsAuthorized,
    pmsReservations,
    pmsOverrides,
    pmsSyncLogs,
    unlockPms,
    lockPms,
    updatePmsOverride,
    getEffectiveRoomAllotment,
  } = useBooking();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [unlocking, setUnlocking] = useState(false);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (unlocking) return;
    setUnlocking(true);
    setAuthError("");
    const res = await unlockPms(username, password);
    if (!res.ok) {
      setAuthError(res.error ?? "Invalid staff credentials");
    } else {
      setUsername("");
      setPassword("");
    }
    setUnlocking(false);
  };

  return (
    <div className="min-h-screen pb-36">
      <HeaderBar />

      <div className="mx-auto max-w-5xl space-y-7 px-4 pt-2 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] backdrop-blur-xl">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Server className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-editorial text-2xl tracking-[0.02em] sm:text-3xl">
                Hotel Front-Desk Server (PMS)
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Protected by HttpOnly staff session • Two-way PostgreSQL inventory & audit sync.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3.5 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <RefreshCw className="h-3.5 w-3.5" />
              2-Way Sync Active
            </span>
            {pmsAuthorized && (
              <button
                onClick={lockPms}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-1.5 text-xs font-bold text-[var(--text-primary)] hover:border-rose-500/40"
              >
                <LogOut className="h-3.5 w-3.5" />
                Lock
              </button>
            )}
          </div>
        </div>

        {!pmsAuthorized ? (
          <motion.form
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_SMOOTH}
            onSubmit={handleUnlock}
            className="mx-auto max-w-md rounded-[30px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-6 text-center shadow-[var(--shadow-card)] backdrop-blur-xl sm:p-8"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="font-editorial mt-4 text-2xl font-medium">
              Front-Desk Staff Authentication
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Sign in with authorized hotel staff credentials to unlock ARI allotment controls, guest reservations, and sync audit logs.
            </p>

            <div className="mt-5 space-y-3">
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Staff username"
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-center text-base font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 sm:text-sm"
              />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Staff password"
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-center text-base font-bold tracking-widest focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 sm:text-sm"
              />
            </div>

            {authError && (
              <p className="mt-2 text-xs font-semibold text-rose-500">{authError}</p>
            )}

            <button
              type="submit"
              disabled={unlocking}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-obsidian)] py-3.5 text-sm font-bold text-[var(--accent-foreground)] shadow-lg transition-opacity hover:opacity-90"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{unlocking ? "Verifying..." : "Unlock PMS Console"}</span>
            </button>
          </motion.form>
        ) : (
          <>
            {/* Live Room Inventory Matrix */}
            <section className="space-y-3">
              <h2 className="text-base font-bold">
                Property ARI (Availability & Stop-Sell)
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {HOTEL_ROOMS.map((room) => {
                  const { available, stopSell } = getEffectiveRoomAllotment(room);
                  const override = pmsOverrides[room.id] ?? {
                    allotmentDelta: 0,
                    stopSell: false,
                  };

                  return (
                    <motion.div
                      key={room.id}
                      layout
                      transition={SPRING_SMOOTH}
                      className="flex flex-col justify-between gap-4 rounded-[26px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-4 shadow-xs backdrop-blur-xl"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={room.heroImage}
                          alt={room.name}
                          className="h-14 w-14 rounded-2xl object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-extrabold">{room.name}</h3>
                          <p className="text-xs text-[var(--text-secondary)]">
                            {room.propertyName} • Base {formatMoney(room.baseNightlyMinor)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              updatePmsOverride(room.id, {
                                allotmentDelta: override.allotmentDelta - 1,
                              })
                            }
                            aria-label={`Decrease ${room.name} allotment`}
                            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-16 text-center text-xs font-extrabold tabular-nums">
                            {available} Open
                          </span>
                          <button
                            onClick={() =>
                              updatePmsOverride(room.id, {
                                allotmentDelta: override.allotmentDelta + 1,
                              })
                            }
                            aria-label={`Increase ${room.name} allotment`}
                            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <button
                          onClick={() =>
                            updatePmsOverride(room.id, { stopSell: !stopSell })
                          }
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-colors",
                            stopSell
                              ? "bg-rose-500 text-white"
                              : "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                          )}
                        >
                          <Ban className="h-3.5 w-3.5" />
                          {stopSell ? "Stop-Sell ON" : "Allow Sales"}
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </section>

            {/* Outbound Reservation Queue */}
            <section className="space-y-3">
              <h2 className="text-base font-bold">
                Inbound Website Reservations ({pmsReservations.length})
              </h2>
              <div className="space-y-2.5">
                {pmsReservations.map((res) => (
                  <div
                    key={res.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-surface)] p-4 text-xs backdrop-blur-lg"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-[var(--accent)]">
                          {res.confirmationCode}
                        </span>
                        <span className="text-[var(--text-secondary)]">→</span>
                        <span className="font-mono font-bold">{res.pmsReservationId}</span>
                      </div>
                      <p className="mt-1 font-semibold">
                        {res.guestName} ({res.guestEmail}) • {res.roomName} ({res.climate})
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-extrabold tabular-nums">
                        {formatMoney(res.breakdown.totalMinor)}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold",
                          res.status === "CANCELLED"
                            ? "bg-rose-500/15 text-rose-500"
                            : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        )}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {res.status === "CANCELLED" ? "CANCELLED" : res.pmsSyncStatus}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Real-time Database PMS Sync Audit Log */}
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="text-base font-bold">
                  Two-Way PMS Sync Log ({pmsSyncLogs.length})
                </h2>
              </div>
              <div className="space-y-2">
                {pmsSyncLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-surface)] px-4 py-3 text-xs backdrop-blur-lg"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[10px] font-bold",
                          log.direction === "OUTBOUND"
                            ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                        )}
                      >
                        {log.direction}
                      </span>
                      <span className="font-mono font-bold">{log.action}</span>
                    </div>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      {new Date(log.createdAt).toLocaleString()} • {log.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
