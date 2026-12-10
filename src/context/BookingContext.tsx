"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { HOTEL_ROOMS, type HotelRoom, type RatePlan } from "@/data/hotels";
import {
  calculatePriceBreakdown,
  type ClimateChoice,
  type PriceBreakdown,
} from "@/lib/pricing";
import { isValidStayDateIso } from "@/lib/utils";

export interface InventoryHold {
  holdId: string;
  roomId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  guests: number;
  climate: ClimateChoice;
  roomsCount: number;
  expiresAt: number;
  breakdown: PriceBreakdown;
}

export interface ReservationRecord {
  id: string;
  confirmationCode: string;
  roomId: string;
  roomName: string;
  propertyName: string;
  location: string;
  heroImage: string;
  ratePlanName: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  guests: number;
  climate: ClimateChoice;
  guestName: string;
  guestEmail: string;
  specialRequests?: string;
  status: "CONFIRMED" | "CHECKED_IN" | "CANCELLED";
  pmsSyncStatus: "SYNCED" | "PENDING" | "FAILED";
  pmsReservationId: string;
  paymentLast4: string;
  paymentBrand: string;
  createdAt: string;
  breakdown: PriceBreakdown;
}

export interface PmsRoomOverride {
  allotmentDelta: number;
  stopSell: boolean;
  openCount?: number;
}

export interface PmsSyncLogItem {
  id: string;
  roomTypeId: string | null;
  direction: string;
  action: string;
  status: string;
  payloadJson: string;
  responseJson: string | null;
  createdAt: string;
}

export interface GuestUserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  isDemo: boolean;
}

export interface SearchFilters {
  query: string;
  category: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  climateFilter: "ALL" | ClimateChoice;
  preferredClimate: ClimateChoice;
  maxNightlyUsd: number;
  onlyRefundable: boolean;
}

