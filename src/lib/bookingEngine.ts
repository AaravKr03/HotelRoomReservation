import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ensureDatabaseSeeded } from "@/lib/seedDb";
import { getSessionSecret } from "@/lib/guestSession";
import { HOTEL_ROOMS } from "@/data/hotels";
import { calculatePriceBreakdown, type ClimateChoice } from "@/lib/pricing";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const EPHEMERAL_DEV_WEBHOOK_SECRET = crypto.randomBytes(32).toString("hex");

function getWebhookSigningSecret(): string {
  const configured = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("STRIPE_WEBHOOK_SECRET must be configured in production");
  }
  return EPHEMERAL_DEV_WEBHOOK_SECRET;
}

function getPaymentTokenSecret(): string {
  const dedicated = process.env.PAYMENT_TOKEN_SECRET?.trim();
  if (dedicated && dedicated.length >= 16) {
    return dedicated;
  }
  return getSessionSecret();
}

export function validateStayDates(
  checkIn: string,
  checkOut: string
): { ok: true; dates: string[] } | { ok: false; error: string } {
  if (!ISO_DATE_RE.test(checkIn) || !ISO_DATE_RE.test(checkOut)) {
    return { ok: false, error: "Dates must be valid YYYY-MM-DD calendar dates" };
  }
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    start.toISOString().split("T")[0] !== checkIn ||
    end.toISOString().split("T")[0] !== checkOut
  ) {
    return { ok: false, error: "Invalid calendar date" };
  }

  const today = new Date().toISOString().split("T")[0];
  if (checkIn < today) {
    return { ok: false, error: "Check-in date cannot be in the past" };
  }
  if (end <= start) {
    return { ok: false, error: "Check-out date must be after check-in date" };
  }

  const dates: string[] = [];
  const cursor = new Date(start);
  while (cursor < end) {
    dates.push(cursor.toISOString().split("T")[0]);
    if (dates.length > 30) {
      return { ok: false, error: "Maximum stay duration is 30 nights" };
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return { ok: true, dates };
}

export function getDateRange(checkIn: string, checkOut: string): string[] {
  const validated = validateStayDates(checkIn, checkOut);
  if (validated.ok) return validated.dates;
  // Internal fallback for existing historical records
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return [checkIn];
  }
  const dates: string[] = [];
  const cursor = new Date(start);
  while (cursor < end && dates.length < 30) {
    dates.push(cursor.toISOString().split("T")[0]);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

async function ensureInventoryRowsTx(
  tx: Prisma.TransactionClient,
  roomTypeId: string,
  dates: string[],
  defaultAllotment: number
): Promise<void> {
  for (const stayDate of dates) {
    await tx.dailyInventory.upsert({
      where: { roomTypeId_stayDate: { roomTypeId, stayDate } },
      update: {},
      create: {
        roomTypeId,
        stayDate,
        totalAllotment: defaultAllotment,
        bookedCount: 0,
        heldCount: 0,
        stopSell: false,
      },
    });
  }
}

export async function sweepExpiredHoldsTx(
  tx: Prisma.TransactionClient
): Promise<number> {
  const expired = await tx.inventoryHold.findMany({
    where: {
      status: "ACTIVE",
      expiresAt: { lte: new Date() },
    },
  });

  for (const hold of expired) {
    const dates = getDateRange(hold.checkIn, hold.checkOut);
    for (const stayDate of dates) {
      const inv = await tx.dailyInventory.findUnique({
        where: { roomTypeId_stayDate: { roomTypeId: hold.roomTypeId, stayDate } },
      });
      if (inv && inv.heldCount > 0) {
        await tx.dailyInventory.update({
          where: { id: inv.id },
          data: { heldCount: Math.max(0, inv.heldCount - hold.quantity) },
        });
      }
    }
    await tx.inventoryHold.update({
      where: { id: hold.id },
      data: { status: "EXPIRED" },
    });
  }

  return expired.length;
}

export async function getRoomAvailability(
  roomTypeId: string,
  checkIn: string,
  checkOut: string
): Promise<{ available: number; stopSell: boolean }> {
  await ensureDatabaseSeeded();
  const room = HOTEL_ROOMS.find((r) => r.id === roomTypeId);
  if (!room) return { available: 0, stopSell: true };

  const dateValidation = validateStayDates(checkIn, checkOut);
  if (!dateValidation.ok) {
    return { available: 0, stopSell: true };
  }
  const dates = dateValidation.dates;

  return prisma.$transaction(async (tx) => {
    await sweepExpiredHoldsTx(tx);
    await ensureInventoryRowsTx(tx, roomTypeId, dates, room.totalAllotment);

    const rows = await tx.dailyInventory.findMany({
      where: { roomTypeId, stayDate: { in: dates } },
    });

    let minAvail = room.totalAllotment;
    let stopSell = false;
    for (const row of rows) {
      if (row.stopSell) stopSell = true;
      const open = Math.max(0, row.totalAllotment - row.bookedCount - row.heldCount);
      if (open < minAvail) minAvail = open;
    }

    return {
      available: stopSell ? 0 : minAvail,
      stopSell,
    };
  });
}

export async function createAtomicHold(input: {
  roomId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  climate: ClimateChoice;
  guestUserId?: string;
  ownerToken?: string;
}) {
  await ensureDatabaseSeeded();
  const room = HOTEL_ROOMS.find((r) => r.id === input.roomId);
  if (!room) {
    return { ok: false as const, error: "Room type not found" };
  }
  if (input.adults + input.children > room.maxAdults + room.maxChildren) {
    return { ok: false as const, error: "Guest count exceeds suite capacity" };
  }
  if (!room.climateOptions.includes(input.climate)) {
    return {
      ok: false as const,
      error: `Selected climate option (${input.climate}) is not offered for this suite`,
    };
  }

  const dateValidation = validateStayDates(input.checkIn, input.checkOut);
  if (!dateValidation.ok) {
    return { ok: false as const, error: dateValidation.error };
  }
  const dates = dateValidation.dates;

  const ratePlan =
    room.ratePlans.find((p) => p.id === input.ratePlanId) ?? room.ratePlans[0];
  const breakdown = calculatePriceBreakdown(
    room,
    ratePlan,
    input.checkIn,
    input.checkOut,
    1,
    input.climate
  );

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        await sweepExpiredHoldsTx(tx);
        await ensureInventoryRowsTx(tx, room.id, dates, room.totalAllotment);

        const rows = await tx.dailyInventory.findMany({
          where: { roomTypeId: room.id, stayDate: { in: dates } },
          orderBy: { stayDate: "asc" },
        });

        for (const row of rows) {
          const open = row.totalAllotment - row.bookedCount - row.heldCount;
          if (row.stopSell || open < 1) {
            return {
              ok: false as const,
              error: `No rooms available on ${row.stayDate}`,
            };
          }
          const updated = await tx.dailyInventory.updateMany({
            where: {
              id: row.id,
              stopSell: false,
              bookedCount: row.bookedCount,
              heldCount: row.heldCount,
            },
            data: { heldCount: { increment: 1 } },
          });
          if (updated.count !== 1) {
            throw new Error(`CONCURRENT_RETRY_${row.stayDate}`);
          }
        }

        const holdId = `hold_${crypto.randomBytes(8).toString("hex")}`;
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

        const hold = await tx.inventoryHold.create({
          data: {
            holdId,
            guestUserId: input.guestUserId ?? null,
            ownerToken: input.ownerToken ?? "",
            roomTypeId: room.id,
            ratePlanId: ratePlan.id,
            checkIn: input.checkIn,
            checkOut: input.checkOut,
            adults: input.adults,
            children: input.children,
            climate: breakdown.climate,
            quantity: 1,
            totalMinor: breakdown.totalMinor,
            expiresAt,
            status: "ACTIVE",
          },
        });

        return {
          ok: true as const,
          hold: {
            holdId: hold.holdId,
            roomId: hold.roomTypeId,
            ratePlanId: hold.ratePlanId,
            checkIn: hold.checkIn,
            checkOut: hold.checkOut,
            adults: hold.adults,
            children: hold.children,
            guests: hold.adults + hold.children,
            climate: hold.climate as ClimateChoice,
            expiresAt: hold.expiresAt.getTime(),
            status: hold.status,
            breakdown,
          },
        };
      });
    } catch (err) {
      const isRetry =
        err instanceof Error && err.message.startsWith("CONCURRENT_RETRY_");
      if (!isRetry || attempt === 2) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 30 + attempt * 40));
    }
  }

  return { ok: false as const, error: "Could not lock inventory. Please try again." };
}

