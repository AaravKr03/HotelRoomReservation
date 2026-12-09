"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Lock,
  Mail,
  User as UserIcon,
  Sparkles,
  LogOut,
  ShieldCheck,
  Server,
} from "lucide-react";
import { useBooking } from "@/context/BookingContext";
import { SPRING_BOUNCY, SPRING_SMOOTH } from "@/components/MotionPrimitives";
import { cn } from "@/lib/utils";

export function GuestAuthModal() {
  const {
    currentUser,
    authModalOpen,
    setAuthModalOpen,
    loginGuest,
    signupGuest,
    loginDemoGuest,
    logoutGuest,
    reservations,
  } = useBooking();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  if (!authModalOpen) return null;

  const resetForm = () => {
    setErrorMsg("");
    setPassword("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg("");
    setSubmitting(true);

    const result =
      mode === "login"
        ? await loginGuest(email, password)
        : await signupGuest(name, email, password);

    setSubmitting(false);
    if (!result.ok) {
      setErrorMsg(result.error ?? "Authentication failed");
      return;
    }

    resetForm();
    setAuthModalOpen(false);
  };

  const handleDemoLogin = async () => {
    if (submitting) return;
    setErrorMsg("");
    setSubmitting(true);
    const result = await loginDemoGuest();
    setSubmitting(false);
    if (!result.ok) {
      setErrorMsg(result.error ?? "Unable to sign into sandbox guest");
      return;
    }
    resetForm();
    setAuthModalOpen(false);
  };

  const activeCount = reservations.filter((r) => r.status !== "CANCELLED").length;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => setAuthModalOpen(false)}
        className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Guest Account"
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 12 }}
          transition={SPRING_SMOOTH}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-[32px] border border-[var(--border-glass)] bg-[var(--bg-surface-strong)] p-6 shadow-2xl backdrop-blur-2xl sm:p-7"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-block text-xs uppercase tracking-[0.16em] text-[var(--accent)]">
                Avelo Membership
              </p>
              <h2 className="font-editorial mt-0.5 text-3xl text-[var(--text-primary)]">
                {currentUser ? "Your Sanctuary Profile" : "Private Guest Access"}
              </h2>
            </div>
            <button
              onClick={() => setAuthModalOpen(false)}
              aria-label="Close account modal"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-primary)] transition-opacity hover:opacity-80"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {currentUser ? (
            <div className="mt-5 space-y-5">
              <div className="flex items-center gap-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.name}
                    className="h-12 w-12 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-obsidian)] font-block text-lg text-[var(--accent-foreground)]">
                    {currentUser.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold text-[var(--text-primary)]">
                    {currentUser.name}
                  </p>
                  <p className="truncate text-xs text-[var(--text-secondary)]">
                    {currentUser.email}
                  </p>
                </div>
                {currentUser.isDemo && (
                  <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--accent)]">
                    Sandbox
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-subtle)] px-4 py-3 text-xs">
                <span className="flex items-center gap-2 font-semibold text-[var(--text-secondary)]">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                  HttpOnly Session Active
                </span>
                <span className="font-bold text-[var(--text-primary)]">
                  {activeCount} {activeCount === 1 ? "Active Stay" : "Active Stays"}
                </span>
              </div>

              <motion.button
                whileTap={{ scale: 0.97 }}
                transition={SPRING_BOUNCY}
                onClick={async () => {
                  await logoutGuest();
                  setAuthModalOpen(false);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-rose-500/35 bg-rose-500/10 py-3 text-xs font-bold text-rose-600 transition-colors hover:bg-rose-500/20 dark:text-rose-300"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out & Clear Session</span>
              </motion.button>
            </div>
          ) : (
            <div className="mt-5">
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-1.5 rounded-full bg-[var(--bg-subtle)] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setErrorMsg("");
                  }}
                  className={cn(
                    "rounded-full py-2 text-xs font-bold transition-all",
                    mode === "login"
                      ? "bg-[var(--accent-obsidian)] text-[var(--accent-foreground)] shadow-sm"
                      : "text-[var(--text-secondary)]"
                  )}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setErrorMsg("");
                  }}
                  className={cn(
                    "rounded-full py-2 text-xs font-bold transition-all",
                    mode === "signup"
                      ? "bg-[var(--accent-obsidian)] text-[var(--accent-foreground)] shadow-sm"
                      : "text-[var(--text-secondary)]"
                  )}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                {mode === "signup" && (
                  <label className="block">
                    <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      Full Name
                    </span>
                    <div className="relative mt-1">
                      <UserIcon className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--text-muted)]" />
                      <input
                        required
                        minLength={2}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Maya Lin"
                        className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2.5 pl-10 pr-4 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                      />
                    </div>
                  </label>
                )}

                <label className="block">
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Email Address
                  </span>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--text-muted)]" />
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2.5 pl-10 pr-4 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Password {mode === "signup" && "(min. 8 characters)"}
                  </span>
                  <div className="relative mt-1">
                    <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--text-muted)]" />
                    <input
                      required
                      type="password"
                      minLength={mode === "signup" ? 8 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2.5 pl-10 pr-4 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/40"
                    />
                  </div>
                </label>

                {errorMsg && (
                  <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300">
                    {errorMsg}
                  </p>
                )}

                <motion.button
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_BOUNCY}
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-full bg-[var(--accent-obsidian)] py-3 text-xs font-bold text-[var(--accent-foreground)] shadow-lg transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {submitting
                    ? "Authenticating..."
                    : mode === "login"
                      ? "Sign In"
                      : "Create Account"}
                </motion.button>
              </form>

              <div className="my-4 flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                <span className="h-px flex-1 bg-[var(--border-subtle)]" />
                <span>or explore portfolio</span>
                <span className="h-px flex-1 bg-[var(--border-subtle)]" />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleDemoLogin}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-[var(--border-luxury)] bg-[var(--accent-soft)] py-2.5 text-xs font-bold text-[var(--accent)] transition-opacity hover:opacity-90"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Continue as Sandbox Guest (Aarav)</span>
              </button>
            </div>
          )}

          <div className="mt-5 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3.5 text-[11px] text-[var(--text-muted)]">
            <span>Scrypt + HMAC-SHA256 HttpOnly</span>
            <Link
              href="/pms"
              onClick={() => setAuthModalOpen(false)}
              className="inline-flex items-center gap-1 font-semibold text-[var(--text-secondary)] hover:text-[var(--accent)]"
            >
              <Server className="h-3 w-3" />
              <span>Staff Portal</span>
            </Link>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
