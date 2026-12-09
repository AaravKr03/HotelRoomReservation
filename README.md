# Avelo Stays — Full-Stack Luxury Hotel Room Reservation Platform

A full-stack hotel room reservation, inventory allocation, payment confirmation, PDF tax receipt, and Property Management System (PMS) synchronization platform built with **Next.js 15 App Router**, **TypeScript**, **Prisma + PostgreSQL**, **Tailwind CSS v4**, and **Framer Motion**.

**Live Deployment:** [https://hotel-seven-swart.vercel.app](https://hotel-seven-swart.vercel.app)

---

## Key Engineering Features

- **Two-Phase Atomic Inventory Engine (`Prisma` + `PostgreSQL`)**
  - Per-night `DailyInventory` table (`@@unique([roomTypeId, stayDate])`) prevents double-bookings across overlapping stay dates.
  - `createAtomicHold` sweeps expired 15-minute checkout holds, enforces room capacity (`adults + children`) and climate selection (`AC` / `Non-AC`), and uses optimistic concurrency guards (`updateMany`) inside database transactions.
- **PaymentIntent, Signed Webhooks & Idempotency**
  - Server-signed `intentToken` binds each `PaymentIntent` to an active `InventoryHold` and server-computed total (`integer` minor currency units).
  - Unconditional HMAC-SHA256 webhook verification (`x-avelo-signature`), replay protection (`webhookEventId`), and `Idempotency-Key` deduplication.
- **Security Hardening**
  - `HttpOnly`, `SameSite=Lax` HMAC-signed guest booking sessions (`avelo_guest_bookings`) and front-desk PMS staff authentication (`avelo_pms_session`).
  - Sliding-window rate limiting on holds, payment confirmation, and PMS login endpoints (`429 Retry-After`).
  - Same-origin CSRF validation, HTML entity escaping + strict `Content-Security-Policy` on HTML receipts, control-character sanitization in PDF output, and security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`).
- **Official PDF & HTML Tax Receipts**
  - Binary `application/pdf` invoice generation via `pdfkit` from immutable `NightlyBreakdown` snapshots alongside printable HTML receipts.
- **Two-Way Front-Desk PMS Simulator (`/pms`)**
  - Staff-authenticated console to adjust room allotment, toggle `Stop-Sell`, inspect masked guest reservations, and monitor `OUTBOUND` / `INBOUND` `PmsSyncLog` records in real time.
- **Luxury UI, Motion & Mobile Compatibility**
  - Botanical palette (`Evergreen`, `Moss`, `Leaf`, `Sage`, `Soft Lime`, `Sunlit Beige`) with Light/Dark themes, frosted-glass layers, responsive `390px+` mobile layout, `LayoutGroup` shared-element transitions, and optical route transitions.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, Server & Client Components)
- **Language:** TypeScript (strict mode)
- **Database & ORM:** PostgreSQL + Prisma ORM v6
- **UI & Motion:** Tailwind CSS v4, Framer Motion, Lucide Icons
- **Documents & Validation:** PDFKit, Zod

---

## Local Setup & Vercel Deployment

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables** (copy `.env.example` to `.env`):
   - `DATABASE_URL` — PostgreSQL connection string (e.g., Neon or Prisma Postgres)
   - `STRIPE_WEBHOOK_SECRET` — 64-char random hex signing secret
   - `PMS_ADMIN_KEY` — Passcode to unlock `/pms` (default demo: `2026`)
3. **Push Prisma schema & run locally:**
   ```bash
   npx prisma db push
   npm run dev
   ```
4. **Deploy on Vercel:**
   - Connect your GitHub repository in Vercel, attach a **Prisma Postgres** or **Neon** store (`DATABASE_URL`), add `STRIPE_WEBHOOK_SECRET` and `PMS_ADMIN_KEY` in Environment Variables, and deploy (`vercel-build` runs `prisma db push --skip-generate && next build` automatically).