export async function getActiveHold(holdId: string) {
  await ensureDatabaseSeeded();
  return prisma.$transaction(async (tx) => {
    await sweepExpiredHoldsTx(tx);
    return tx.inventoryHold.findUnique({ where: { holdId } });
  });
}

export async function releaseHoldById(
  holdId: string,
  caller?: { guestUserId?: string; ownerToken?: string; isPms?: boolean }
): Promise<"released" | "forbidden" | "not_found"> {
  await ensureDatabaseSeeded();
  return prisma.$transaction(async (tx) => {
    const hold = await tx.inventoryHold.findUnique({ where: { holdId } });
    if (!hold) return "not_found";

    if (caller && !caller.isPms) {
      const userMatch = Boolean(
        caller.guestUserId && hold.guestUserId && caller.guestUserId === hold.guestUserId
      );
      const tokenMatch = Boolean(
        caller.ownerToken && hold.ownerToken && caller.ownerToken === hold.ownerToken
      );
      if (!userMatch && !tokenMatch) {
        return "forbidden";
      }
    }

    if (hold.status !== "ACTIVE") return "not_found";

    const dates = getDateRange(hold.checkIn, hold.checkOut);
    for (const stayDate of dates) {
      const inv = await tx.dailyInventory.findUnique({
        where: { roomTypeId_stayDate: { roomTypeId: hold.roomTypeId, stayDate } },
      });
      if (inv && inv.heldCount > 0) {
        await tx.dailyInventory.update({
          where: { id: inv.id },
          data: { heldCount: Math.max(0, inv.heldCount - hold.quantity) },
        });
      }
    }

    await tx.inventoryHold.update({
      where: { id: hold.id },
      data: { status: "RELEASED" },
    });
    return "released";
  });
}

