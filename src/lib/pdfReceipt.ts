import PDFDocument, * as pdfkitNs from "pdfkit";
import Helvetica from "pdfkit/standard-fonts/Helvetica";
import HelveticaBold from "pdfkit/standard-fonts/HelveticaBold";
import { formatMoney } from "@/lib/utils";
import { stripControlChars } from "@/lib/security";

function ensureStandardFontsRegistered(): void {
  const ns = pdfkitNs as unknown as {
    registerStdFonts?: (...fonts: unknown[]) => void;
    default?: { registerStdFonts?: (...fonts: unknown[]) => void };
  };
  const register =
    typeof ns.registerStdFonts === "function"
      ? ns.registerStdFonts
      : typeof ns.default?.registerStdFonts === "function"
        ? ns.default.registerStdFonts
        : undefined;
  if (register) {
    register(Helvetica, HelveticaBold);
  }
}

ensureStandardFontsRegistered();

interface ReceiptInput {
  confirmationCode: string;
  pmsReservationId: string;
  propertyName: string;
  location: string;
  roomName: string;
  ratePlanName: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  climate: string;
  guestName: string;
  guestEmail: string;
  paymentBrand: string;
  paymentLast4: string;
  createdAt: string;
  breakdown: {
    nights: number;
    roomSubtotalMinor: number;
    taxesMinor: number;
    cityFeesMinor: number;
    totalMinor: number;
  };
}

export async function generateReceiptPdfBuffer(
  rawReservation: ReceiptInput
): Promise<Buffer> {
  ensureStandardFontsRegistered();
  const reservation: ReceiptInput = {
    ...rawReservation,
    confirmationCode: stripControlChars(rawReservation.confirmationCode),
    pmsReservationId: stripControlChars(rawReservation.pmsReservationId),
    propertyName: stripControlChars(rawReservation.propertyName),
    location: stripControlChars(rawReservation.location),
    roomName: stripControlChars(rawReservation.roomName),
    ratePlanName: stripControlChars(rawReservation.ratePlanName),
    guestName: stripControlChars(rawReservation.guestName),
    guestEmail: stripControlChars(rawReservation.guestEmail),
    paymentBrand: stripControlChars(rawReservation.paymentBrand),
    paymentLast4: stripControlChars(rawReservation.paymentLast4),
  };
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Evergreen Header Banner
    doc.rect(0, 0, doc.page.width, 120).fill("#1F3B2E");
    doc
      .fillColor("#C7D5A6")
      .fontSize(10)
      .font("Helvetica-Bold")
      .text("AVELO COLLECTION  •  OFFICIAL TAX RECEIPT", 50, 36, {
        characterSpacing: 1.5,
      });
    doc
      .fillColor("#F4EFE2")
      .fontSize(22)
      .font("Helvetica-Bold")
      .text(reservation.propertyName, 50, 56);
    doc
      .fillColor("#DCD2B5")
      .fontSize(11)
      .font("Helvetica")
      .text(reservation.location, 50, 86);

    doc
      .fillColor("#F4EFE2")
      .fontSize(12)
      .font("Helvetica-Bold")
      .text(reservation.confirmationCode, 400, 48, { align: "right", width: 145 });
    doc
      .fillColor("#C7D5A6")
      .fontSize(10)
      .font("Helvetica")
      .text(`PMS Ref: ${reservation.pmsReservationId}`, 400, 68, {
        align: "right",
        width: 145,
      });

    // Guest & Stay Summary Box
    doc.moveDown(3);
    const boxY = 148;
    doc.roundedRect(50, boxY, 495, 118, 10).fill("#F4EFE2");

    doc
      .fillColor("#1F3B2E")
      .fontSize(11)
      .font("Helvetica-Bold")
      .text("Guest & Reservation Details", 68, boxY + 16);

    doc
      .fillColor("#3C5A3A")
      .fontSize(10)
      .font("Helvetica")
      .text(`Primary Guest: ${reservation.guestName}`, 68, boxY + 38)
      .text(`Email: ${reservation.guestEmail}`, 68, boxY + 54)
      .text(
        `Party & Climate: ${reservation.adults} Adults, ${reservation.children} Children  •  ${
          reservation.climate === "AC" ? "Air-Conditioned (AC)" : "Non-AC (Natural Breeze)"
        }`,
        68,
        boxY + 70
      )
      .text(
        `Stay Dates: ${reservation.checkIn} to ${reservation.checkOut} (${reservation.breakdown.nights} nights)`,
        68,
        boxY + 86
      );

    // Charges Table
    const tableY = 294;
    doc
      .fillColor("#1F3B2E")
      .fontSize(12)
      .font("Helvetica-Bold")
      .text("Itemized Financial Breakdown", 50, tableY);

    doc
      .moveTo(50, tableY + 22)
      .lineTo(545, tableY + 22)
      .strokeColor("#DCD2B5")
      .lineWidth(1)
      .stroke();

    const rows = [
      [
        `${reservation.roomName} — ${reservation.ratePlanName} (${reservation.breakdown.nights} nights)`,
        formatMoney(reservation.breakdown.roomSubtotalMinor),
      ],
      ["Lodging VAT & Regional Taxes", formatMoney(reservation.breakdown.taxesMinor)],
      ["Municipal & Resort Fee", formatMoney(reservation.breakdown.cityFeesMinor)],
    ];

    let y = tableY + 36;
    doc.fontSize(10.5).font("Helvetica");
    for (const [label, amount] of rows) {
      doc.fillColor("#3C5A3A").text(label, 50, y, { width: 380 });
      doc
        .fillColor("#1F3B2E")
        .font("Helvetica-Bold")
        .text(amount, 430, y, { align: "right", width: 115 });
      doc.font("Helvetica");
      y += 28;
    }

    doc
      .moveTo(50, y + 4)
      .lineTo(545, y + 4)
      .strokeColor("#1F3B2E")
      .lineWidth(1.5)
      .stroke();

    y += 18;
    doc
      .fillColor("#1F3B2E")
      .fontSize(13)
      .font("Helvetica-Bold")
      .text(
        `Total Paid (${reservation.paymentBrand} •••• ${reservation.paymentLast4})`,
        50,
        y,
        { width: 380 }
      )
      .text(formatMoney(reservation.breakdown.totalMinor), 430, y, {
        align: "right",
        width: 115,
      });

    // Footer
    doc
      .fillColor("#6E7D67")
      .fontSize(9)
      .font("Helvetica")
      .text(
        `Issued ${new Date(reservation.createdAt).toUTCString()}  •  Guaranteed real-time PMS allocation (${reservation.pmsReservationId}).`,
        50,
        740,
        { align: "center", width: 495 }
      );

    doc.end();
  });
}
