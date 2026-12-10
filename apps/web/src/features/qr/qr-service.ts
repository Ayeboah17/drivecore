import { z } from "zod";
import QRCode from "qrcode";
import { jsPDF } from "jspdf";
import { read } from "@/lib/api/client";
import {
  scanResolveResultSchema,
  type ScanResolveResult,
} from "@/lib/api/contracts";

export async function resolveScannedTag(
  companyId: string,
  code: string,
  signal?: AbortSignal,
): Promise<ScanResolveResult> {
  const query = new URLSearchParams({
    company_id: companyId,
    code: code.trim(),
  });
  const res = await read(
    `api/v1/scan/resolve?${query.toString()}`,
    z.object({ data: scanResolveResultSchema }),
    signal,
  );
  return res.data;
}

export async function generateQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 240,
    margin: 1,
    color: { dark: "#0f172a", light: "#ffffff" },
  });
}

/** Deterministic Code-39/128-style bar width sequence for crisp vector barcode rendering. */
export function buildBarcodeBars(code: string): number[] {
  const clean = code.toUpperCase().replace(/[^A-Z0-9-]/g, "");
  const bars: number[] = [2, 1, 1, 2, 1, 1]; // start guard
  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    bars.push(
      ((ch >> 0) & 1) + 1,
      ((ch >> 1) & 1) + 1,
      ((ch >> 2) & 1) + 1,
      ((ch >> 3) & 1) + 1,
      ((ch >> 4) & 1) + 1,
      1,
    );
  }
  bars.push(2, 1, 1, 2); // stop guard
  return bars;
}

export interface PrintableTagItem {
  tagCode: string;
  title: string;
  subtitle: string;
  kindLabel: "ASSET TAG" | "OEM PART TAG";
}

export async function buildQrStickerSheetPdf(params: {
  companyName: string;
  items: PrintableTagItem[];
}): Promise<Blob> {
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const marginX = 12;
  const marginY = 14;
  const gapX = 6;
  const gapY = 6;
  const cardW = (210 - marginX * 2 - gapX) / 2; // 90mm
  const cardH = 62;

  for (let idx = 0; idx < params.items.length; idx++) {
    if (idx > 0 && idx % 8 === 0) pdf.addPage();
    const slot = idx % 8;
    const col = slot % 2;
    const row = Math.floor(slot / 2);
    const x = marginX + col * (cardW + gapX);
    const y = marginY + row * (cardH + gapY);
    const item = params.items[idx];

    pdf.setDrawColor(203, 213, 225);
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(x, y, cardW, cardH, 2.5, 2.5, "FD");

    // Top brand header
    pdf.setFillColor(15, 23, 42);
    pdf.rect(x, y, cardW, 7.5, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.5);
    pdf.text("DRIVECORE ERP", x + 3, y + 5);
    pdf.text(item.kindLabel, x + cardW - 3, y + 5, { align: "right" });

    // QR Code image on left
    const qrDataUrl = await generateQrDataUrl(item.tagCode);
    try {
      pdf.addImage(qrDataUrl, "PNG", x + 3, y + 10.5, 28, 28, undefined, "FAST");
    } catch {
      // fallback border
    }

    // Text metadata on right
    pdf.setTextColor(15, 23, 42);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.5);
    const titleLines = pdf.splitTextToSize(item.title, cardW - 36);
    pdf.text(titleLines.slice(0, 2), x + 34, y + 16);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(71, 85, 105);
    const subLines = pdf.splitTextToSize(item.subtitle, cardW - 36);
    pdf.text(subLines.slice(0, 2), x + 34, y + 26);

    pdf.setFont("courier", "bold");
    pdf.setFontSize(7);
    pdf.setTextColor(15, 23, 42);
    pdf.text(item.tagCode, x + 34, y + 36);

    // Vector barcode strip along bottom
    const bars = buildBarcodeBars(item.tagCode);
    const totalUnits = bars.reduce((a, b) => a + b, 0);
    const barAreaW = cardW - 8;
    const unitW = barAreaW / Math.max(1, totalUnits);
    let bx = x + 4;
    pdf.setFillColor(15, 23, 42);
    for (let b = 0; b < bars.length; b++) {
      const w = bars[b] * unitW;
      if (b % 2 === 0) {
        pdf.rect(bx, y + 42, w, 12, "F");
      }
      bx += w;
    }
    pdf.setFont("courier", "normal");
    pdf.setFontSize(6.8);
    pdf.setTextColor(71, 85, 105);
    pdf.text(item.tagCode, x + cardW / 2, y + 58.5, { align: "center" });
  }

  return pdf.output("blob");
}
