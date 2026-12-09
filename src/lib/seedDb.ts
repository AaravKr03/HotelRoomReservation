import { prisma } from "@/lib/prisma";
import { HOTEL_ROOMS, STANDARD_RATE_PLANS } from "@/data/hotels";
import { calculatePriceBreakdown } from "@/lib/pricing";

let seedPromise: Promise<void> | null = null;

function formatIsoDay(offsetDays: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().split("T")[0];
}

export async function ensureDatabaseSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const existingRooms = await prisma.roomType.count();
  if (existingRooms >= HOTEL_ROOMS.length) {
    return;
  }

  for (const plan of STANDARD_RATE_PLANS) {
    await prisma.ratePlan.upsert({
      where: { id: plan.id },
      update: {
        code: plan.code,
        name: plan.name,
        tagline: plan.tagline,
        priceMultiplier: plan.priceMultiplier,
        isRefundable: plan.isRefundable,
        cancellationPolicy: plan.cancellationPolicy,
        mealPlan: plan.mealPlan,
        paymentTiming: plan.paymentTiming,
      },
      create: {
        id: plan.id,
        code: plan.code,
        name: plan.name,
        tagline: plan.tagline,
        priceMultiplier: plan.priceMultiplier,
        isRefundable: plan.isRefundable,
        cancellationPolicy: plan.cancellationPolicy,
        mealPlan: plan.mealPlan,
        paymentTiming: plan.paymentTiming,
      },
    });
  }

  for (const room of HOTEL_ROOMS) {
    const propertyId = `prop-${room.id}`;
    await prisma.property.upsert({
      where: { id: propertyId },
      update: {
        name: room.propertyName,
        location: room.location,
        country: room.country,
        region: room.region,
        checkInTime: room.checkInTime,
        checkOutTime: room.checkOutTime,
        taxRate: room.taxRate,
        cityFeePerNightMinor: room.cityFeePerNightMinor,
      },
      create: {
        id: propertyId,
        name: room.propertyName,
        location: room.location,
        country: room.country,
        region: room.region,
        checkInTime: room.checkInTime,
        checkOutTime: room.checkOutTime,
        taxRate: room.taxRate,
        cityFeePerNightMinor: room.cityFeePerNightMinor,
      },
    });

    await prisma.roomType.upsert({
      where: { id: room.id },
      update: {
        slug: room.slug,
        propertyId,
        name: room.name,
        category: room.category,
        climateOptionsJson: JSON.stringify(room.climateOptions),
        nonAcDiscountMinor: room.nonAcDiscountMinor,
        baseNightlyMinor: room.baseNightlyMinor,
        maxAdults: room.maxAdults,
        maxChildren: room.maxChildren,
        sizeSqm: room.sizeSqm,
        bedConfig: room.bedConfig,
        totalAllotment: room.totalAllotment,
        description: room.description,
        heroImage: room.heroImage,
        galleryJson: JSON.stringify(room.gallery),
        amenitiesJson: JSON.stringify(room.amenities),
        highlightsJson: JSON.stringify(room.highlights),
        itineraryJson: JSON.stringify(room.itinerary),
      },
      create: {
        id: room.id,
        slug: room.slug,
        propertyId,
        name: room.name,
        category: room.category,
        climateOptionsJson: JSON.stringify(room.climateOptions),
        nonAcDiscountMinor: room.nonAcDiscountMinor,
        baseNightlyMinor: room.baseNightlyMinor,
        maxAdults: room.maxAdults,
        maxChildren: room.maxChildren,
        sizeSqm: room.sizeSqm,
        bedConfig: room.bedConfig,
        totalAllotment: room.totalAllotment,
        description: room.description,
        heroImage: room.heroImage,
        galleryJson: JSON.stringify(room.gallery),
        amenitiesJson: JSON.stringify(room.amenities),
        highlightsJson: JSON.stringify(room.highlights),
        itineraryJson: JSON.stringify(room.itinerary),
      },
    });

    // Seed 60 calendar days of per-night DailyInventory
    const existingDates = await prisma.dailyInventory.findMany({
      where: { roomTypeId: room.id },
      select: { stayDate: true },
    });
    const existingSet = new Set(existingDates.map((d) => d.stayDate));

    const toCreate = [];
    for (let offset = 0; offset < 60; offset++) {
      const stayDate = formatIsoDay(offset);
      if (!existingSet.has(stayDate)) {
        toCreate.push({
          roomTypeId: room.id,
          stayDate,
          totalAllotment: room.totalAllotment,
          bookedCount: 0,
          heldCount: 0,
          stopSell: false,
        });
      }
    }
    if (toCreate.length > 0) {
      await prisma.dailyInventory.createMany({ data: toCreate });
    }
  }

  // Seed one initial reservation if database is brand new
  const resCount = await prisma.reservation.count();
  if (resCount === 0) {
    const sampleRoom = HOTEL_ROOMS[0];
    const samplePlan = STANDARD_RATE_PLANS[0];
    const checkIn = formatIsoDay(14);
    const checkOut = formatIsoDay(17);
    const breakdown = calculatePriceBreakdown(
      sampleRoom,
      samplePlan,
      checkIn,
      checkOut,
      1,
      "AC"
    );

    const created = await prisma.reservation.create({
      data: {
        confirmationCode: "HTL-8492K",
        idempotencyKey: "seed-reservation-1",
        roomTypeId: sampleRoom.id,
        ratePlanId: samplePlan.id,
        checkIn,
        checkOut,
        nights: breakdown.nights,
        adults: 2,
        children: 0,
        climate: "AC",
        guestName: "Bareera Khan",
        guestEmail: "bareera@example.com",
        specialRequests: "High terrace sunset view if available",
        status: "CONFIRMED",
        roomSubtotalMinor: breakdown.roomSubtotalMinor,
        taxesMinor: breakdown.taxesMinor,
        cityFeesMinor: breakdown.cityFeesMinor,
        totalMinor: breakdown.totalMinor,
        pmsReservationId: "OPR-994120",
        pmsSyncStatus: "SYNCED",
        payments: {
          create: {
            provider: "stripe_sandbox",
            paymentIntentId: "pi_seed_8492k",
            status: "CAPTURED",
            amountMinor: breakdown.totalMinor,
            currency: "USD",
            cardBrand: "Visa",
            cardLast4: "4242",
          },
        },
        pmsSyncLogs: {
          create: {
            roomTypeId: sampleRoom.id,
            direction: "OUTBOUND",
            action: "CREATE_BOOKING",
            status: "SYNCED",
            payloadJson: JSON.stringify({
              confirmationCode: "HTL-8492K",
              roomTypeId: sampleRoom.id,
              checkIn,
              checkOut,
            }),
            responseJson: JSON.stringify({ pmsReservationId: "OPR-994120" }),
          },
        },
      },
    });

    const nightsDates = [formatIsoDay(14), formatIsoDay(15), formatIsoDay(16)];
    for (const stayDate of nightsDates) {
      await prisma.dailyInventory.updateMany({
        where: { roomTypeId: sampleRoom.id, stayDate },
        data: { bookedCount: { increment: 1 } },
      });
      await prisma.nightlyBreakdown.create({
        data: {
          reservationId: created.id,
          stayDate,
          baseRateMinor: breakdown.nightlyRateMinor,
          climateAdjustmentMinor: 0,
          taxMinor: Math.round(breakdown.taxesMinor / 3),
          cityFeeMinor: sampleRoom.cityFeePerNightMinor,
        },
      });
    }
  }
}