export function signWebhookPayload(payloadString: string): string {
  return crypto
    .createHmac("sha256", getWebhookSigningSecret())
    .update(payloadString)
    .digest("hex");
}

export function verifyWebhookSignature(
  payloadString: string,
  signatureHeader: string | null
): boolean {
  if (!signatureHeader) return false;
  const expected = signWebhookPayload(payloadString);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function signIntentToken(data: {
  holdId: string;
  paymentIntentId: string;
  amountMinor: number;
  provider: "stripe" | "stripe_sandbox";
}): string {
  const payload = `intent:v1:${data.holdId}:${data.paymentIntentId}:${data.amountMinor}:${data.provider}`;
  return crypto
    .createHmac("sha256", getPaymentTokenSecret())
    .update(payload)
    .digest("hex");
}

export function verifyIntentToken(
  data: {
    holdId: string;
    paymentIntentId: string;
    amountMinor: number;
    provider: "stripe" | "stripe_sandbox";
  },
  token: string
): boolean {
  const expected = signIntentToken(data);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(token, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export type BookingConfirmationErrorCode =
  | "HOLD_NOT_FOUND"
  | "HOLD_FORBIDDEN"
  | "HOLD_EXPIRED"
  | "HOLD_ALREADY_USED"
  | "HOLD_PARAM_MISMATCH"
  | "INVALID_BOOKING";

export class BookingConfirmationError extends Error {
  readonly code: BookingConfirmationErrorCode;
  readonly statusCode: number;

  constructor(code: BookingConfirmationErrorCode, message: string, statusCode = 409) {
    super(message);
    this.name = "BookingConfirmationError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface HoldCallerContext {
  guestUserId?: string;
  ownerToken?: string;
  trustedWebhook?: boolean;
}

export function assertHoldOwnership(
  record: { guestUserId?: string | null; ownerToken?: string | null },
  caller?: HoldCallerContext
): void {
  if (caller?.trustedWebhook) return;
  const hasOwner = Boolean(record.guestUserId || record.ownerToken);
  if (!hasOwner) return;

  const userMatch = Boolean(
    caller?.guestUserId && record.guestUserId && caller.guestUserId === record.guestUserId
  );
  const tokenMatch = Boolean(
    caller?.ownerToken && record.ownerToken && caller.ownerToken === record.ownerToken
  );

  if (!userMatch && !tokenMatch) {
    throw new BookingConfirmationError(
      "HOLD_FORBIDDEN",
      "Not authorized to access or confirm this inventory hold",
      403
    );
  }
}

export async function findExistingReservationForWebhook(input: {
  webhookEventId?: string;
  paymentIntentId?: string;
  idempotencyKey?: string;
}) {
  await ensureDatabaseSeeded();

  if (input.webhookEventId) {
    const byEvent = await prisma.payment.findUnique({
      where: { webhookEventId: input.webhookEventId },
      include: {
        reservation: {
          include: {
            roomType: { include: { property: true } },
            ratePlan: true,
            payments: true,
          },
        },
      },
    });
    if (byEvent) return formatReservationRecord(byEvent.reservation);
  }

  if (input.paymentIntentId) {
    const byIntent = await prisma.payment.findUnique({
      where: { paymentIntentId: input.paymentIntentId },
      include: {
        reservation: {
          include: {
            roomType: { include: { property: true } },
            ratePlan: true,
            payments: true,
          },
        },
      },
    });
    if (byIntent) return formatReservationRecord(byIntent.reservation);
  }

  if (input.idempotencyKey) {
    const byIdem = await prisma.reservation.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: {
        roomType: { include: { property: true } },
        ratePlan: true,
        payments: true,
      },
    });
    if (byIdem) return formatReservationRecord(byIdem);
  }

  return null;
}

export async function confirmBookingTransaction(input: {
  idempotencyKey: string;
  holdId?: string;
  requireHold?: boolean;
  caller?: HoldCallerContext;
  guestUserId?: string;
  ownerToken?: string;
  roomId?: string;
  ratePlanId?: string;
  checkIn?: string;
  checkOut?: string;
  adults?: number;
  children?: number;
  climate?: ClimateChoice;
  guestName: string;
  guestEmail: string;
  specialRequests?: string;
  paymentIntentId?: string;
  webhookEventId?: string;
  provider?: string;
  cardBrand?: string;
  cardLast4?: string;
}) {
  await ensureDatabaseSeeded();

  const caller: HoldCallerContext = input.caller ?? {
    guestUserId: input.guestUserId,
    ownerToken: input.ownerToken,
  };
  const requireHold = input.requireHold ?? true;

  const created = await prisma.$transaction(async (tx) => {
    // 1. In-transaction idempotency & duplicate payment replay checks
    const existing = await tx.reservation.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { roomType: { include: { property: true } }, ratePlan: true, payments: true },
    });
    if (existing) {
      assertHoldOwnership(existing, caller);
      return existing;
    }

    if (input.webhookEventId) {
      const existingByEvent = await tx.payment.findUnique({
        where: { webhookEventId: input.webhookEventId },
        include: {
          reservation: {
            include: {
              roomType: { include: { property: true } },
              ratePlan: true,
              payments: true,
            },
          },
        },
      });
      if (existingByEvent) {
        assertHoldOwnership(existingByEvent.reservation, caller);
        return existingByEvent.reservation;
      }
    }

    if (input.paymentIntentId) {
      const existingByIntent = await tx.payment.findUnique({
        where: { paymentIntentId: input.paymentIntentId },
        include: {
          reservation: {
            include: {
              roomType: { include: { property: true } },
              ratePlan: true,
              payments: true,
            },
          },
        },
      });
      if (existingByIntent) {
        assertHoldOwnership(existingByIntent.reservation, caller);
        return existingByIntent.reservation;
      }
    }

    await sweepExpiredHoldsTx(tx);
    const now = new Date();

    let canonicalRoomId = input.roomId ?? "";
    let canonicalRatePlanId = input.ratePlanId ?? "";
    let canonicalCheckIn = input.checkIn ?? "";
    let canonicalCheckOut = input.checkOut ?? "";
    let canonicalAdults = input.adults ?? 2;
    let canonicalChildren = input.children ?? 0;
    let canonicalClimate: ClimateChoice = input.climate ?? "AC";
    let canonicalGuestUserId: string | null = caller.guestUserId ?? input.guestUserId ?? null;
    let canonicalOwnerToken: string = caller.ownerToken ?? input.ownerToken ?? "";
    let convertedHold = false;

    // 2-5. Retrieve hold inside tx, verify ownership + active/unexpired + consistency, transition ACTIVE -> CONVERTED
    if (input.holdId || requireHold) {
      if (!input.holdId) {
        throw new BookingConfirmationError(
          "HOLD_NOT_FOUND",
          "An active inventory hold is required to confirm booking",
          409
        );
      }

      const hold = await tx.inventoryHold.findUnique({
        where: { holdId: input.holdId },
      });
      if (!hold) {
        throw new BookingConfirmationError(
          "HOLD_NOT_FOUND",
          "Room hold has expired or is invalid",
          409
        );
      }

      assertHoldOwnership(hold, caller);

      if (hold.status !== "ACTIVE" || hold.expiresAt <= now) {
        throw new BookingConfirmationError(
          "HOLD_EXPIRED",
          "Inventory hold expired or is no longer active",
          409
        );
      }

      if (
        (input.roomId !== undefined && input.roomId !== hold.roomTypeId) ||
        (input.ratePlanId !== undefined && input.ratePlanId !== hold.ratePlanId) ||
        (input.checkIn !== undefined && input.checkIn !== hold.checkIn) ||
        (input.checkOut !== undefined && input.checkOut !== hold.checkOut) ||
        (input.adults !== undefined && input.adults !== hold.adults) ||
        (input.children !== undefined && input.children !== hold.children) ||
        (input.climate !== undefined && input.climate !== hold.climate)
      ) {
        throw new BookingConfirmationError(
          "HOLD_PARAM_MISMATCH",
          "Booking details do not match locked inventory hold",
          409
        );
      }

      // Derive booking details strictly from stored hold
      canonicalRoomId = hold.roomTypeId;
      canonicalRatePlanId = hold.ratePlanId;
      canonicalCheckIn = hold.checkIn;
      canonicalCheckOut = hold.checkOut;
      canonicalAdults = hold.adults;
      canonicalChildren = hold.children;
      canonicalClimate = hold.climate as ClimateChoice;
      canonicalGuestUserId = hold.guestUserId ?? caller.guestUserId ?? null;
      canonicalOwnerToken = hold.ownerToken || caller.ownerToken || "";

      const transitioned = await tx.inventoryHold.updateMany({
        where: {
          id: hold.id,
          status: "ACTIVE",
          expiresAt: { gt: now },
        },
        data: { status: "CONVERTED" },
      });
      if (transitioned.count !== 1) {
        throw new BookingConfirmationError(
          "HOLD_ALREADY_USED",
          "Inventory hold was already converted or expired",
          409
        );
      }
      convertedHold = true;
    }

    const room = HOTEL_ROOMS.find((r) => r.id === canonicalRoomId);
    if (!room) {
      throw new BookingConfirmationError("INVALID_BOOKING", "Room type not found", 404);
    }
    if (canonicalAdults + canonicalChildren > room.maxAdults + room.maxChildren) {
      throw new BookingConfirmationError(
        "INVALID_BOOKING",
        "Guest count exceeds suite capacity",
        400
      );
    }
    const dateValidation = validateStayDates(canonicalCheckIn, canonicalCheckOut);
    if (!dateValidation.ok) {
      throw new BookingConfirmationError("INVALID_BOOKING", dateValidation.error, 400);
    }
    const dates = dateValidation.dates;

    const ratePlan =
      room.ratePlans.find((p) => p.id === canonicalRatePlanId) ?? room.ratePlans[0];
    const breakdown = calculatePriceBreakdown(
      room,
      ratePlan,
      canonicalCheckIn,
      canonicalCheckOut,
      1,
      canonicalClimate
    );

    await ensureInventoryRowsTx(tx, room.id, dates, room.totalAllotment);

    const rows = await tx.dailyInventory.findMany({
      where: { roomTypeId: room.id, stayDate: { in: dates } },
      orderBy: { stayDate: "asc" },
    });

    for (const row of rows) {
      if (convertedHold) {
        const updated = await tx.dailyInventory.updateMany({
          where: {
            id: row.id,
            bookedCount: row.bookedCount,
            heldCount: row.heldCount,
          },
          data: {
            heldCount: Math.max(0, row.heldCount - 1),
            bookedCount: { increment: 1 },
          },
        });
        if (updated.count !== 1) {
          throw new BookingConfirmationError(
            "HOLD_ALREADY_USED",
            `Concurrent inventory update on ${row.stayDate}`,
            409
          );
        }
      } else {
        const open = row.totalAllotment - row.bookedCount - row.heldCount;
        if (row.stopSell || open < 1) {
          throw new BookingConfirmationError(
            "HOLD_EXPIRED",
            `No inventory available on ${row.stayDate}`,
            409
          );
        }
        const updated = await tx.dailyInventory.updateMany({
          where: {
            id: row.id,
            stopSell: false,
            bookedCount: row.bookedCount,
            heldCount: row.heldCount,
          },
          data: { bookedCount: { increment: 1 } },
        });
        if (updated.count !== 1) {
          throw new BookingConfirmationError(
            "HOLD_ALREADY_USED",
            `Concurrent inventory update on ${row.stayDate}`,
            409
          );
        }
      }
    }

    const confirmationCode = `HTL-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const pmsReservationId = `PMS-${crypto.randomInt(100000, 999999)}`;
    const paymentIntentId =
      input.paymentIntentId ?? `pi_${crypto.randomBytes(8).toString("hex")}`;

    const reservation = await tx.reservation.create({
      data: {
        confirmationCode,
        idempotencyKey: input.idempotencyKey,
        guestUserId: canonicalGuestUserId,
        ownerToken: canonicalOwnerToken,
        roomTypeId: room.id,
        ratePlanId: ratePlan.id,
        checkIn: canonicalCheckIn,
        checkOut: canonicalCheckOut,
        nights: breakdown.nights,
        adults: canonicalAdults,
        children: canonicalChildren,
        climate: breakdown.climate,
        guestName: input.guestName,
        guestEmail: input.guestEmail,
        specialRequests: input.specialRequests ?? "",
        status: "CONFIRMED",
        roomSubtotalMinor: breakdown.roomSubtotalMinor,
        taxesMinor: breakdown.taxesMinor,
        cityFeesMinor: breakdown.cityFeesMinor,
        totalMinor: breakdown.totalMinor,
        pmsReservationId,
        pmsSyncStatus: "SYNCED",
        payments: {
          create: {
            provider: input.provider ?? "stripe_sandbox",
            paymentIntentId,
            status: "CAPTURED",
            amountMinor: breakdown.totalMinor,
            currency: "USD",
            cardBrand: input.cardBrand ?? "Visa",
            cardLast4: input.cardLast4 ?? "4242",
            ...(input.webhookEventId ? { webhookEventId: input.webhookEventId } : {}),
          },
        },
        pmsSyncLogs: {
          create: {
            roomTypeId: room.id,
            direction: "OUTBOUND",
            action: "CREATE_BOOKING",
            status: "SYNCED",
            payloadJson: JSON.stringify({
              confirmationCode,
              roomTypeId: room.id,
              checkIn: canonicalCheckIn,
              checkOut: canonicalCheckOut,
              climate: breakdown.climate,
              guests: { adults: canonicalAdults, children: canonicalChildren },
            }),
            responseJson: JSON.stringify({ pmsReservationId, accepted: true }),
          },
        },
      },
      include: {
        roomType: { include: { property: true } },
        ratePlan: true,
        payments: true,
      },
    });

    const perNightTax = Math.round(breakdown.taxesMinor / Math.max(1, dates.length));
    for (const stayDate of dates) {
      await tx.nightlyBreakdown.create({
        data: {
          reservationId: reservation.id,
          stayDate,
          baseRateMinor: breakdown.nightlyRateMinor,
          climateAdjustmentMinor: breakdown.climateAdjustmentPerNightMinor,
          taxMinor: perNightTax,
          cityFeeMinor: room.cityFeePerNightMinor,
        },
      });
    }

    return reservation;
  });

  return formatReservationRecord(created);
}

export async function cancelReservationByCode(confirmationCode: string) {
  await ensureDatabaseSeeded();
  return prisma.$transaction(async (tx) => {
    const res = await tx.reservation.findUnique({
      where: { confirmationCode },
      include: { roomType: { include: { property: true } }, ratePlan: true, payments: true },
    });
    if (!res) return null;
    if (res.status === "CANCELLED") return formatReservationRecord(res);

    const dates = getDateRange(res.checkIn, res.checkOut);
    for (const stayDate of dates) {
      const inv = await tx.dailyInventory.findUnique({
        where: { roomTypeId_stayDate: { roomTypeId: res.roomTypeId, stayDate } },
      });
      if (inv && inv.bookedCount > 0) {
        await tx.dailyInventory.update({
          where: { id: inv.id },
          data: { bookedCount: Math.max(0, inv.bookedCount - 1) },
        });
      }
    }

    const updated = await tx.reservation.update({
      where: { id: res.id },
      data: { status: "CANCELLED" },
      include: { roomType: { include: { property: true } }, ratePlan: true, payments: true },
    });

    await tx.payment.updateMany({
      where: { reservationId: res.id },
      data: { status: "REFUNDED" },
    });

    await tx.pmsSyncLog.create({
      data: {
        reservationId: res.id,
        roomTypeId: res.roomTypeId,
        direction: "OUTBOUND",
        action: "CANCEL_BOOKING",
        status: "SYNCED",
        payloadJson: JSON.stringify({
          confirmationCode: res.confirmationCode,
          pmsReservationId: res.pmsReservationId,
        }),
        responseJson: JSON.stringify({ releasedNights: dates.length }),
      },
    });

    return formatReservationRecord(updated);
  });
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, 1);
  return `${prefix}***@${domain}`;
}

export async function listReservationsForGuest(options: {
  userId?: string;
  ownerToken?: string;
  codes: string[];
}) {
  await ensureDatabaseSeeded();
  const filters: Prisma.ReservationWhereInput[] = [];
  if (options.userId) {
    filters.push({ guestUserId: options.userId });
  }
  if (options.ownerToken) {
    filters.push({ ownerToken: options.ownerToken });
  }
  if (options.codes.length > 0) {
    filters.push({ confirmationCode: { in: options.codes } });
  }
  if (filters.length === 0) {
    return [];
  }

  const rows = await prisma.reservation.findMany({
    where: { OR: filters },
    orderBy: { createdAt: "desc" },
    include: {
      roomType: { include: { property: true } },
      ratePlan: true,
      payments: true,
    },
  });
  return rows.map(formatReservationRecord);
}

export async function listAllReservationsMasked() {
  await ensureDatabaseSeeded();
  const rows = await prisma.reservation.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      roomType: { include: { property: true } },
      ratePlan: true,
      payments: true,
    },
  });
  return rows.map((row) => {
    const rec = formatReservationRecord(row);
    return {
      ...rec,
      guestEmail: maskEmail(rec.guestEmail),
    };
  });
}

export async function getReservationWithAccessByCode(confirmationCode: string) {
  await ensureDatabaseSeeded();
  const row = await prisma.reservation.findUnique({
    where: { confirmationCode },
    include: {
      roomType: { include: { property: true } },
      ratePlan: true,
      payments: true,
      nightlyBreakdowns: true,
    },
  });
  if (!row) return null;
  return {
    record: formatReservationRecord(row),
    access: {
      confirmationCode: row.confirmationCode,
      guestUserId: row.guestUserId,
      ownerToken: row.ownerToken,
    },
  };
}

export async function getPublicInventorySummary() {
  await ensureDatabaseSeeded();
  const today = new Date().toISOString().split("T")[0];
  const roomInventories = await prisma.dailyInventory.findMany({
    where: { stayDate: { gte: today } },
    orderBy: { stayDate: "asc" },
  });

  const roomSummary: Record<
    string,
    { totalAllotment: number; openCount: number; stopSell: boolean; allotmentDelta: number }
  > = {};

  for (const room of HOTEL_ROOMS) {
    const rows = roomInventories
      .filter((r) => r.roomTypeId === room.id)
      .slice(0, 7);
    const first = rows[0];
    const minOpen = rows.reduce((acc, r) => {
      const open = r.stopSell
        ? 0
        : Math.max(0, r.totalAllotment - r.bookedCount - r.heldCount);
      return Math.min(acc, open);
    }, room.totalAllotment);

    roomSummary[room.id] = {
      totalAllotment: first?.totalAllotment ?? room.totalAllotment,
      openCount: rows.length > 0 ? minOpen : room.totalAllotment,
      stopSell: rows.some((r) => r.stopSell),
      allotmentDelta: (first?.totalAllotment ?? room.totalAllotment) - room.totalAllotment,
    };
  }
  return roomSummary;
}

export async function getPmsDashboardData() {
  await ensureDatabaseSeeded();
  const today = new Date().toISOString().split("T")[0];

  const [reservations, syncLogs, roomInventories] = await Promise.all([
    listAllReservationsMasked(),
    prisma.pmsSyncLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    prisma.dailyInventory.findMany({
      where: { stayDate: { gte: today } },
      orderBy: { stayDate: "asc" },
    }),
  ]);

  const roomSummary: Record<
    string,
    { totalAllotment: number; openCount: number; stopSell: boolean; allotmentDelta: number }
  > = {};

  for (const room of HOTEL_ROOMS) {
    const rows = roomInventories
      .filter((r) => r.roomTypeId === room.id)
      .slice(0, 7);
    const first = rows[0];
    const minOpen = rows.reduce((acc, r) => {
      const open = r.stopSell
        ? 0
        : Math.max(0, r.totalAllotment - r.bookedCount - r.heldCount);
      return Math.min(acc, open);
    }, room.totalAllotment);

    roomSummary[room.id] = {
      totalAllotment: first?.totalAllotment ?? room.totalAllotment,
      openCount: rows.length > 0 ? minOpen : room.totalAllotment,
      stopSell: rows.some((r) => r.stopSell),
      allotmentDelta: (first?.totalAllotment ?? room.totalAllotment) - room.totalAllotment,
    };
  }

  return {
    reservations,
    syncLogs,
    roomSummary,
  };
}

export async function updatePmsInventory(input: {
  roomId: string;
  allotmentDelta?: number;
  stopSell?: boolean;
}) {
  await ensureDatabaseSeeded();
  const room = HOTEL_ROOMS.find((r) => r.id === input.roomId);
  if (!room) throw new Error("Room type not found");

  const todayDate = new Date();
  todayDate.setUTCHours(0, 0, 0, 0);
  const today = todayDate.toISOString().split("T")[0];
  const horizonDate = new Date(todayDate);
  horizonDate.setUTCDate(horizonDate.getUTCDate() + 180);
  const maxDate = horizonDate.toISOString().split("T")[0];

  await prisma.$transaction(async (tx) => {
    if (input.allotmentDelta !== undefined) {
      const boundedDelta = Math.max(-10, Math.min(50, input.allotmentDelta));
      const nextAllotment = Math.max(0, room.totalAllotment + boundedDelta);
      await tx.dailyInventory.updateMany({
        where: { roomTypeId: room.id, stayDate: { gte: today, lte: maxDate } },
        data: { totalAllotment: nextAllotment },
      });
    }
    if (input.stopSell !== undefined) {
      await tx.dailyInventory.updateMany({
        where: { roomTypeId: room.id, stayDate: { gte: today, lte: maxDate } },
        data: { stopSell: input.stopSell },
      });
    }

    await tx.pmsSyncLog.create({
      data: {
        roomTypeId: room.id,
        direction: "INBOUND",
        action: "ARI_UPDATE",
        status: "SYNCED",
        payloadJson: JSON.stringify(input),
        responseJson: JSON.stringify({ updatedFromDate: today, updatedToDate: maxDate }),
      },
    });
  });

  return getPmsDashboardData();
}

function formatReservationRecord(
  row: Prisma.ReservationGetPayload<{
    include: {
      roomType: { include: { property: true } };
      ratePlan: true;
      payments: true;
    };
  }>
) {
  const payment = row.payments[0];
  return {
    id: row.id,
    confirmationCode: row.confirmationCode,
    roomId: row.roomTypeId,
    roomName: row.roomType.name,
    propertyName: row.roomType.property.name,
    location: row.roomType.property.location,
    heroImage: row.roomType.heroImage,
    ratePlanName: row.ratePlan.name,
    checkIn: row.checkIn,
    checkOut: row.checkOut,
    adults: row.adults,
    children: row.children,
    guests: row.adults + row.children,
    climate: row.climate as ClimateChoice,
    guestName: row.guestName,
    guestEmail: row.guestEmail,
    specialRequests: row.specialRequests,
    status: row.status as "CONFIRMED" | "CANCELLED",
    pmsSyncStatus: row.pmsSyncStatus as "SYNCED" | "PENDING" | "FAILED",
    pmsReservationId: row.pmsReservationId,
    paymentLast4: payment?.cardLast4 ?? "4242",
    paymentBrand: payment?.cardBrand ?? "Visa",
    createdAt: row.createdAt.toISOString(),
    breakdown: {
      nights: row.nights,
      climate: row.climate as ClimateChoice,
      nightlyRateMinor: Math.round(row.roomSubtotalMinor / Math.max(1, row.nights)),
      climateAdjustmentPerNightMinor: 0,
      roomSubtotalMinor: row.roomSubtotalMinor,
      taxesMinor: row.taxesMinor,
      cityFeesMinor: row.cityFeesMinor,
      totalMinor: row.totalMinor,
      savingsMinor: 0,
    },
  };
}
