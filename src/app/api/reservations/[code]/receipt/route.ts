import { NextRequest, NextResponse } from "next/server";
import { getReservationWithAccessByCode } from "@/lib/bookingEngine";
import { generateReceiptPdfBuffer } from "@/lib/pdfReceipt";
import { isAuthorizedForBooking, isPmsAuthorized } from "@/lib/guestSession";
import { checkRateLimit, getClientIdentifier } from "@/lib/security";
import { formatMoney } from "@/lib/utils";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const rl = checkRateLimit(`receipt_get:${getClientIdentifier(request)}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many receipt requests. Please wait shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }
  try {
    const { code } = await params;
    const loaded = await getReservationWithAccessByCode(code);

    if (
      !loaded ||
      (!isAuthorizedForBooking(request, loaded.access) && !isPmsAuthorized(request))
    ) {
      return NextResponse.json(
        { error: "Not authorized to access this receipt" },
        { status: 403 }
      );
    }

    const reservation = loaded.record;
    const format = request.nextUrl.searchParams.get("format") ?? "html";
    if (format === "pdf") {
      const pdfBuffer = await generateReceiptPdfBuffer(reservation);
      const safeFilename = reservation.confirmationCode.replace(/[^A-Za-z0-9_-]/g, "");
      return new NextResponse(new Uint8Array(pdfBuffer), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="Receipt-${safeFilename}.pdf"`,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "no-store",
        },
      });
    }

  const paymentSummary = `${escapeHtml(reservation.paymentBrand)} •••• ${escapeHtml(
    reservation.paymentLast4
  )}`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Tax Receipt - ${escapeHtml(reservation.confirmationCode)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 680px; margin: 40px auto; padding: 24px; color: #1f3b2e; background: #faf8f2; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #dcd2b5; padding-bottom: 16px; }
    .badge { background: #c7d5a6; color: #1f3b2e; padding: 4px 12px; border-radius: 999px; font-weight: 700; font-size: 12px; display: inline-block; }
    table { width: 100%; border-collapse: collapse; margin-top: 24px; }
    th, td { text-align: left; padding: 12px 0; border-bottom: 1px solid #dcd2b5; }
    .right { text-align: right; }
    .total { font-size: 18px; font-weight: 800; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="badge">OFFICIAL HOTEL TAX RECEIPT</div>
      <h1 style="margin: 8px 0 4px;">${escapeHtml(reservation.propertyName)}</h1>
      <p style="margin: 0; color: #3c5a3a;">${escapeHtml(reservation.location)}</p>
    </div>
    <div style="text-align: right;">
      <p style="margin: 0; font-weight: 700;">${escapeHtml(reservation.confirmationCode)}</p>
      <p style="margin: 4px 0 0; color: #3c5a3a; font-size: 13px;">PMS Ref: ${escapeHtml(reservation.pmsReservationId)}</p>
    </div>
  </div>
  <p style="margin-top: 20px;"><strong>Guest:</strong> ${escapeHtml(reservation.guestName)} (${escapeHtml(reservation.guestEmail)})</p>
  <p><strong>Party &amp; Room:</strong> ${reservation.adults} Adults, ${reservation.children} Children • ${reservation.climate === "AC" ? "Air-Conditioned (AC)" : "Non-AC (Natural Breeze)"}</p>
  <p><strong>Stay Dates:</strong> ${escapeHtml(reservation.checkIn)} to ${escapeHtml(reservation.checkOut)} (${reservation.breakdown.nights} nights)</p>
  <table>
    <thead><tr><th>Description</th><th class="right">Amount</th></tr></thead>
    <tbody>
      <tr><td>${escapeHtml(reservation.roomName)} — ${escapeHtml(reservation.ratePlanName)}</td><td class="right">${formatMoney(reservation.breakdown.roomSubtotalMinor)}</td></tr>
      <tr><td>Lodging VAT &amp; Taxes</td><td class="right">${formatMoney(reservation.breakdown.taxesMinor)}</td></tr>
      <tr><td>City &amp; Resort Fee</td><td class="right">${formatMoney(reservation.breakdown.cityFeesMinor)}</td></tr>
      <tr class="total"><td>Total Paid (${paymentSummary})</td><td class="right">${formatMoney(reservation.breakdown.totalMinor)}</td></tr>
    </tbody>
  </table>
</body>
</html>`;

  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
  } catch (err) {
    console.error("[GET /api/reservations/[code]/receipt] Receipt generation failed:", err);
    return NextResponse.json(
      {
        error:
          "Unable to generate receipt right now. Please try again or use Print Receipt.",
      },
      { status: 500 }
    );
  }
}
