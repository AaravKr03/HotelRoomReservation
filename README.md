# Avelo Stays — Full-Stack Luxury Hotel Room Reservation Platform

[![CI](https://github.com/AaravKr03/HotelRoomReservation/actions/workflows/ci.yml/badge.svg)](https://github.com/AaravKr03/HotelRoomReservation/actions/workflows/ci.yml)

A full-stack hotel room reservation, inventory allocation, payment confirmation, PDF tax receipt, and Property Management System (PMS) synchronization platform built with **Next.js 15 App Router**, **TypeScript**, **Prisma ORM + PostgreSQL**, **Tailwind CSS v4**, and **Framer Motion**.

**Live Deployment:** [https://hotel-seven-swart.vercel.app](https://hotel-seven-swart.vercel.app)

---

## Key Engineering Features

- **Two-Phase Atomic Inventory Engine (`Prisma` + `PostgreSQL`)**
  - Per-night `DailyInventory` rows (`@@unique([roomTypeId, stayDate])`) backed by strongly typed Prisma `enum`s (`ClimateOption`, `HoldStatus`, `ReservationStatus`, `PmsSyncStatus`, `PaymentStatus`, `SyncDirection`, `SyncAction`, `SyncLogStatus`) prevent double-bookings across overlapping dates.
  - `createAtomicHold` sweeps expired 15-minute checkout holds, enforces room capacity (`adults + children`) and climate selection (`AC` / `NON_AC`), and retries optimistic concurrency guards inside ACID transactions.
- **Guest Authentication & Per-User IDOR Isolation**
  - Guest accounts use salted `crypto.scryptSync` password hashing, constant-time verification, and HMAC-SHA256 `HttpOnly` session cookies (`avelo_guest_session`) plus signed per-browser checkout ownership tokens (`avelo_owner_token`).
  - All hold deletions, payment intents, confirmations, cancellations, and HTML/PDF tax receipts enforce strict server-side ownership (`403 Forbidden` across users).
- **PaymentIntent, Signed Webhooks & Idempotency**
  - Supports **Stripe Test Mode** (`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` + `STRIPE_SECRET_KEY` + `Stripe-Signature` webhook verification) as well as a signed `stripe_sandbox` fallback when Stripe keys are omitted.
  - Unconditional HMAC / `Stripe-Signature` timestamp-checked verification, `webhookEventId` replay protection, and `Idempotency-Key` deduplication.
- **Hardened Front-Desk PMS Console (`/pms`)**
  - Hidden from the public bottom dock, marked `X-Robots-Tag: noindex, nofollow`, and protected by server-enforced `PMS_STAFF_USERNAME` + `PMS_ADMIN_KEY` (`>= 12` chars, constant-time check) with a **5-attempt / 15-minute IP lockout** (`429 Retry-After`) and zero default fallback credentials.
- **Official PDF & HTML Tax Receipts**
  - Binary `application/pdf` invoice generation via `pdfkit` with explicit standard font registration (`Helvetica`, `HelveticaBold`) and control-character sanitization, alongside entity-escaped CSP-sandboxed HTML receipts.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, Server & Client Components)
- **Language:** TypeScript (strict mode)
- **Database & ORM:** PostgreSQL + Prisma ORM v6 (versioned migrations + PostgreSQL enums)
- **UI & Motion:** Tailwind CSS v4, Framer Motion, Lucide Icons, custom `next/font/local` typography
- **Documents & Validation:** PDFKit, Zod
- **Testing:** Node native TypeScript test runner (`node --test`), `tsc --noEmit`, and E2E security audit script

---

## Date & Timezone Conventions

- **Stay Dates (`checkIn`, `checkOut`, `stayDate`)**: Stored as timezone-naive ISO calendar strings (`YYYY-MM-DD`) in each property's local calendar (`Property.timezone`). Using calendar dates rather than UTC timestamps for room nights prevents daylight-saving transitions or client UTC offsets from adding or dropping billable nights.
- **Server Validation**: `validateStayDates` ensures strict `YYYY-MM-DD` formatting, valid calendar dates, `checkOut > checkIn`, maximum 30-night duration, and rejects past check-in dates relative to UTC date boundaries.
- **Ledger & TTL Instants (`expiresAt`, `createdAt`, `updatedAt`)**: Stored as UTC `DateTime` instants (`15`-minute checkout hold expiry window).

---

## Environment Variables

Create a local `.env` (gitignored) before running locally, and configure all required variables in Vercel Environment Variables:

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | **Yes** | PostgreSQL connection string (Neon, Vercel Postgres, or local PostgreSQL). |
| `SESSION_SECRET` | **Yes** (prod) | `32+` character random hex secret for HMAC-signing `HttpOnly` guest and staff cookies. |
| `PMS_STAFF_USERNAME` | **Yes** | Staff username required to unlock `/pms` (e.g., `frontdesk`). |
| `PMS_ADMIN_KEY` | **Yes** | Strong staff password (`>= 12` characters; fails closed with no default fallback). |
| `STRIPE_WEBHOOK_SECRET` | **Yes** | Stripe webhook signing secret (`whsec_...`) or `16+` char HMAC secret for webhook & intent signatures. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Optional | Stripe publishable key (`pk_test_...`) to mount Stripe Elements card input at `/checkout`. |
| `STRIPE_SECRET_KEY` | Optional | Stripe secret key (`sk_test_...`) for live Test Mode `PaymentIntent` creation & server verification. |

---

## Local Setup, Migrations & Testing

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Apply Prisma migrations & generate client:**
   ```bash
   npx prisma migrate deploy
   ```
   *(For local schema edits during development, create a new migration with `npx prisma migrate dev --name <change>`.)*
3. **Run development server:**
   ```bash
   npm run dev
   ```
4. **Verification scripts:**
   ```bash
   npm run typecheck       # Strict TypeScript compilation check
   npm test                # Auth, PMS lockout, IDOR, webhook, concurrency & cancellation tests
   npm run build           # Prisma generate + production Next.js build
   npm run security:check  # Client bundle secret leak & git env tracking audit
   ```
   To run live end-to-end assertions (IDOR isolation, PMS lockout, headers, and PDF receipt roundtrip) against a running server or preview/production URL:
   ```bash
   node scripts/verify-security.mjs --base-url https://hotel-seven-swart.vercel.app
   ```

---

## Vercel Deployment

- Connect the repository to Vercel and link a PostgreSQL store (`DATABASE_URL`).
- Configure `SESSION_SECRET`, `PMS_STAFF_USERNAME`, `PMS_ADMIN_KEY` (`>= 12` chars), and `STRIPE_WEBHOOK_SECRET` (plus optional Stripe test keys) in **Project Settings → Environment Variables**.
- `vercel-build` runs `node scripts/vercel-migrate.mjs && next build`, executing controlled `prisma migrate deploy` migrations cleanly before bundling Next.js.
