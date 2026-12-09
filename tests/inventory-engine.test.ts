import { describe, it, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "@/lib/prisma";
import { HOTEL_ROOMS } from "@/data/hotels";
import { calculatePriceBreakdown } from "@/lib/pricing";
import {
  cancelReservationByCode,
  confirmBookingTransaction,
  createAtomicHold,
  sweepExpiredHoldsTx,
  validateStayDates,
} from "@/lib/bookingEngine";

function futureIso(offsetDays: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().split("T")[0];
}

function createInMemoryPrismaHarness(allotmentOverride?: number) {
  let idSeq = 1;
  const dailyInventory: Array<{
    id: string;
    roomTypeId: string;
    stayDate: string;
    totalAllotment: number;
    bookedCount: number;
    heldCount: number;
    stopSell: boolean;
  }> = [];
  const holds: Array<Record<string, unknown>> = [];
  const reservations: Array<Record<string, unknown>> = [];
  const nightlyBreakdowns: Array<Record<string, unknown>> = [];
  const payments: Array<Record<string, unknown>> = [];
  const pmsSyncLogs: Array<Record<string, unknown>> = [];

  const txClient = {
    dailyInventory: {
      async upsert(args: {
        where: { roomTypeId_stayDate: { roomTypeId: string; stayDate: string } };
        create: {
          roomTypeId: string;
          stayDate: string;
          totalAllotment: number;
          bookedCount: number;
          heldCount: number;
          stopSell: boolean;
        };
      }) {
        const key = args.where.roomTypeId_stayDate;
        const found = dailyInventory.find(
          (r) => r.roomTypeId === key.roomTypeId && r.stayDate === key.stayDate
        );
        if (found) return found;
        const created = {
          id: `inv_${idSeq++}`,
          ...args.create,
          totalAllotment: allotmentOverride ?? args.create.totalAllotment,
        };
        dailyInventory.push(created);
        return created;
      },
      async findMany(args: { where: { roomTypeId: string; stayDate: { in: string[] } } }) {
        return dailyInventory
          .filter(
            (r) =>
              r.roomTypeId === args.where.roomTypeId &&
              args.where.stayDate.in.includes(r.stayDate)
          )
          .sort((a, b) => a.stayDate.localeCompare(b.stayDate));
      },
      async findUnique(args: {
        where: { roomTypeId_stayDate: { roomTypeId: string; stayDate: string } };
      }) {
        const key = args.where.roomTypeId_stayDate;
        return (
          dailyInventory.find(
            (r) => r.roomTypeId === key.roomTypeId && r.stayDate === key.stayDate
          ) ?? null
        );
      },
      async updateMany(args: {
        where: { id: string; stopSell?: boolean; bookedCount?: number; heldCount?: number };
        data: { heldCount?: number | { increment?: number }; bookedCount?: number | { increment?: number } };
      }) {
        const row = dailyInventory.find((r) => r.id === args.where.id);
        if (!row) return { count: 0 };
        if (args.where.stopSell !== undefined && row.stopSell !== args.where.stopSell)
          return { count: 0 };
        if (args.where.bookedCount !== undefined && row.bookedCount !== args.where.bookedCount)
          return { count: 0 };
        if (args.where.heldCount !== undefined && row.heldCount !== args.where.heldCount)
          return { count: 0 };

        if (typeof args.data.heldCount === "number") {
          row.heldCount = args.data.heldCount;
        } else if (args.data.heldCount?.increment) {
          row.heldCount += args.data.heldCount.increment;
        }
        if (typeof args.data.bookedCount === "number") {
          row.bookedCount = args.data.bookedCount;
        } else if (args.data.bookedCount?.increment) {
          row.bookedCount += args.data.bookedCount.increment;
        }
        return { count: 1 };
      },
      async update(args: {
        where: { id: string };
        data: { heldCount?: number; bookedCount?: number };
      }) {
        const row = dailyInventory.find((r) => r.id === args.where.id);
        if (!row) throw new Error("Inventory row missing");
        if (args.data.heldCount !== undefined) row.heldCount = args.data.heldCount;
        if (args.data.bookedCount !== undefined) row.bookedCount = args.data.bookedCount;
        return row;
      },
    },
    inventoryHold: {
      async findMany(args: { where: { status: string; expiresAt: { lte: Date } } }) {
        return holds.filter(
          (h) =>
            h.status === args.where.status &&
            (h.expiresAt as Date).getTime() <= args.where.expiresAt.lte.getTime()
        );
      },
      async findUnique(args: { where: { holdId: string } }) {
        return holds.find((h) => h.holdId === args.where.holdId) ?? null;
      },
      async create(args: { data: Record<string, unknown> }) {
        const row = { id: `h_${idSeq++}`, createdAt: new Date(), ...args.data };
        holds.push(row);
        return row;
      },
      async update(args: { where: { id: string }; data: Record<string, unknown> }) {
        const row = holds.find((h) => h.id === args.where.id);
        if (!row) throw new Error("Hold not found");
        Object.assign(row, args.data);
        return row;
      },
    },
    reservation: {
      async findUnique(args: {
        where: { idempotencyKey?: string; confirmationCode?: string };
      }) {
        const row = reservations.find(
          (r) =>
            (args.where.idempotencyKey && r.idempotencyKey === args.where.idempotencyKey) ||
            (args.where.confirmationCode && r.confirmationCode === args.where.confirmationCode)
        );
        return row ? hydrateReservation(row) : null;
      },
      async create(args: { data: Record<string, unknown> }) {
        const room = HOTEL_ROOMS.find((r) => r.id === args.data.roomTypeId)!;
        const plan = room.ratePlans.find((p) => p.id === args.data.ratePlanId)!;
        const resId = `res_${idSeq++}`;
        const paymentNested = (args.data.payments as { create: Record<string, unknown> })?.create;
        const logNested = (args.data.pmsSyncLogs as { create: Record<string, unknown> })?.create;

        const baseRow: Record<string, unknown> = {
          ...args.data,
          id: resId,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        delete baseRow.payments;
        delete baseRow.pmsSyncLogs;
        reservations.push(baseRow);

        if (paymentNested) {
          payments.push({ id: `pay_${idSeq++}`, reservationId: resId, ...paymentNested });
        }
        if (logNested) {
          pmsSyncLogs.push({ id: `log_${idSeq++}`, reservationId: resId, ...logNested });
        }

        return {
          ...baseRow,
          roomType: {
            ...room,
            property: { name: room.propertyName, location: room.location },
          },
          ratePlan: plan,
          payments: payments.filter((p) => p.reservationId === resId),
        };
      },
      async update(args: { where: { id: string }; data: Record<string, unknown> }) {
        const row = reservations.find((r) => r.id === args.where.id)!;
        Object.assign(row, args.data);
        return hydrateReservation(row);
      },
    },
    nightlyBreakdown: {
      async create(args: { data: Record<string, unknown> }) {
        const row = { id: `nb_${idSeq++}`, ...args.data };
        nightlyBreakdowns.push(row);
        return row;
      },
    },
    payment: {
      async findUnique(args: { where: { webhookEventId: string } }) {
        const p = payments.find((x) => x.webhookEventId === args.where.webhookEventId);
        if (!p) return null;
        const res = reservations.find((r) => r.id === p.reservationId);
        return res ? { ...p, reservation: hydrateReservation(res) } : null;
      },
      async updateMany(args: { where: { reservationId: string }; data: Record<string, unknown> }) {
        let count = 0;
        for (const p of payments) {
          if (p.reservationId === args.where.reservationId) {
            Object.assign(p, args.data);
            count++;
          }
        }
        return { count };
      },
    },
    pmsSyncLog: {
      async create(args: { data: Record<string, unknown> }) {
        const row = { id: `log_${idSeq++}`, createdAt: new Date(), ...args.data };
        pmsSyncLogs.push(row);
        return row;
      },
    },
  };

  function hydrateReservation(row: Record<string, unknown>) {
    const room = HOTEL_ROOMS.find((r) => r.id === row.roomTypeId)!;
    const plan = room.ratePlans.find((p) => p.id === row.ratePlanId)!;
    return {
      ...row,
      roomType: {
        ...room,
        property: { name: room.propertyName, location: room.location },
      },
      ratePlan: plan,
      payments: payments.filter((p) => p.reservationId === row.id),
    };
  }

  return {
    state: { dailyInventory, holds, reservations, nightlyBreakdowns, payments, pmsSyncLogs },
    txClient,
  };
}

describe("Stay date validation & pricing calculations", () => {
  it("enforces future calendar YYYY-MM-DD stay dates and 30-night limit", () => {
    assert.equal(validateStayDates("2020-01-01", "2020-01-03").ok, false);
    const d1 = futureIso(10);
    const d2 = futureIso(8);
    assert.equal(validateStayDates(d1, d2).ok, false);
    const tooLong = futureIso(45);
    assert.equal(validateStayDates(d1, tooLong).ok, false);

    const valid = validateStayDates(futureIso(5), futureIso(8));
    assert.equal(valid.ok, true);
    if (valid.ok) assert.equal(valid.dates.length, 3);
  });

  it("computes AC vs Non-AC discounts, rate multipliers & integer minor totals", () => {
    const room = HOTEL_ROOMS[0]; // $240/night, nonAcDiscount $25, tax 13%, cityFee $15
    const flexPlan = room.ratePlans[0];
    const ac = calculatePriceBreakdown(room, flexPlan, futureIso(5), futureIso(8), 1, "AC");
    const nonAc = calculatePriceBreakdown(
      room,
      flexPlan,
      futureIso(5),
      futureIso(8),
      1,
      "NON_AC"
    );

    assert.equal(ac.nights, 3);
    assert.equal(ac.roomSubtotalMinor, 72000);
    assert.equal(ac.totalMinor, 85860);
    assert.equal(nonAc.nightlyRateMinor, 21500);
    assert.ok(nonAc.totalMinor < ac.totalMinor);
  });
});

describe("Atomic inventory concurrency, booking, idempotency & cancellation", () => {
  const restoreFns: Array<() => void> = [];

  function overrideProp(target: object, key: string, value: unknown) {
    const desc = Object.getOwnPropertyDescriptor(target, key);
    Object.defineProperty(target, key, {
      configurable: true,
      writable: true,
      value,
    });
    restoreFns.push(() => {
      if (desc) Object.defineProperty(target, key, desc);
      else delete (target as Record<string, unknown>)[key];
    });
  }

  afterEach(() => {
    while (restoreFns.length > 0) {
      restoreFns.pop()?.();
    }
    mock.restoreAll();
  });

  it("prevents overbooking under parallel holds and sweeps expired holds", async () => {
    const harness = createInMemoryPrismaHarness(1); // Only 1 room open
    overrideProp(prisma, "roomType", { count: async () => HOTEL_ROOMS.length });
    let txLock = Promise.resolve();
    overrideProp(prisma, "$transaction", async (fn: (tx: unknown) => Promise<unknown>) => {
      const prev = txLock;
      let release!: () => void;
      txLock = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prev;
      try {
        return await fn(harness.txClient);
      } finally {
        release();
      }
    });

    const d1 = futureIso(20);
    const d2 = futureIso(22);

    const [h1, h2] = await Promise.all([
      createAtomicHold({
        roomId: HOTEL_ROOMS[0].id,
        ratePlanId: "flex",
        checkIn: d1,
        checkOut: d2,
        adults: 2,
        children: 0,
        climate: "AC",
        guestUserId: "u1",
      }),
      createAtomicHold({
        roomId: HOTEL_ROOMS[0].id,
        ratePlanId: "flex",
        checkIn: d1,
        checkOut: d2,
        adults: 2,
        children: 0,
        climate: "AC",
        guestUserId: "u2",
      }),
    ]);

    assert.equal([h1.ok, h2.ok].filter(Boolean).length, 1, "Only one parallel hold may succeed");
    assert.ok(harness.state.dailyInventory.every((row) => row.heldCount <= 1));

    // Expire hold and verify sweep restores heldCount to 0
    harness.state.holds[0].expiresAt = new Date(Date.now() - 10_000);
    const swept = await sweepExpiredHoldsTx(harness.txClient as never);
    assert.equal(swept, 1);
    assert.ok(harness.state.dailyInventory.every((row) => row.heldCount === 0));
  });

  it("creates booking with idempotency deduplication and releases inventory on cancel", async () => {
    const harness = createInMemoryPrismaHarness(2);
    overrideProp(prisma, "roomType", { count: async () => HOTEL_ROOMS.length });
    overrideProp(prisma, "reservation", harness.txClient.reservation);
    overrideProp(prisma, "payment", harness.txClient.payment);
    overrideProp(prisma, "$transaction", async (fn: (tx: unknown) => Promise<unknown>) =>
      fn(harness.txClient)
    );

    const d1 = futureIso(30);
    const d2 = futureIso(33);

    const holdRes = await createAtomicHold({
      roomId: HOTEL_ROOMS[1].id,
      ratePlanId: "flex",
      checkIn: d1,
      checkOut: d2,
      adults: 2,
      children: 0,
      climate: "AC",
      guestUserId: "guest_1",
      ownerToken: "own_1",
    });
    assert.equal(holdRes.ok, true);
    if (!holdRes.ok) return;

    const first = await confirmBookingTransaction({
      idempotencyKey: holdRes.hold.holdId,
      holdId: holdRes.hold.holdId,
      guestUserId: "guest_1",
      ownerToken: "own_1",
      roomId: HOTEL_ROOMS[1].id,
      ratePlanId: "flex",
      checkIn: d1,
      checkOut: d2,
      adults: 2,
      children: 0,
      climate: "AC",
      guestName: "Alice Audit",
      guestEmail: "alice@example.com",
      paymentIntentId: "pi_test_1",
      webhookEventId: "evt_test_1",
    });

    // Replay with same Idempotency-Key returns same reservation without double-charging
    const replay = await confirmBookingTransaction({
      idempotencyKey: holdRes.hold.holdId,
      holdId: holdRes.hold.holdId,
      guestUserId: "guest_1",
      ownerToken: "own_1",
      roomId: HOTEL_ROOMS[1].id,
      ratePlanId: "flex",
      checkIn: d1,
      checkOut: d2,
      adults: 2,
      children: 0,
      climate: "AC",
      guestName: "Alice Audit",
      guestEmail: "alice@example.com",
      paymentIntentId: "pi_test_1",
      webhookEventId: "evt_test_1",
    });

    assert.equal(first.confirmationCode, replay.confirmationCode);
    assert.equal(harness.state.reservations.length, 1);
    assert.equal(harness.state.nightlyBreakdowns.length, 3);
    assert.ok(harness.state.dailyInventory.every((r) => r.bookedCount === 1 && r.heldCount === 0));

    // Cancel booking and verify bookedCount released + REFUNDED + CANCEL_BOOKING sync log
    const cancelled = await cancelReservationByCode(first.confirmationCode);
    assert.equal(cancelled?.status, "CANCELLED");
    assert.ok(harness.state.dailyInventory.every((r) => r.bookedCount === 0));
    assert.equal(harness.state.payments[0].status, "REFUNDED");
    assert.ok(harness.state.pmsSyncLogs.some((l) => l.action === "CANCEL_BOOKING"));
  });
});
