-- CreateEnum
CREATE TYPE "ClimateOption" AS ENUM ('AC', 'NON_AC');

-- CreateEnum
CREATE TYPE "HoldStatus" AS ENUM ('ACTIVE', 'CONVERTED', 'EXPIRED', 'RELEASED');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PmsSyncStatus" AS ENUM ('SYNCED', 'PENDING', 'FAILED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('AUTHORIZED', 'CAPTURED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "SyncDirection" AS ENUM ('OUTBOUND', 'INBOUND');

-- CreateEnum
CREATE TYPE "SyncAction" AS ENUM ('CREATE_BOOKING', 'CANCEL_BOOKING', 'ARI_UPDATE');

-- CreateEnum
CREATE TYPE "SyncLogStatus" AS ENUM ('SYNCED', 'RETRYING', 'FAILED');

-- Drop defaults before type casts
ALTER TABLE "InventoryHold" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Reservation"
  ALTER COLUMN "status" DROP DEFAULT,
  ALTER COLUMN "pmsSyncStatus" DROP DEFAULT;

-- Non-destructive cast of existing string status/climate/sync columns into PostgreSQL enums
ALTER TABLE "InventoryHold"
  ALTER COLUMN "climate" TYPE "ClimateOption" USING ("climate"::"ClimateOption"),
  ALTER COLUMN "status" TYPE "HoldStatus" USING ("status"::"HoldStatus");

ALTER TABLE "Reservation"
  ALTER COLUMN "climate" TYPE "ClimateOption" USING ("climate"::"ClimateOption"),
  ALTER COLUMN "status" TYPE "ReservationStatus" USING ("status"::"ReservationStatus"),
  ALTER COLUMN "pmsSyncStatus" TYPE "PmsSyncStatus" USING ("pmsSyncStatus"::"PmsSyncStatus");

ALTER TABLE "Payment"
  ALTER COLUMN "status" TYPE "PaymentStatus" USING ("status"::"PaymentStatus");

ALTER TABLE "PmsSyncLog"
  ALTER COLUMN "direction" TYPE "SyncDirection" USING ("direction"::"SyncDirection"),
  ALTER COLUMN "action" TYPE "SyncAction" USING ("action"::"SyncAction"),
  ALTER COLUMN "status" TYPE "SyncLogStatus" USING ("status"::"SyncLogStatus");

-- Restore enum defaults
ALTER TABLE "InventoryHold" ALTER COLUMN "status" SET DEFAULT 'ACTIVE'::"HoldStatus";
ALTER TABLE "Reservation"
  ALTER COLUMN "status" SET DEFAULT 'CONFIRMED'::"ReservationStatus",
  ALTER COLUMN "pmsSyncStatus" SET DEFAULT 'SYNCED'::"PmsSyncStatus";
