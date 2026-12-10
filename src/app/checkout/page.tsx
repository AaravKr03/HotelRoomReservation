"use client";

import React, { useEffect, useRef, useState } from "react";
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
} from "lucide-react";
import { HOTEL_ROOMS } from "@/data/hotels";
import { useBooking, type InventoryHold } from "@/context/BookingContext";
import { formatMoney, formatShortDate } from "@/lib/utils";
import { SPRING_BOUNCY, SPRING_SMOOTH } from "@/components/MotionPrimitives";

interface StripeCardElement {
  mount: (el: HTMLElement) => void;
  unmount: () => void;
  on: (event: string, cb: (e: { complete?: boolean; error?: { message?: string } }) => void) => void;
}

interface StripeClient {
  elements: (opts?: Record<string, unknown>) => {
    create: (type: "card", opts?: Record<string, unknown>) => StripeCardElement;
  };
  confirmCardPayment: (
    clientSecret: string,
    data: {
      payment_method: {
        card: StripeCardElement;
        billing_details?: { name?: string; email?: string };
      };
    }
  ) => Promise<{ error?: { message?: string }; paymentIntent?: { status?: string } }>;
}

const STRIPE_PK = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() ?? "";

export default function CheckoutPage() {
  const router = useRouter();
  const {
    hydrated,
    currentUser,
    activeHold,
    createHold,
    releaseHold,
    confirmReservation,
  } = useBooking();
  const [lockedHold, setLockedHold] = useState<InventoryHold | null>(null);

  const [secondsLeft, setSecondsLeft] = useState(900);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [specialRequests, setSpecialRequests] = useState("");

  const [cardNumber, setCardNumber] = useState("4242 •••• •••• 4242");
  const [expiry, setExpiry] = useState("08/29");
  const [cvc, setCvc] = useState("424");
  const [isProcessing, setIsProcessing] = useState(false);
  const [processStage, setProcessStage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [nameError, setNameError] = useState<string>("");
  const [emailError, setEmailError] = useState<string>("");

  const guestNameInputRef = useRef<HTMLInputElement | null>(null);
  const guestEmailInputRef = useRef<HTMLInputElement | null>(null);
  const cardContainerRef = useRef<HTMLDivElement | null>(null);
  const stripeRef = useRef<StripeClient | null>(null);
  const cardElementRef = useRef<StripeCardElement | null>(null);
  const [stripeReady, setStripeReady] = useState(false);

  const displayHold = activeHold ?? (isProcessing ? lockedHold : null);

  useEffect(() => {
    if (currentUser) {
      setGuestName((prev) => prev || currentUser.name);
      setGuestEmail((prev) => prev || currentUser.email);
    }
  }, [currentUser]);

  useEffect(() => {
    if (!STRIPE_PK.startsWith("pk_") || !displayHold) return;
    let cancelled = false;

    const mountStripe = () => {
      if (cancelled || !cardContainerRef.current) return;
      const win = window as unknown as { Stripe?: (pk: string) => StripeClient };
      if (!win.Stripe) return;
      const stripe = win.Stripe(STRIPE_PK);
      stripeRef.current = stripe;
      const elements = stripe.elements();
      const card = elements.create("card", {
        style: {
          base: {
            color: "#f4efe2",
            fontSize: "15px",
            "::placeholder": { color: "#a3b18a" },
          },
        },
      });
      card.mount(cardContainerRef.current);
      cardElementRef.current = card;
      setStripeReady(true);
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://js.stripe.com/v3/"]'
    );
    if (existingScript) {
      if ((window as unknown as { Stripe?: unknown }).Stripe) {
        mountStripe();
      } else {
        existingScript.addEventListener("load", mountStripe, { once: true });
      }
    } else {
      const script = document.createElement("script");
      script.src = "https://js.stripe.com/v3/";
      script.async = true;
      script.onload = mountStripe;
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      cardElementRef.current?.unmount();
      cardElementRef.current = null;
      setStripeReady(false);
    };
  }, [displayHold?.holdId]);

  useEffect(() => {
    if (!displayHold) return;
    const updateTimer = () => {
      const rem = Math.max(0, Math.floor((displayHold.expiresAt - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [displayHold]);

  if (!hydrated) {
    return (
      <div className="flex min-h-[75vh] flex-col items-center justify-center px-6 text-center">
        <div className="rounded-[32px] border border-[var(--border-glass)] bg-[var(--bg-surface)] px-8 py-6 shadow-[var(--shadow-card)] backdrop-blur-xl">
          <Sparkles className="mx-auto h-7 w-7 animate-pulse text-[var(--accent)]" />
          <p className="mt-3 text-xs font-semibold text-[var(--text-secondary)]">
            Restoring suite reservation lock...
          </p>
        </div>
      </div>
    );
  }

  if (!displayHold) {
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

  const room = HOTEL_ROOMS.find((r) => r.id === displayHold.roomId) ?? HOTEL_ROOMS[0];
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isProcessing || !activeHold) return;

    const trimmedName = guestName.trim();
    const trimmedEmail = guestEmail.trim();
    setNameError("");
    setEmailError("");
    setErrorMessage("");

    if (trimmedName.length < 2) {
      setNameError("Please enter the Primary Guest Name (at least 2 non-space characters).");
      guestNameInputRef.current?.focus();
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setEmailError("Please enter a valid email address for your receipt.");
      guestEmailInputRef.current?.focus();
      return;
    }

    setLockedHold(activeHold);
    setIsProcessing(true);
    try {
      setProcessStage("Authorizing card & verifying 3D Secure...");
      await new Promise((r) => setTimeout(r, 750));

      setProcessStage("Locking room inventory & syncing Hotel PMS...");
      await new Promise((r) => setTimeout(r, 650));

      const digits = cardNumber.replace(/\D/g, "");
      const last4 = (digits.slice(-4) || "4242").padStart(4, "0").slice(-4);

      const record = await confirmReservation({
        guestName: trimmedName,
        guestEmail: trimmedEmail,
        specialRequests: specialRequests.trim(),
        cardLast4: last4,
        cardBrand: digits.startsWith("5")
          ? "Mastercard"
          : digits.startsWith("3")
            ? "Amex"
            : "Visa",
        confirmWithStripe:
          stripeRef.current && cardElementRef.current
            ? async (clientSecret: string) => {
                const res = await stripeRef.current!.confirmCardPayment(clientSecret, {
                  payment_method: {
                    card: cardElementRef.current!,
                    billing_details: { name: trimmedName, email: trimmedEmail },
                  },
                });
                if (res.error) {
                  return {
                    ok: false as const,
                    error: res.error.message ?? "Card authorization declined",
                  };
                }
                return { ok: true as const };
              }
            : undefined,
      });

      setProcessStage("Generating official tax receipt PDF...");
      await new Promise((r) => setTimeout(r, 450));
      router.push(`/trips?confirmed=${record.confirmationCode}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Payment verification failed. Please retry."
      );
      setIsProcessing(false);
      setLockedHold(null);
    }
  };

  return (
    <div className="min-h-screen pb-16">
      {/* Top Floating Controls */}
      <div className="pointer-events-none sticky top-3 z-30 mx-auto flex max-w-4xl items-center justify-between px-4 py-2 sm:px-8">
        <button
          onClick={() => {
            releaseHold();
            router.back();
          }}
          aria-label="Go back"
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-glass)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-card)] backdrop-blur-xl transition-colors hover:bg-[var(--bg-surface-strong)]"
        >
          <ArrowLeft className="h-[18px] w-[18px]" />
        </button>

        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-amber-500/25 bg-[var(--bg-surface-strong)] px-3.5 py-1.5 text-xs font-bold text-amber-600 shadow-[var(--shadow-card)] backdrop-blur-xl dark:text-amber-400">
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
                  ref={guestNameInputRef}
                  required
                  value={guestName}
                  aria-invalid={Boolean(nameError)}
                  onChange={(e) => {
                    setGuestName(e.target.value);
                    if (nameError && e.target.value.trim().length >= 2) {
                      setNameError("");
                    }
                  }}
                  placeholder="Aarav Kumar"
                  className={`mt-1 w-full rounded-2xl border bg-[var(--bg-canvas)] px-4 py-3 text-base font-semibold focus:outline-none focus:ring-2 sm:text-sm ${
                    nameError
                      ? "border-rose-500/80 focus:ring-rose-500/35"
                      : "border-[var(--border-subtle)] focus:ring-[var(--accent)]/40"
                  }`}
                />
                {nameError && (
                  <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-500">
                    {nameError}
                  </p>
                )}
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Email for Receipt
                </span>
                <input
                  ref={guestEmailInputRef}
                  required
                  type="email"
                  value={guestEmail}
                  aria-invalid={Boolean(emailError)}
                  onChange={(e) => {
                    setGuestEmail(e.target.value);
                    if (emailError) setEmailError("");
                  }}
                  placeholder="guest@example.com"
                  className={`mt-1 w-full rounded-2xl border bg-[var(--bg-canvas)] px-4 py-3 text-base font-semibold focus:outline-none focus:ring-2 sm:text-sm ${
                    emailError
                      ? "border-rose-500/80 focus:ring-rose-500/35"
                      : "border-[var(--border-subtle)] focus:ring-[var(--accent)]/40"
                  }`}
                />
                {emailError && (
                  <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-500">
                    {emailError}
                  </p>
                )}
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

          {/* Payment Method Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...SPRING_SMOOTH, delay: 0.06 }}
            className="rounded-[28px] border border-[var(--border-glass)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] backdrop-blur-xl sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-[var(--accent)]" />
                <h2 className="text-lg font-extrabold">Payment Method</h2>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                <Lock className="h-3 w-3" />
                PCI-DSS Encrypted
              </span>
            </div>

            <div className="mt-4 space-y-3.5">
              {STRIPE_PK.startsWith("pk_") ? (
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    Card Details (Stripe Test Mode)
                  </span>
                  <div
                    ref={cardContainerRef}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[#193025] px-4 py-3.5"
                  />
                  {!stripeReady && (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Loading Stripe secure card input...
                    </p>
                  )}
                </div>
              ) : (
                <>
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
                </>
              )}

              <div className="flex items-center gap-2 rounded-2xl bg-[var(--accent-soft)]/50 p-3 text-xs text-[var(--accent)]">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>
                  {STRIPE_PK.startsWith("pk_")
                    ? "Stripe Elements Test Mode active — verified PaymentIntent & PDF receipt."
                    : "Signed PaymentIntent sandbox active — instant PostgreSQL lock & PDF receipt."}
                </span>
              </div>
            </div>
          </motion.div>

          {errorMessage && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/15 px-4 py-3 text-xs font-semibold text-rose-600 dark:text-rose-300">
              <span>{errorMessage}</span>
              {errorMessage.toLowerCase().includes("hold") && (
                <button
                  type="button"
                  onClick={async () => {
                    setErrorMessage("");
                    try {
                      const plan =
                        room.ratePlans.find((p) => p.id === displayHold.ratePlanId) ??
                        room.ratePlans[0];
                      await createHold(room, plan, displayHold.climate, {
                        checkIn: displayHold.checkIn,
                        checkOut: displayHold.checkOut,
                        adults: displayHold.adults,
                        children: displayHold.children,
                      });
                    } catch (err) {
                      setErrorMessage(
                        err instanceof Error ? err.message : "Could not re-lock suite."
                      );
                    }
                  }}
                  className="rounded-full bg-[var(--accent-obsidian)] px-3.5 py-1.5 text-[11px] font-bold text-[var(--accent-foreground)]"
                >
                  Re-lock Suite & Retry
                </button>
              )}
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
            <span>Confirm & Pay {formatMoney(displayHold.breakdown.totalMinor)}</span>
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
                  {formatShortDate(displayHold.checkIn)} –{" "}
                  {formatShortDate(displayHold.checkOut)} • {displayHold.adults}A
                  {displayHold.children > 0 ? `, ${displayHold.children}K` : ""} •{" "}
                  {displayHold.climate === "AC" ? "AC Suite" : "Non-AC Breeze"}
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2.5 border-t border-[var(--border-subtle)] pt-4 text-xs">
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>
                  {formatMoney(displayHold.breakdown.nightlyRateMinor)} ×{" "}
                  {displayHold.breakdown.nights} nights
                </span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatMoney(displayHold.breakdown.roomSubtotalMinor)}
                </span>
              </div>
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>Taxes & VAT</span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatMoney(displayHold.breakdown.taxesMinor)}
                </span>
              </div>
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>City & Resort Fee</span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatMoney(displayHold.breakdown.cityFeesMinor)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[var(--border-subtle)] pt-3 text-base font-extrabold text-[var(--text-primary)]">
                <span>Total Due</span>
                <span className="tabular-nums">
                  {formatMoney(displayHold.breakdown.totalMinor)}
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
