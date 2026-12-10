"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin,
  Receipt,
  Printer,
  Download,
  X,
  CheckCircle2,
  Sparkles,
  Calendar,
  Ban,
  QrCode,
} from "lucide-react";
import { HOTEL_ROOMS } from "@/data/hotels";
import { useBooking, type ReservationRecord } from "@/context/BookingContext";
import { HeaderBar } from "@/components/HeaderBar";
import { formatMoney, formatShortDate, cn } from "@/lib/utils";
import { SPRING_SMOOTH, StaggerReveal, StaggerItem } from "@/components/MotionPrimitives";

export default function TripsItineraryPage() {
  const { reservations, cancelReservation, currentUser, setAuthModalOpen } = useBooking();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [receiptModalRes, setReceiptModalRes] = useState<ReservationRecord | null>(null);
  const [cancelTargetRes, setCancelTargetRes] = useState<ReservationRecord | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState("");

  useEffect(() => {
    if (!receiptModalRes && !cancelTargetRes) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setReceiptModalRes(null);
        if (!isCancelling) {
          setCancelTargetRes(null);
          setCancelError("");
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [receiptModalRes, cancelTargetRes, isCancelling]);

  useEffect(() => {
    setPdfError("");
    setIsDownloadingPdf(false);
  }, [receiptModalRes]);

  const activeRes = reservations[selectedIdx] ?? reservations[0];
  const matchedRoom = activeRes
    ? HOTEL_ROOMS.find((r) => r.id === activeRes.roomId) ?? HOTEL_ROOMS[0]
    : HOTEL_ROOMS[0];

  return (
    <div className="min-h-screen pb-24">
      <HeaderBar />

      <div className="mx-auto max-w-4xl space-y-6 px-5 pt-2 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-block text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
              Concierge Dossier
            </p>
            <h2 className="font-editorial mt-0.5 text-3xl tracking-[0.02em] text-[var(--text-primary)] sm:text-4xl">
              Your Stays & Itinerary
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
              Timeline, PMS confirmation codes, and itemized tax receipts
            </p>
          </div>
          <span className="rounded-full bg-[var(--accent-soft)] px-3.5 py-1.5 text-xs font-bold text-[var(--accent)]">
            {reservations.length} {reservations.length === 1 ? "Booking" : "Bookings"}
          </span>
        </div>

        {/* Reservation Selector Pills */}
        {reservations.length > 0 && (
          <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
            {reservations.map((res, idx) => (
              <button
                key={res.id}
                onClick={() => setSelectedIdx(idx)}
                className={cn(
                  "flex shrink-0 items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-left transition-all",
                  idx === selectedIdx
                    ? "border-[var(--accent)] bg-[var(--bg-surface)] shadow-sm ring-2 ring-[var(--accent)]/15"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 opacity-75"
                )}
              >
                <img
                  src={res.heroImage}
                  alt={res.roomName}
                  className="h-9 w-9 rounded-xl object-cover"
                />
                <div>
                  <p className="text-xs font-extrabold">{res.confirmationCode}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {res.location}
                  </p>
                </div>
                <span
                  className={cn(
                    "ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
                    res.status === "CANCELLED"
                      ? "bg-rose-500/15 text-rose-500"
                      : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  )}
                >
                  {res.status}
                </span>
              </button>
            ))}
          </div>
        )}

        {reservations.length === 0 ? (
          <div className="rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-8 text-center shadow-[var(--shadow-card)] backdrop-blur-xl sm:p-10">
            <Sparkles className="mx-auto h-9 w-9 text-[var(--accent)]" />
            <h3 className="font-editorial mt-4 text-2xl text-[var(--text-primary)]">
              {currentUser ? "No Stays Booked Yet" : "Private Session — 0 Bookings"}
            </h3>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
              {currentUser
                ? "Reserve any sanctuary suite to verify live inventory locking, payment authorization, and your official PDF tax receipt."
                : "Reservations and tax receipts are isolated per authenticated guest session. Sign in, try the Sandbox Guest, or complete a new booking."}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {!currentUser && (
                <button
                  onClick={() => setAuthModalOpen(true)}
                  className="rounded-full border border-[var(--border-luxury)] bg-[var(--accent-soft)] px-6 py-2.5 text-xs font-bold text-[var(--accent)] transition-opacity hover:opacity-90"
                >
                  Sign In / Try Sandbox Guest
                </button>
              )}
              <Link
                href="/"
                className="rounded-full bg-[var(--accent-obsidian)] px-6 py-2.5 text-xs font-bold text-[var(--accent-foreground)] transition-opacity hover:opacity-90"
              >
                Explore Suites
              </Link>
            </div>
          </div>
        ) : null}

        {activeRes && (
          <StaggerReveal className="space-y-6">
            {/* Concierge Tip Pill (matching Image 1!) */}
            <StaggerItem>
              <div className="flex items-center gap-3 rounded-[24px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-xl">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
                  <Sparkles className="h-4 w-4" />
                </div>
                <p className="text-xs font-medium leading-relaxed text-[var(--text-primary)]">
                  Arrive at{" "}
                  <span className="font-bold">{activeRes.propertyName}</span> by{" "}
                  <span className="font-bold">{matchedRoom.checkInTime}</span> for
                  priority mobile key handoff and sunset terrace access.
                </p>
              </div>
            </StaggerItem>

            {/* Booking Pass Card */}
            <StaggerItem>
              <div className="rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] backdrop-blur-xl">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-bold text-[var(--accent)]">
                        {activeRes.confirmationCode}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        PMS {activeRes.pmsReservationId}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-xl font-extrabold">{activeRes.roomName}</h3>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                      <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" />
                      {formatShortDate(activeRes.checkIn)} –{" "}
                      {formatShortDate(activeRes.checkOut)} ({activeRes.breakdown.nights}{" "}
                      nights) • {activeRes.adults}A
                      {activeRes.children > 0 ? `, ${activeRes.children}K` : ""} •{" "}
                      {activeRes.climate === "AC" ? "AC" : "Non-AC"} •{" "}
                      {activeRes.ratePlanName}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setReceiptModalRes(activeRes)}
                      className="inline-flex items-center gap-2 rounded-full bg-[var(--text-primary)] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[var(--accent)] dark:bg-[var(--accent)]"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      View Tax Receipt
                    </button>

                    {activeRes.status !== "CANCELLED" && (
                      <button
                        onClick={() => {
                          setCancelError("");
                          setCancelTargetRes(activeRes);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 px-4 py-2.5 text-xs font-bold text-rose-500 hover:bg-rose-500/10"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </StaggerItem>

            {/* Vertical Numbered Itinerary Timeline (matching Image 1!) */}
            <StaggerItem>
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-lg font-extrabold tracking-tight">
                    Stay Itinerary
                  </h3>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
                    <MapPin className="h-3.5 w-3.5" />
                    {matchedRoom.itinerary.length} Curated Stops
                  </span>
                </div>

                <div className="relative space-y-4 pl-8 before:absolute before:bottom-6 before:left-3.5 before:top-6 before:w-0.5 before:bg-[var(--border-subtle)]">
                  {matchedRoom.itinerary.map((stop) => (
                    <motion.div
                      key={stop.day}
                      whileHover={{ x: 3 }}
                      transition={SPRING_SMOOTH}
                      className="relative rounded-[26px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-xl"
                    >
                      <span className="absolute -left-8 top-6 flex h-7 w-7 items-center justify-center rounded-full bg-[var(--text-primary)] text-xs font-bold text-white dark:bg-[var(--accent)]">
                        {stop.day}
                      </span>

                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1.5">
                          <span className="inline-block rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                            Day {stop.day}
                          </span>
                          <h4 className="text-base font-extrabold">{stop.title}</h4>
                          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                            {stop.subtitle}
                          </p>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {stop.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-semibold"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex shrink-0 gap-2">
                          {stop.images.map((img, i) => (
                            <img
                              key={i}
                              src={img}
                              alt={stop.title}
                              className="h-24 w-24 rounded-2xl object-cover"
                            />
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            </StaggerItem>
          </StaggerReveal>
        )}
      </div>

      {/* Itemized Tax Receipt Modal (Printable / PDF Export via Browser Print) */}
      <AnimatePresence>
        {receiptModalRes && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setReceiptModalRes(null)}
              className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Official Tax Receipt"
              initial={{ opacity: 0, scale: 0.94, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 20 }}
              transition={SPRING_SMOOTH}
              className="fixed inset-x-4 top-8 z-50 mx-auto max-h-[86vh] max-w-lg overflow-y-auto rounded-[32px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-6 shadow-2xl backdrop-blur-2xl"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                    Official Tax Receipt
                  </p>
                  <h3 className="text-lg font-extrabold">
                    Invoice #{receiptModalRes.confirmationCode}
                  </h3>
                </div>
                <button
                  onClick={() => setReceiptModalRes(null)}
                  aria-label="Close receipt dialog"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-subtle)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 space-y-4 text-xs">
                <div className="flex items-start justify-between rounded-2xl bg-[var(--bg-canvas)] p-4">
                  <div>
                    <p className="font-bold text-[var(--text-primary)]">
                      {receiptModalRes.propertyName}
                    </p>
                    <p className="text-[var(--text-secondary)]">
                      {receiptModalRes.location}
                    </p>
                    <p className="mt-2 text-[var(--text-secondary)]">
                      Guest: <span className="font-semibold text-[var(--text-primary)]">{receiptModalRes.guestName}</span>
                    </p>
                    <p className="text-[var(--text-secondary)]">
                      {receiptModalRes.guestEmail} • {receiptModalRes.adults} Adults
                      {receiptModalRes.children > 0
                        ? `, ${receiptModalRes.children} Kids`
                        : ""}{" "}
                      • {receiptModalRes.climate === "AC" ? "AC" : "Non-AC"}
                    </p>
                  </div>
                  <div className="flex flex-col items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                    <QrCode className="h-10 w-10 text-[var(--text-primary)]" />
                    <span className="mt-1 font-mono text-[9px] font-bold">
                      {receiptModalRes.pmsReservationId}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] p-4">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">
                      {receiptModalRes.roomName} ({receiptModalRes.breakdown.nights} nights)
                    </span>
                    <span className="font-bold">
                      {formatMoney(receiptModalRes.breakdown.roomSubtotalMinor)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">
                      Lodging VAT & Taxes
                    </span>
                    <span className="font-bold">
                      {formatMoney(receiptModalRes.breakdown.taxesMinor)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">
                      Municipal & Resort Fee
                    </span>
                    <span className="font-bold">
                      {formatMoney(receiptModalRes.breakdown.cityFeesMinor)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2.5 text-sm font-extrabold">
                    <span>
                      Total Paid ({receiptModalRes.paymentBrand} ••••{" "}
                      {receiptModalRes.paymentLast4})
                    </span>
                    <span className="text-[var(--accent)]">
                      {formatMoney(receiptModalRes.breakdown.totalMinor)}
                    </span>
                  </div>
                </div>

                {pdfError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-500"
                  >
                    {pdfError}
                  </p>
                )}

                <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
                  <button
                    type="button"
                    disabled={isDownloadingPdf}
                    onClick={async () => {
                      if (isDownloadingPdf) return;
                      setPdfError("");
                      setIsDownloadingPdf(true);
                      try {
                        const url = `/api/reservations/${encodeURIComponent(
                          receiptModalRes.confirmationCode
                        )}/receipt?format=pdf`;
                        const res = await fetch(url, { cache: "no-store" });
                        if (!res.ok) {
                          const errJson = await res.json().catch(() => null);
                          throw new Error(
                            errJson?.error ??
                              `Could not download PDF receipt (HTTP ${res.status}). Try Print Receipt instead.`
                          );
                        }
                        const blob = await res.blob();
                        const objectUrl = URL.createObjectURL(blob);
                        const link = document.createElement("a");
                        link.href = objectUrl;
                        link.download = `Receipt-${receiptModalRes.confirmationCode}.pdf`;
                        document.body.appendChild(link);
                        link.click();
                        link.remove();
                        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
                      } catch (err) {
                        setPdfError(
                          err instanceof Error
                            ? err.message
                            : "Unable to download PDF receipt. Please use Print Receipt."
                        );
                      } finally {
                        setIsDownloadingPdf(false);
                      }
                    }}
                    className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent-obsidian)] py-3 text-xs font-bold text-[var(--accent-foreground)] disabled:opacity-60"
                  >
                    <Download className="h-4 w-4" />
                    {isDownloadingPdf ? "Preparing PDF..." : "Download PDF Receipt"}
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="flex flex-1 items-center justify-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-3 text-xs font-bold text-[var(--text-primary)]"
                  >
                    <Printer className="h-4 w-4" />
                    Print Receipt
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Reservation Cancellation Confirmation Dialog */}
      <AnimatePresence>
        {cancelTargetRes && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!isCancelling) {
                  setCancelTargetRes(null);
                  setCancelError("");
                }
              }}
              className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs"
            />
            <motion.div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="cancel-dialog-title"
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              transition={SPRING_SMOOTH}
              className="fixed inset-x-4 top-24 z-50 mx-auto max-w-md rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-6 shadow-2xl backdrop-blur-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-rose-500">
                    Confirm Cancellation
                  </p>
                  <h3 id="cancel-dialog-title" className="mt-1 text-lg font-extrabold">
                    Cancel Reservation {cancelTargetRes.confirmationCode}?
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={() => {
                    setCancelTargetRes(null);
                    setCancelError("");
                  }}
                  aria-label="Close cancellation dialog"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                Are you sure you want to cancel{" "}
                <span className="font-bold text-[var(--text-primary)]">
                  {cancelTargetRes.roomName}
                </span>{" "}
                ({formatShortDate(cancelTargetRes.checkIn)} –{" "}
                {formatShortDate(cancelTargetRes.checkOut)})? This will release your suite
                inventory immediately.
              </p>

              {cancelError && (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-500"
                >
                  {cancelError}
                </p>
              )}

              <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row">
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={() => {
                    setCancelTargetRes(null);
                    setCancelError("");
                  }}
                  className="flex-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2.5 text-xs font-bold text-[var(--text-primary)] disabled:opacity-50"
                >
                  Keep Stay
                </button>
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={async () => {
                    if (isCancelling) return;
                    setCancelError("");
                    setIsCancelling(true);
                    try {
                      await cancelReservation(cancelTargetRes.confirmationCode);
                      setCancelTargetRes(null);
                    } catch (err) {
                      setCancelError(
                        err instanceof Error
                          ? err.message
                          : "Unable to cancel reservation right now."
                      );
                    } finally {
                      setIsCancelling(false);
                    }
                  }}
                  className="flex-1 rounded-full bg-rose-600 py-2.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {isCancelling ? "Cancelling..." : "Confirm Cancel"}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