interface BookingContextValue {
  theme: "light" | "dark";
  toggleTheme: () => void;
  favorites: string[];
  toggleFavorite: (roomId: string) => void;
  filters: SearchFilters;
  updateFilters: (patch: Partial<SearchFilters>) => void;
  setStayNights: (nights: number) => void;
  hydrated: boolean;
  currentUser: GuestUserProfile | null;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  loginGuest: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signupGuest: (
    name: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  loginDemoGuest: () => Promise<{ ok: boolean; error?: string }>;
  logoutGuest: () => Promise<void>;
  activeHold: InventoryHold | null;
  createHold: (
    room: HotelRoom,
    ratePlan: RatePlan,
    climateOverride?: ClimateChoice,
    stayOverride?: { checkIn: string; checkOut: string; adults: number; children: number }
  ) => Promise<InventoryHold>;
  releaseHold: () => void;
  reservations: ReservationRecord[];
  confirmReservation: (payload: {
    guestName: string;
    guestEmail: string;
    specialRequests: string;
    cardLast4: string;
    cardBrand: string;
    confirmWithStripe?: (clientSecret: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  }) => Promise<ReservationRecord>;
  cancelReservation: (confirmationCode: string) => Promise<void>;
  pmsAuthorized: boolean;
  pmsReservations: ReservationRecord[];
  pmsOverrides: Record<string, PmsRoomOverride>;
  pmsSyncLogs: PmsSyncLogItem[];
  unlockPms: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  lockPms: () => Promise<void>;
  refreshFromServer: () => Promise<void>;
  updatePmsOverride: (roomId: string, patch: Partial<PmsRoomOverride>) => void;
  getEffectiveRoomAllotment: (room: HotelRoom) => {
    available: number;
    stopSell: boolean;
  };
}

const BookingContext = createContext<BookingContextValue | null>(null);

function getFutureDate(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().split("T")[0];
}

export function addDaysIso(baseIso: string, days: number): string {
  const safeBase = isValidStayDateIso(baseIso) ? baseIso : getFutureDate(7);
  const safeDays = Number.isFinite(days) ? Math.max(1, Math.min(30, Math.round(days))) : 1;
  const d = new Date(`${safeBase}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + safeDays);
  const nextIso = d.toISOString().split("T")[0];
  return isValidStayDateIso(nextIso) ? nextIso : getFutureDate(8);
}

const DEFAULT_FILTERS: SearchFilters = {
  query: "",
  category: "All",
  checkIn: getFutureDate(7),
  checkOut: getFutureDate(10),
  adults: 2,
  children: 0,
  climateFilter: "ALL",
  preferredClimate: "AC",
  maxNightlyUsd: 500,
  onlyRefundable: false,
};

export function BookingProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [favorites, setFavorites] = useState<string[]>([
    "room-santorini-cliff",
    "room-kyoto-ryokan",
  ]);
  const [filters, setFilters] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [hydrated, setHydrated] = useState(false);
  const [currentUser, setCurrentUser] = useState<GuestUserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [activeHold, setActiveHold] = useState<InventoryHold | null>(null);
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [pmsAuthorized, setPmsAuthorized] = useState(false);
  const [pmsReservations, setPmsReservations] = useState<ReservationRecord[]>([]);
  const [pmsOverrides, setPmsOverrides] = useState<Record<string, PmsRoomOverride>>({});
  const [pmsSyncLogs, setPmsSyncLogs] = useState<PmsSyncLogItem[]>([]);

  const refreshFromServer = useCallback(async () => {
    try {
      const [authRes, guestRes, pmsRes] = await Promise.all([
        fetch("/api/auth", { cache: "no-store" }),
        fetch("/api/reservations", { cache: "no-store" }),
        fetch("/api/pms", { cache: "no-store" }),
      ]);

      if (authRes.ok) {
        const authData = await authRes.json();
        setCurrentUser(authData.user ?? null);
      }

      if (guestRes.ok) {
        const guestData = await guestRes.json();
        if (Array.isArray(guestData.reservations)) {
          setReservations(guestData.reservations);
        }
      }

      if (pmsRes.ok) {
        const data = await pmsRes.json();
        setPmsAuthorized(Boolean(data.authorized));
        if (Array.isArray(data.reservations)) {
          setPmsReservations(data.reservations);
        }
        if (Array.isArray(data.syncLogs)) {
          setPmsSyncLogs(data.syncLogs);
        }
        if (data.roomSummary && typeof data.roomSummary === "object") {
          const mapped: Record<string, PmsRoomOverride> = {};
          for (const [roomId, info] of Object.entries(
            data.roomSummary as Record<
              string,
              { allotmentDelta: number; stopSell: boolean; openCount: number }
            >
          )) {
            mapped[roomId] = {
              allotmentDelta: info.allotmentDelta,
              stopSell: info.stopSell,
              openCount: info.openCount,
            };
          }
          setPmsOverrides(mapped);
        }
      }
    } catch {
      // Offline fallback preserved
    }
  }, []);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem("avelo_theme");
      if (savedTheme === "dark" || savedTheme === "light") {
        setTheme(savedTheme);
        document.documentElement.classList.toggle("dark", savedTheme === "dark");
      }
      const savedFavs = localStorage.getItem("avelo_favorites");
      if (savedFavs) setFavorites(JSON.parse(savedFavs));
      const savedHold = sessionStorage.getItem("avelo_active_hold");
      if (savedHold) {
        const parsedHold = JSON.parse(savedHold) as InventoryHold;
        if (parsedHold && typeof parsedHold.expiresAt === "number" && parsedHold.expiresAt > Date.now()) {
          setActiveHold(parsedHold);
        } else {
          sessionStorage.removeItem("avelo_active_hold");
        }
      }
    } catch {}
    setHydrated(true);

    refreshFromServer();
  }, [refreshFromServer]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      document.documentElement.classList.toggle("dark", next === "dark");
      try {
        localStorage.setItem("avelo_theme", next);
      } catch {}
      return next;
    });
  }, []);

  const toggleFavorite = useCallback((roomId: string) => {
    setFavorites((prev) => {
      const next = prev.includes(roomId)
        ? prev.filter((id) => id !== roomId)
        : [...prev, roomId];
      try {
        localStorage.setItem("avelo_favorites", JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const updateFilters = useCallback((patch: Partial<SearchFilters>) => {
    setFilters((prev) => {
      const next = { ...prev, ...patch };
      if (patch.checkIn !== undefined && !isValidStayDateIso(patch.checkIn)) {
        next.checkIn = prev.checkIn;
      }
      if (patch.checkOut !== undefined && !isValidStayDateIso(patch.checkOut)) {
        next.checkOut = prev.checkOut;
      }
      if (next.checkOut <= next.checkIn) {
        next.checkOut = addDaysIso(next.checkIn, 1);
      } else {
        const diffDays = Math.round(
          (new Date(`${next.checkOut}T00:00:00Z`).getTime() -
            new Date(`${next.checkIn}T00:00:00Z`).getTime()) /
            (1000 * 60 * 60 * 24)
        );
        if (!Number.isFinite(diffDays) || diffDays < 1 || diffDays > 30) {
          next.checkOut = addDaysIso(next.checkIn, Math.max(1, Math.min(30, diffDays || 3)));
        }
      }
      return next;
    });
  }, []);

  const setStayNights = useCallback((nights: number) => {
    const safeNights = Math.max(1, Math.min(30, nights));
    setFilters((prev) => ({
      ...prev,
      checkOut: addDaysIso(prev.checkIn, safeNights),
    }));
  }, []);

  const createHold = useCallback(
    async (
      room: HotelRoom,
      ratePlan: RatePlan,
      climateOverride?: ClimateChoice,
      stayOverride?: { checkIn: string; checkOut: string; adults: number; children: number }
    ): Promise<InventoryHold> => {
      const chosenClimate = climateOverride ?? filters.preferredClimate;
      const effectiveClimate: ClimateChoice = room.climateOptions.includes(chosenClimate)
        ? chosenClimate
        : room.climateOptions[0];

      const checkIn = stayOverride?.checkIn ?? filters.checkIn;
      const checkOut = stayOverride?.checkOut ?? filters.checkOut;
      const adults = stayOverride?.adults ?? filters.adults;
      const children = stayOverride?.children ?? filters.children;
      const totalGuests = adults + children;
      const breakdown = calculatePriceBreakdown(
        room,
        ratePlan,
        checkIn,
        checkOut,
        1,
        effectiveClimate
      );

      const res = await fetch("/api/holds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: room.id,
          ratePlanId: ratePlan.id,
          checkIn,
          checkOut,
          adults,
          children,
          climate: effectiveClimate,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.holdId) {
        throw new Error(data?.error ?? "Could not reserve room inventory. Please try again.");
      }

      const hold: InventoryHold = {
        holdId: data.holdId,
        roomId: room.id,
        ratePlanId: ratePlan.id,
        checkIn,
        checkOut,
        adults,
        children,
        guests: totalGuests,
        climate: effectiveClimate,
        roomsCount: 1,
        expiresAt:
          typeof data.expiresAt === "number"
            ? data.expiresAt
            : Date.now() + 15 * 60 * 1000,
        breakdown: data.breakdown ?? breakdown,
      };
      setActiveHold(hold);
      try {
        sessionStorage.setItem("avelo_active_hold", JSON.stringify(hold));
      } catch {}
      return hold;
    },
    [filters.checkIn, filters.checkOut, filters.adults, filters.children, filters.preferredClimate]
  );

  const releaseHold = useCallback(() => {
    try {
      sessionStorage.removeItem("avelo_active_hold");
    } catch {}
    setActiveHold((current) => {
      if (current?.holdId) {
        fetch(`/api/holds?holdId=${encodeURIComponent(current.holdId)}`, {
          method: "DELETE",
        }).catch(() => {});
      }
      return null;
    });
  }, []);

  const confirmReservation = useCallback(
    async (payload: {
      guestName: string;
      guestEmail: string;
      specialRequests: string;
      cardLast4: string;
      cardBrand: string;
      confirmWithStripe?: (clientSecret: string) => Promise<{ ok: true } | { ok: false; error: string }>;
    }): Promise<ReservationRecord> => {
      if (!activeHold) {
        throw new Error("No active inventory hold found");
      }
      const room = HOTEL_ROOMS.find((r) => r.id === activeHold.roomId) ?? HOTEL_ROOMS[0];
      const ratePlan =
        room.ratePlans.find((p) => p.id === activeHold.ratePlanId) ?? room.ratePlans[0];

      const resolvedHoldId = activeHold.holdId;

      const intentRes = await fetch("/api/payments/intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          holdId: resolvedHoldId,
          roomId: room.id,
          ratePlanId: ratePlan.id,
          checkIn: activeHold.checkIn,
          checkOut: activeHold.checkOut,
          adults: activeHold.adults,
          children: activeHold.children,
          climate: activeHold.climate,
        }),
      });
      if (!intentRes.ok) {
        const err = await intentRes.json().catch(() => ({}));
        throw new Error(err.error ?? "Failed to initialize payment intent");
      }
      const intentData = await intentRes.json();

      if (intentData.provider === "stripe" && payload.confirmWithStripe) {
        const stripeResult = await payload.confirmWithStripe(intentData.clientSecret);
        if (!stripeResult.ok) {
          throw new Error(stripeResult.error);
        }
      }

      const confirmRes = await fetch("/api/payments/confirm", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": resolvedHoldId,
        },
        body: JSON.stringify({
          holdId: resolvedHoldId,
          paymentIntentId: intentData.paymentIntentId,
          intentToken: intentData.intentToken,
          provider: intentData.provider,
          roomId: room.id,
          ratePlanId: ratePlan.id,
          checkIn: activeHold.checkIn,
          checkOut: activeHold.checkOut,
          adults: activeHold.adults,
          children: activeHold.children,
          climate: activeHold.climate,
          guestName: payload.guestName,
          guestEmail: payload.guestEmail,
          specialRequests: payload.specialRequests,
          cardBrand: payload.cardBrand,
          cardLast4: payload.cardLast4,
        }),
      });
      if (!confirmRes.ok) {
        const err = await confirmRes.json().catch(() => ({}));
        throw new Error(err.error ?? "Reservation confirmation failed");
      }
      const data = await confirmRes.json();
      const confirmedRecord = data.reservation as ReservationRecord;

      setReservations((prev) => [
        confirmedRecord,
        ...prev.filter((r) => r.confirmationCode !== confirmedRecord.confirmationCode),
      ]);
      setActiveHold(null);
      try {
        sessionStorage.removeItem("avelo_active_hold");
      } catch {}
      void refreshFromServer();
      return confirmedRecord;
    },
    [activeHold, refreshFromServer]
  );

  const cancelReservation = useCallback(
    async (confirmationCode: string) => {
      const res = await fetch(
        `/api/reservations/${encodeURIComponent(confirmationCode)}/cancel`,
        { method: "POST" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error ?? "Unable to cancel reservation right now.");
      }
      setReservations((prev) =>
        prev.map((r) =>
          r.confirmationCode === confirmationCode
            ? { ...r, status: "CANCELLED" as const }
            : r
        )
      );
      await refreshFromServer();
    },
    [refreshFromServer]
  );

  const loginGuest = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "login", email, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: data.error ?? "Sign in failed" };
        setCurrentUser(data.user ?? null);
        await refreshFromServer();
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error signing in" };
      }
    },
    [refreshFromServer]
  );

  const signupGuest = useCallback(
    async (
      name: string,
      email: string,
      password: string
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "signup", name, email, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: data.error ?? "Registration failed" };
        setCurrentUser(data.user ?? null);
        await refreshFromServer();
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error registering account" };
      }
    },
    [refreshFromServer]
  );

  const loginDemoGuest = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "demo" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data.error ?? "Sandbox login failed" };
      setCurrentUser(data.user ?? null);
      await refreshFromServer();
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error starting sandbox session" };
    }
  }, [refreshFromServer]);

  const logoutGuest = useCallback(async () => {
    try {
      await fetch("/api/auth", { method: "DELETE" });
    } catch {}
    setCurrentUser(null);
    setReservations([]);
    await refreshFromServer();
  }, [refreshFromServer]);

  const unlockPms = useCallback(
    async (username: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch("/api/pms/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error ?? "Invalid staff credentials" };
        }
        setPmsAuthorized(true);
        await refreshFromServer();
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error unlocking PMS console" };
      }
    },
    [refreshFromServer]
  );

  const lockPms = useCallback(async () => {
    try {
      await fetch("/api/pms/auth", { method: "DELETE" });
    } catch {}
    setPmsAuthorized(false);
    setPmsReservations([]);
    setPmsSyncLogs([]);
  }, []);

  const updatePmsOverride = useCallback(
    (roomId: string, patch: Partial<PmsRoomOverride>) => {
      setPmsOverrides((prev) => {
        const current = prev[roomId] ?? { allotmentDelta: 0, stopSell: false };
        return { ...prev, [roomId]: { ...current, ...patch } };
      });
      fetch("/api/pms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId, ...patch }),
      })
        .then(() => refreshFromServer())
        .catch(() => {});
    },
    [refreshFromServer]
  );

  const getEffectiveRoomAllotment = useCallback(
    (room: HotelRoom) => {
      const override = pmsOverrides[room.id];
      if (override?.openCount !== undefined) {
        return {
          available: override.stopSell ? 0 : override.openCount,
          stopSell: Boolean(override.stopSell),
        };
      }
      const confirmedCount = reservations.filter(
        (r) => r.roomId === room.id && r.status === "CONFIRMED"
      ).length;
      const baseAvailable = Math.max(
        0,
        room.totalAllotment + (override?.allotmentDelta ?? 0) - confirmedCount
      );
      return {
        available: override?.stopSell ? 0 : baseAvailable,
        stopSell: Boolean(override?.stopSell),
      };
    },
    [pmsOverrides, reservations]
  );

  return (
    <BookingContext.Provider
      value={{
        theme,
        toggleTheme,
        favorites,
        toggleFavorite,
        filters,
        updateFilters,
        setStayNights,
        hydrated,
        currentUser,
        authModalOpen,
        setAuthModalOpen,
        loginGuest,
        signupGuest,
        loginDemoGuest,
        logoutGuest,
        activeHold,
        createHold,
        releaseHold,
        reservations,
        confirmReservation,
        cancelReservation,
        pmsAuthorized,
        pmsReservations,
        pmsOverrides,
        pmsSyncLogs,
        unlockPms,
        lockPms,
        refreshFromServer,
        updatePmsOverride,
        getEffectiveRoomAllotment,
      }}
    >
      {children}
    </BookingContext.Provider>
  );
}

export function useBooking() {
  const ctx = useContext(BookingContext);
  if (!ctx) throw new Error("useBooking must be used within BookingProvider");
  return ctx;
}
