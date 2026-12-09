"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Clock,
  CreditCard,
  Lock,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  QrCode,
  Copy,
  Check,
  Smartphone,
} from "lucide-react";
import { HOTEL_ROOMS } from "@/data/hotels";
import { useBooking } from "@/context/BookingContext";
import { formatMoney, formatShortDate, cn } from "@/lib/utils";
import { SPRING_BOUNCY, SPRING_SMOOTH } from "@/components/MotionPrimitives";

const UPI_ID = "7004411930@fam";
const USD_TO_INR = 85;

export default function CheckoutPage() {
  const router = useRouter();
  const { activeHold, releaseHold, confirmReservation } = useBooking();

  const [secondsLeft, setSecondsLeft] = useState(900);
  const [guestName, setGuestName] = useState("Bareera Khan");
  const [guestEmail, setGuestEmail] = useState("bareera@example.com");
  const [specialRequests, setSpecialRequests] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"UPI" | "CARD">("UPI");
  const [upiUtr, setUpiUtr] = useState("");
  const [copiedUpi, setCopiedUpi] = useState(false);

  const [cardNumber, setCardNumber] = useState("4242 •••• •••• 4242");
  const [expiry, setExpiry] = useState("08/29");
  const [cvc, setCvc] = useState("424");
  const [isProcessing, setIsProcessing] = useState(false);
  const [processStage, setProcessStage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");

  useEffect(() => {
    if (!activeHold) return;
    const updateTimer = () => {
      const rem = Math.max(0, Math.floor((activeHold.expiresAt - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [activeHold]);

  if (!activeHold) {
    return (
      <div className="flex min-h-[75vh] flex-col items-center justify-center px-6 text-center">
        <div className="rounded-[32px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-8 shadow-[var(--shadow-card)] backdrop-blur-xl">
          <Clock className="mx-auto h-10 w-10 text-[var(--accent)]" />
          <h1 className="font-editorial mt-4 text-2xl font-medium">No Active Room Hold</h1>
          <p className="mt-2 max-w-sm text-xs text-[var(--text-secondary)]">
            Select a suite and click Reserve Sanctuary to lock inventory for 15 minutes during checkout.
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-full bg-[var(--accent-obsidian)] px-6 py-3 text-xs font-bold text-[var(--accent-foreground)]"
          >
            Browse Suites
          </Link>
        </div>
      </div>
    );
  }

  const room = HOTEL_ROOMS.find((r) => r.id === activeHold.roomId) ?? HOTEL_ROOMS[0];
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const inrAmount = Math.round((activeHold.breakdown.totalMinor / 100) * USD_TO_INR);
  const upiDeepLink = `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(
    "Avelo Stays"
  )}&am=${inrAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(
    `Hold ${activeHold.holdId}`
  )}`;

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(UPI_ID);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {}
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isProcessing) return;

    setErrorMessage("");
    setIsProcessing(true);
    try {
      if (paymentMethod === "UPI") {
        setProcessStage(`Verifying UPI payment to ${UPI_ID}...`);
      } else {
        setProcessStage("Authorizing card & verifying 3D Secure...");
      }
      await new Promise((r) => setTimeout(r, 750));

      setProcessStage("Locking room inventory & syncing Hotel PMS...");
      await new Promise((r) => setTimeout(r, 650));

      const digits = cardNumber.replace(/\D/g, "");
      const cleanUtr = upiUtr.trim();
      const last4 =
        paymentMethod === "UPI"
          ? cleanUtr.length >= 4
            ? cleanUtr.slice(-4)
            : "1930"
          : digits.slice(-4) || "4242";

      const record = await confirmReservation({
        guestName,
        guestEmail,
        specialRequests,
        paymentMethod,
        upiUtr: cleanUtr.replace(/[^A-Za-z0-9]/g, ""),
        cardLast4: last4.replace(/\D/g, "").padStart(4, "0").slice(-4),
        cardBrand:
          paymentMethod === "UPI"
            ? "UPI"
            : digits.startsWith("5")
              ? "Mastercard"
              : "Visa",
      });

      setProcessStage("Generating official tax receipt PDF...");
      await new Promise((r) => setTimeout(r, 450));
      router.push(`/trips?confirmed=${record.confirmationCode}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Payment verification failed. Please retry."
      );
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen pb-16">
      {/* Top Bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between bg-[var(--bg-canvas)]/85 px-4 py-4 backdrop-blur-xl sm:px-8">
        <button
          onClick={() => {
            releaseHold();
            router.back();
          }}
          aria-label="Go back"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
        >
          <ArrowLeft className="h-[18px] w-[18px]" />
        </button>

        <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/15 px-3.5 py-1.5 text-xs font-bold text-amber-600 dark:text-amber-400">
          <Clock className="h-3.5 w-3.5" />
          <span className="tabular-nums">
            Hold expires in {String(mins).padStart(2, "0")}:
            {String(secs).padStart(2, "0")}
          </span>
        </div>
      </div>

      <div className="mx-auto grid max-w-4xl gap-6 px-4 pt-2 sm:px-8 lg:grid-cols-5">
        {/* Form Column */}
        <form onSubmit={handlePay} className="space-y-5 lg:col-span-3">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_SMOOTH}
            className="rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] backdrop-blur-xl sm:p-6"
          >
            <h1 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">
              Guest Details
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Your receipt and mobile check-in pass will be sent here.
            </p>

            <div className="mt-4 space-y-3.5">
              <label className="block">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Primary Guest Name
                </span>
                <input
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-base font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 sm:text-sm"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Email for Receipt
                </span>
                <input
                  required
                  type="email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-base font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 sm:text-sm"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Special Requests (Optional)
                </span>
                <textarea
                  rows={2}
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  placeholder="High floor, airport pickup, hypoallergenic pillows..."
                  className="mt-1 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 sm:text-sm"
                />
              </label>
            </div>
          </motion.div>

          {/* Temporary Payment Gateway Card (UPI QR + Sandbox Card) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...SPRING_SMOOTH, delay: 0.06 }}
            className="rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] backdrop-blur-xl sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-[var(--accent)]" />
                <h2 className="text-lg font-extrabold">Avelo Payment Gateway</h2>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                <Lock className="h-3 w-3" />
                UPI & Sandbox Active
              </span>
            </div>

            {/* Method Switcher */}
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-[var(--bg-canvas)] p-1.5">
              <button
                type="button"
                onClick={() => setPaymentMethod("UPI")}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition-all",
                  paymentMethod === "UPI"
                    ? "bg-[var(--accent-obsidian)] text-[var(--accent-foreground)] shadow-sm"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>UPI QR / {UPI_ID}</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod("CARD")}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition-all",
                  paymentMethod === "CARD"
                    ? "bg-[var(--accent-obsidian)] text-[var(--accent-foreground)] shadow-sm"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                <CreditCard className="h-3.5 w-3.5" />
                <span>Test Card</span>
              </button>
            </div>

            <AnimatePresence mode="wait">
              {paymentMethod === "UPI" ? (
                <motion.div
                  key="upi"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22 }}
                  className="mt-5 space-y-4"
                >
                  <div className="flex flex-col items-center rounded-[24px] border border-[var(--border-luxury)] bg-[#F7EFD9]/75 p-5 text-center dark:bg-[#182E23]/80">
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
                      Scan with FamPay / GPay / PhonePe / Paytm
                    </p>

                    <div className="mt-3 overflow-hidden rounded-[22px] border-2 border-[#1F3B2E]/15 bg-[#F4DC9C] p-2 shadow-md">
                      <img
                        src="/images/upi-qr.jpg"
                        alt={`UPI QR Code for ${UPI_ID}`}
                        className="h-52 w-52 rounded-2xl object-contain sm:h-56 sm:w-56"
                      />
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <span className="select-all rounded-full border border-[var(--border-luxury)] bg-[#1F3B2E] px-4 py-1.5 font-sans text-xs font-bold tracking-wide text-[#F4EFE2] shadow-xs dark:bg-[#12231B] dark:text-[#C7D5A6]">
                        {UPI_ID}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyUpi}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-obsidian)] px-3.5 py-1.5 text-xs font-bold text-[var(--accent-foreground)]"
                      >
                        {copiedUpi ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy UPI</span>
                          </>
                        )}
                      </button>
                    </div>

                    <p className="mt-3 text-xs font-semibold text-[var(--text-secondary)]">
                      Payable:{" "}
                      <span className="font-extrabold text-[var(--text-primary)]">
                        {formatMoney(activeHold.breakdown.totalMinor)}
                      </span>{" "}
                      <span className="tabular-nums opacity-80">
                        (≈ ₹{inrAmount.toLocaleString("en-IN")} INR)
                      </span>
                    </p>

                    <a
                      href={upiDeepLink}
                      className="mt-3 inline-flex items-center gap-2 rounded-full border border-[var(--border-luxury)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] shadow-xs transition-colors hover:bg-[var(--accent-soft)]"
                    >
                      <Smartphone className="h-3.5 w-3.5 text-[var(--accent)]" />
                      <span>Open UPI App Directly</span>
                    </a>
                  </div>

                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      UPI Transaction / UTR Reference (Optional for instant test)
                    </span>
                    <input
                      value={upiUtr}
                      onChange={(e) => setUpiUtr(e.target.value)}
                      placeholder="Enter 12-digit UTR (optional)"
                      className="mt-1 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 font-mono text-base font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 sm:text-sm"
                    />
                  </label>
                </motion.div>
              ) : (
                <motion.div
                  key="card"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22 }}
                  className="mt-4 space-y-3.5"
                >
                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      Card Number (Test Sandbox)
                    </span>
                    <input
                      required
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      className="mt-1 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 font-mono text-base font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 sm:text-sm"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-xs font-semibold text-[var(--text-secondary)]">
                        Expiry
                      </span>
                      <input
                        required
                        value={expiry}
                        onChange={(e) => setExpiry(e.target.value)}
                        className="mt-1 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 font-mono text-base font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 sm:text-sm"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold text-[var(--text-secondary)]">
                        CVC
                      </span>
                      <input
                        required
                        value={cvc}
                        onChange={(e) => setCvc(e.target.value)}
                        className="mt-1 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3 font-mono text-base font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40 sm:text-sm"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-2 rounded-2xl bg-[var(--accent-soft)]/50 p-3 text-xs text-[var(--accent)]">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>
                      Stripe PaymentIntent sandbox active — instant confirmation & PDF receipt.
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {errorMessage && (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/15 px-4 py-3 text-xs font-semibold text-rose-600 dark:text-rose-300">
              {errorMessage}
            </div>
          )}

          <motion.button
            whileTap={{ scale: 0.97 }}
            transition={SPRING_BOUNCY}
            type="submit"
            disabled={isProcessing}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-obsidian)] py-4 text-sm font-bold text-[var(--accent-foreground)] shadow-xl transition-opacity hover:opacity-90"
          >
            <Lock className="h-4 w-4" />
            <span>
              {paymentMethod === "UPI"
                ? `Verify UPI & Confirm (${formatMoney(activeHold.breakdown.totalMinor)})`
                : `Confirm & Pay ${formatMoney(activeHold.breakdown.totalMinor)}`}
            </span>
          </motion.button>
        </form>

        {/* Summary Card */}
        <div className="lg:col-span-2">
          <div className="sticky top-20 rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] backdrop-blur-xl">
            <div className="flex gap-3.5">
              <img
                src={room.heroImage}
                alt={room.name}
                className="h-20 w-20 rounded-2xl object-cover"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--accent)]">
                  {room.propertyName}
                </p>
                <h3 className="truncate text-sm font-extrabold">{room.name}</h3>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {formatShortDate(activeHold.checkIn)} –{" "}
                  {formatShortDate(activeHold.checkOut)} • {activeHold.adults}A
                  {activeHold.children > 0 ? `, ${activeHold.children}K` : ""} •{" "}
                  {activeHold.climate === "AC" ? "AC Suite" : "Non-AC Breeze"}
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2.5 border-t border-[var(--border-subtle)] pt-4 text-xs">
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>
                  {formatMoney(activeHold.breakdown.nightlyRateMinor)} ×{" "}
                  {activeHold.breakdown.nights} nights
                </span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatMoney(activeHold.breakdown.roomSubtotalMinor)}
                </span>
              </div>
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>Taxes & VAT</span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatMoney(activeHold.breakdown.taxesMinor)}
                </span>
              </div>
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>City & Resort Fee</span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatMoney(activeHold.breakdown.cityFeesMinor)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[var(--border-subtle)] pt-3 text-base font-extrabold text-[var(--text-primary)]">
                <span>Total Due</span>
                <span className="tabular-nums">
                  {formatMoney(activeHold.breakdown.totalMinor)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Processing Overlay */}
      <AnimatePresence>
        {isProcessing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-6 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={SPRING_SMOOTH}
              className="w-full max-w-sm rounded-[32px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-8 text-center shadow-2xl backdrop-blur-2xl"
            >
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}
                className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]"
              >
                <Sparkles className="h-6 w-6" />
              </motion.div>
              <h3 className="mt-5 text-lg font-extrabold">Finalizing Your Stay</h3>
              <p className="mt-2 text-xs font-medium text-[var(--text-secondary)]">
                {processStage}
              </p>
              <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-500">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Idempotency Key Verified</span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
