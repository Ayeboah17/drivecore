import { jsPDF } from "jspdf";
import {
  formatMoneyMinor,
  type CommissionRun,
  type FixedAsset,
  type MaintenanceKpiScorecard,
} from "@/lib/api/contracts";
import type { LivePdfDocument } from "./live-pdf-modal";
import type { SopCertificateDoc } from "./sop-certificates";

const MARGIN_X = 14;
const PAGE_W = 210;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 182mm
const MAX_Y = 274;

type Rgb = readonly [number, number, number];

const C = {
  ink: [15, 23, 42] as Rgb, // slate-900
  muted: [100, 116, 139] as Rgb, // slate-500
  subtle: [71, 85, 105] as Rgb, // slate-600
  brand: [29, 78, 216] as Rgb, // blue-700
  cardBg: [248, 250, 252] as Rgb, // slate-50
  headBg: [241, 245, 249] as Rgb, // slate-100
  border: [226, 232, 240] as Rgb, // slate-200
  white: [255, 255, 255] as Rgb,
  passBg: [209, 250, 229] as Rgb, // emerald-100
  passInk: [6, 95, 70] as Rgb, // emerald-800
  failBg: [255, 228, 230] as Rgb, // rose-100
  failInk: [159, 18, 57] as Rgb, // rose-800
  warnBg: [254, 243, 199] as Rgb, // amber-100
  warnInk: [146, 64, 14] as Rgb, // amber-800
};

function sanitize(text: string | null | undefined): string {
  if (!text) return "";
  return String(text)
    .replaceAll("→", "->")
    .replaceAll("—", "-")
    .replaceAll("–", "-")
    .replaceAll("·", " | ")
    .replaceAll("°", " deg")
    .replace(/[^\x20-\x7E\n]/g, " ");
}

function fmtDate(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? sanitize(iso) : sanitize(d.toLocaleString());
}

function setRgb(pdf: jsPDF, kind: "text" | "fill" | "draw", rgb: Rgb) {
  if (kind === "text") pdf.setTextColor(rgb[0], rgb[1], rgb[2]);
  else if (kind === "fill") pdf.setFillColor(rgb[0], rgb[1], rgb[2]);
  else pdf.setDrawColor(rgb[0], rgb[1], rgb[2]);
}

function ensureSpace(pdf: jsPDF, y: number, neededMm: number): number {
  if (y + neededMm <= MAX_Y) return y;
  pdf.addPage();
  return 18;
}

function drawBadge(
  pdf: jsPDF,
  text: string,
  x: number,
  y: number,
  tone: "pass" | "fail" | "warn" | "neutral",
  align: "left" | "right" = "left",
): number {
  const label = sanitize(text).toUpperCase();
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  const tw = pdf.getTextWidth(label);
  const w = Math.max(14, tw + 5);
  const bx = align === "right" ? x - w : x;
  const bg =
    tone === "pass"
      ? C.passBg
      : tone === "fail"
        ? C.failBg
        : tone === "warn"
          ? C.warnBg
          : C.headBg;
  const ink =
    tone === "pass"
      ? C.passInk
      : tone === "fail"
        ? C.failInk
        : tone === "warn"
          ? C.warnInk
          : C.subtle;
  setRgb(pdf, "fill", bg);
  pdf.roundedRect(bx, y - 3.6, w, 5, 1.2, 1.2, "F");
  setRgb(pdf, "text", ink);
  pdf.text(label, bx + w / 2, y - 0.3, { align: "center" });
  return w;
}

function drawHeader(
  pdf: jsPDF,
  opts: {
    companyName: string;
    branchName?: string;
    category: string;
    title: string;
    statusText?: string;
    statusTone?: "pass" | "fail" | "warn" | "neutral";
    issuedAt?: string | null;
  },
): number {
  // Top brand accent bar
  setRgb(pdf, "fill", C.brand);
  pdf.rect(0, 0, PAGE_W, 3.2, "F");

  let y = 13;
  // Left: DriveCore logo mark + wordmark + company
  setRgb(pdf, "fill", C.brand);
  pdf.roundedRect(MARGIN_X, y - 4.5, 6.5, 6.5, 1.4, 1.4, "F");
  setRgb(pdf, "text", C.white);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("D", MARGIN_X + 3.25, y + 0.1, { align: "center" });

  setRgb(pdf, "text", C.ink);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text("DriveCore", MARGIN_X + 8.5, y);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  setRgb(pdf, "text", C.subtle);
  const companyLine = sanitize(
    `${opts.companyName}${opts.branchName ? ` · ${opts.branchName}` : ""}`,
  );
  pdf.text(companyLine, MARGIN_X, y + 5.5);

  // Right: Category, Title, Status badge & timestamp
  const rightX = PAGE_W - MARGIN_X;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  setRgb(pdf, "text", C.muted);
  pdf.text(sanitize(opts.category).toUpperCase(), rightX, y - 2.5, {
    align: "right",
  });

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11.5);
  setRgb(pdf, "text", C.ink);
  pdf.text(sanitize(opts.title), rightX, y + 2.5, { align: "right" });

  let metaY = y + 7.5;
  if (opts.statusText) {
    drawBadge(
      pdf,
      opts.statusText,
      rightX,
      metaY,
      opts.statusTone ?? "neutral",
      "right",
    );
    metaY += 4.5;
  }
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  setRgb(pdf, "text", C.muted);
  pdf.text(
    `Issued: ${opts.issuedAt ? fmtDate(opts.issuedAt) : fmtDate(new Date().toISOString())}`,
    rightX,
    metaY,
    { align: "right" },
  );

  y = Math.max(y + 11, metaY + 3.5);
  setRgb(pdf, "draw", C.border);
  pdf.setLineWidth(0.35);
  pdf.line(MARGIN_X, y, rightX, y);
  return y + 5;
}

function drawSectionHeading(pdf: jsPDF, y: number, title: string): number {
  y = ensureSpace(pdf, y, 10);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  setRgb(pdf, "text", C.subtle);
  pdf.text(sanitize(title).toUpperCase(), MARGIN_X, y);
  return y + 3.5;
}

function drawInfoGrid(
  pdf: jsPDF,
  y: number,
  cells: Array<{ label: string; value: string; sub?: string }>,
  cols = 2,
): number {
  const rows = Math.ceil(cells.length / cols);
  const colW = CONTENT_W / cols;
  const padX = 3.5;
  const rowHeights: number[] = [];

  for (let r = 0; r < rows; r++) {
    let maxH = 12;
    for (let c = 0; c < cols; c++) {
      const cell = cells[r * cols + c];
      if (!cell) continue;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9);
      const valLines = pdf.splitTextToSize(sanitize(cell.value), colW - padX * 2);
      let h = 5.5 + valLines.length * 4;
      if (cell.sub) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7.5);
        const subLines = pdf.splitTextToSize(sanitize(cell.sub), colW - padX * 2);
        h += subLines.length * 3.4 + 1;
      }
      maxH = Math.max(maxH, h + 3);
    }
    rowHeights.push(maxH);
  }

  const totalH = rowHeights.reduce((a, b) => a + b, 0) + 2;
  y = ensureSpace(pdf, y, totalH + 4);

  setRgb(pdf, "fill", C.cardBg);
  setRgb(pdf, "draw", C.border);
  pdf.setLineWidth(0.3);
  pdf.roundedRect(MARGIN_X, y, CONTENT_W, totalH, 2, 2, "FD");

  let curY = y + 4.5;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = cells[r * cols + c];
      if (!cell) continue;
      const cx = MARGIN_X + c * colW + padX;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      setRgb(pdf, "text", C.muted);
      pdf.text(sanitize(cell.label).toUpperCase(), cx, curY);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9);
      setRgb(pdf, "text", C.ink);
      const valLines = pdf.splitTextToSize(sanitize(cell.value), colW - padX * 2);
      pdf.text(valLines, cx, curY + 4);

      if (cell.sub) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7.5);
        setRgb(pdf, "text", C.subtle);
        const subLines = pdf.splitTextToSize(sanitize(cell.sub), colW - padX * 2);
        pdf.text(subLines, cx, curY + 4 + valLines.length * 4);
      }
    }
    curY += rowHeights[r];
  }

  return y + totalH + 5;
}

function drawTable(
  pdf: jsPDF,
  y: number,
  columns: Array<{ label: string; width: number; align?: "left" | "right" }>,
  rows: string[][],
): number {
  const drawHeaderRow = (startY: number) => {
    setRgb(pdf, "fill", C.headBg);
    setRgb(pdf, "draw", C.border);
    pdf.setLineWidth(0.25);
    pdf.rect(MARGIN_X, startY, CONTENT_W, 7, "FD");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    setRgb(pdf, "text", C.subtle);
    let x = MARGIN_X;
    for (const col of columns) {
      const tx = col.align === "right" ? x + col.width - 2.5 : x + 2.5;
      pdf.text(sanitize(col.label), tx, startY + 4.6, {
        align: col.align ?? "left",
      });
      x += col.width;
    }
    return startY + 7;
  };

  y = ensureSpace(pdf, y, 16);
  y = drawHeaderRow(y);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.2);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const wrapped = columns.map((col, idx) =>
      pdf.splitTextToSize(sanitize(row[idx] ?? ""), col.width - 5),
    );
    const maxLines = Math.max(1, ...wrapped.map((w) => w.length));
    const rowH = maxLines * 3.9 + 3.6;

    if (y + rowH > MAX_Y) {
      pdf.addPage();
      y = drawHeaderRow(18);
    }

    if (i % 2 === 1) {
      setRgb(pdf, "fill", C.cardBg);
      pdf.rect(MARGIN_X, y, CONTENT_W, rowH, "F");
    }
    setRgb(pdf, "draw", C.border);
    pdf.setLineWidth(0.2);
    pdf.rect(MARGIN_X, y, CONTENT_W, rowH, "S");

    let x = MARGIN_X;
    for (let idx = 0; idx < columns.length; idx++) {
      const col = columns[idx];
      const tx = col.align === "right" ? x + col.width - 2.5 : x + 2.5;
      pdf.setFont("helvetica", idx === 0 ? "bold" : "normal");
      setRgb(pdf, "text", idx === 0 ? C.ink : C.subtle);
      pdf.text(wrapped[idx], tx, y + 4.4, { align: col.align ?? "left" });
      x += col.width;
    }
    y += rowH;
  }

  return y + 5;
}

function drawSafeImage(
  pdf: jsPDF,
  dataUrl: string | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
): boolean {
  if (!dataUrl || typeof dataUrl !== "string") return false;
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,/i);
  if (!match) return false;
  const rawFmt = match[1].toUpperCase();
  const fmt = rawFmt === "JPG" ? "JPEG" : rawFmt;
  try {
    pdf.addImage(dataUrl, fmt, x, y, w, h, undefined, "FAST");
    return true;
  } catch {
    return false;
  }
}

function drawSignatureCards(
  pdf: jsPDF,
  y: number,
  signatures: Array<{
    roleLabel: string;
    signerName?: string | null;
    signedAt?: string | null;
    dataUrl?: string | null;
    placeholder?: string;
  }>,
): number {
  if (signatures.length === 0) return y;
  const cardH = 34;
  const gap = 4;
  const cols = signatures.length === 1 ? 1 : 2;
  const cardW = cols === 1 ? CONTENT_W : (CONTENT_W - gap) / 2;

  for (let i = 0; i < signatures.length; i += cols) {
    y = ensureSpace(pdf, y, cardH + 6);
    for (let c = 0; c < cols && i + c < signatures.length; c++) {
      const sig = signatures[i + c];
      const cx = MARGIN_X + c * (cardW + gap);
      setRgb(pdf, "fill", C.white);
      setRgb(pdf, "draw", C.border);
      pdf.setLineWidth(0.3);
      pdf.roundedRect(cx, y, cardW, cardH, 2, 2, "FD");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      setRgb(pdf, "text", C.muted);
      pdf.text(sanitize(sig.roleLabel).toUpperCase(), cx + 3, y + 4.8);

      // Inner white signature canvas box
      setRgb(pdf, "fill", C.white);
      setRgb(pdf, "draw", C.border);
      pdf.setLineWidth(0.2);
      pdf.roundedRect(cx + 3, y + 6.5, cardW - 6, 15, 1.2, 1.2, "FD");
      const drawn = drawSafeImage(
        pdf,
        sig.dataUrl,
        cx + 4.5,
        y + 7.2,
        cardW - 9,
        13.6,
      );
      if (!drawn) {
        // Clean wet-ink signature line ready for physical signing
        setRgb(pdf, "draw", C.subtle);
        pdf.setLineWidth(0.25);
        pdf.line(cx + 6, y + 18.5, cx + cardW - 6, y + 18.5);
      }

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.2);
      setRgb(pdf, "text", C.ink);
      pdf.text(
        sanitize(sig.signerName || "Name: ___________________________"),
        cx + 3,
        y + 26.2,
      );

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.2);
      setRgb(pdf, "text", C.muted);
      pdf.text(
        sig.signedAt
          ? `Signed ${fmtDate(sig.signedAt)}`
          : "Date: ________________",
        cx + 3,
        y + 30.6,
      );
    }
    y += cardH + 4;
  }
  return y;
}

function drawNotesBox(
  pdf: jsPDF,
  y: number,
  heading: string,
  text: string,
): number {
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  const lines = pdf.splitTextToSize(sanitize(text), CONTENT_W - 7);
  const boxH = Math.max(13, lines.length * 4 + 8.5);
  y = ensureSpace(pdf, y, boxH + 4);
  setRgb(pdf, "fill", C.cardBg);
  setRgb(pdf, "draw", C.border);
  pdf.setLineWidth(0.25);
  pdf.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 2, 2, "FD");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.2);
  setRgb(pdf, "text", C.muted);
  pdf.text(sanitize(heading).toUpperCase(), MARGIN_X + 3.5, y + 4.8);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  setRgb(pdf, "text", C.ink);
  pdf.text(lines, MARGIN_X + 3.5, y + 9.2);
  return y + boxH + 5;
}

function addPageFooters(pdf: jsPDF, companyName: string) {
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    setRgb(pdf, "draw", C.border);
    pdf.setLineWidth(0.25);
    pdf.line(MARGIN_X, 285, PAGE_W - MARGIN_X, 285);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    setRgb(pdf, "text", C.muted);
    pdf.text(
      sanitize(`DriveCore ERP · ${companyName} · Official Controlled Document`),
      MARGIN_X,
      290,
    );
    pdf.text(`Page ${p} of ${totalPages}`, PAGE_W - MARGIN_X, 290, {
      align: "right",
    });
  }
}

const STANDARD_TITLES: Record<LivePdfDocument["kind"], string> = {
  quotation: "Official Quotation",
  reservation: "Reservation Confirmation",
  rental: "Rental Agreement",
  invoice: "Tax Invoice",
};

export function buildStandardDocumentPdf(doc: LivePdfDocument): Blob {
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const title = `${STANDARD_TITLES[doc.kind]} #${doc.id}`;
  const statusTone =
    doc.status === "approved" ||
    doc.status === "confirmed" ||
    doc.status === "active" ||
    doc.status === "paid"
      ? "pass"
      : doc.status === "cancelled" ||
          doc.status === "rejected" ||
          doc.status === "void"
        ? "fail"
        : "neutral";

  let y = drawHeader(pdf, {
    companyName: doc.companyName,
    branchName: doc.branchName,
    category: "DriveCore Commercial Document",
    title,
    statusText: doc.status.replaceAll("_", " "),
    statusTone,
    issuedAt: doc.createdAt,
  });

  const infoCells: Array<{ label: string; value: string; sub?: string }> = [
    { label: "Customer", value: doc.customerName },
  ];
  if (doc.startsAt || doc.endsAt) {
    infoCells.push({
      label: "Rental Window",
      value: `${fmtDate(doc.startsAt)} -> ${fmtDate(doc.endsAt)}`,
      sub: doc.rentalDays
        ? `${doc.rentalDays} billing day${doc.rentalDays === 1 ? "" : "s"}`
        : undefined,
    });
  } else {
    infoCells.push({
      label: "Reference & Currency",
      value: `#${doc.id} (${doc.currency})`,
    });
  }
  y = drawInfoGrid(pdf, y, infoCells, 2);

  const hasAmounts = doc.lines.some((l) => l.amountMinor !== undefined);
  y = drawSectionHeading(pdf, y, "Line Items & Schedule");
  y = drawTable(
    pdf,
    y,
    hasAmounts
      ? [
          { label: "Item", width: 64 },
          { label: "Details", width: 82 },
          { label: "Amount", width: 36, align: "right" },
        ]
      : [
          { label: "Item", width: 70 },
          { label: "Details", width: 112 },
        ],
    doc.lines.map((line) =>
      hasAmounts
        ? [
            line.label,
            line.detail || "-",
            line.amountMinor !== undefined
              ? formatMoneyMinor(line.amountMinor, doc.currency)
              : "-",
          ]
        : [line.label, line.detail || "-"],
    ),
  );

  if (doc.pricing) {
    const boxW = 74;
    const boxX = PAGE_W - MARGIN_X - boxW;
    const boxH = 30;
    y = ensureSpace(pdf, y, boxH + 4);
    setRgb(pdf, "fill", C.cardBg);
    setRgb(pdf, "draw", C.border);
    pdf.setLineWidth(0.3);
    pdf.roundedRect(boxX, y, boxW, boxH, 2, 2, "FD");

    const rows: Array<[string, string, boolean]> = [
      ["Subtotal", formatMoneyMinor(doc.pricing.subtotalMinor, doc.currency), false],
      [
        `Discount${doc.pricing.discountPct ? ` (${doc.pricing.discountPct}%)` : ""}`,
        `-${formatMoneyMinor(doc.pricing.discountMinor, doc.currency)}`,
        false,
      ],
      [
        `VAT (${doc.pricing.vatRatePct}%)`,
        formatMoneyMinor(doc.pricing.vatMinor, doc.currency),
        false,
      ],
      ["Total", formatMoneyMinor(doc.pricing.totalMinor, doc.currency), true],
    ];
    let py = y + 6;
    for (const [label, value, isTotal] of rows) {
      if (isTotal) {
        setRgb(pdf, "draw", C.border);
        pdf.line(boxX + 3, py - 3.6, boxX + boxW - 3, py - 3.6);
        py += 1.2;
      }
      pdf.setFont("helvetica", isTotal ? "bold" : "normal");
      pdf.setFontSize(isTotal ? 10 : 8.5);
      setRgb(pdf, "text", isTotal ? C.ink : C.subtle);
      pdf.text(sanitize(label), boxX + 3.5, py);
      pdf.text(sanitize(value), boxX + boxW - 3.5, py, { align: "right" });
      py += 6;
    }
    y += boxH + 5;
  }

  if (doc.notes) {
    y = drawNotesBox(pdf, y, "Notes & Terms", doc.notes);
  }

  if (doc.signatures && doc.signatures.length > 0) {
    y = drawSectionHeading(pdf, y, "Executed Digital Signatures");
    drawSignatureCards(pdf, y, doc.signatures);
  }

  addPageFooters(pdf, doc.companyName);
  return pdf.output("blob");
}

export function buildCommissionSchedulePdf(params: {
  companyName: string;
  currency: string;
  run: CommissionRun;
}): Blob {
  const { companyName, currency, run } = params;
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  let y = drawHeader(pdf, {
    companyName,
    category: "SOP Certified Sales Commission Schedule",
    title: `Commission Run #${run.id} — ${run.period_label}`,
    statusText: run.status.replaceAll("_", " "),
    statusTone:
      run.status === "finalized" || run.status === "approved"
        ? "pass"
        : run.status === "rejected"
          ? "fail"
          : "warn",
    issuedAt: run.created_at,
  });

  y = drawInfoGrid(
    pdf,
    y,
    [
      { label: "Period & Quarter", value: `${run.period_label} (${run.quarter_label})` },
      {
        label: "Eligible Paid Revenue",
        value: formatMoneyMinor(run.total_eligible_revenue_minor, currency),
      },
      {
        label: "Base Commission + Quarterly Bonus",
        value: `${formatMoneyMinor(run.total_commission_minor, currency)} + ${formatMoneyMinor(run.total_bonus_minor, currency)}`,
      },
      {
        label: "Grand Total Payout",
        value: formatMoneyMinor(run.grand_total_minor, currency),
        sub: run.gl_journal_entry_id
          ? `GL Journal #${run.gl_journal_entry_id} (Dr 5000 / Cr 2000)`
          : "GL Accounts: Dr 5000 / Cr 2000",
      },
    ],
    2,
  );

  y = drawSectionHeading(pdf, y, "Itemized Cash-Basis Deal Commissions");
  y = drawTable(
    pdf,
    y,
    [
      { label: "Invoice / Asset", width: 42 },
      { label: "Ownership", width: 26 },
      { label: "Collected Net", width: 28, align: "right" },
      { label: "Finder", width: 28, align: "right" },
      { label: "Management", width: 28, align: "right" },
      { label: "Bonus / Total", width: 30, align: "right" },
    ],
    run.lines.map((l) => [
      `${l.invoice_number} · ${l.vehicle_registration}`,
      l.ownership_type === "third_party" ? "3rd-Party (10/10)" : "Owned (3/3)",
      formatMoneyMinor(l.collected_net_minor, currency),
      formatMoneyMinor(l.finder_amount_minor, currency),
      formatMoneyMinor(l.manager_amount_minor, currency),
      formatMoneyMinor(l.capped_total_minor + l.quarterly_bonus_minor, currency),
    ]),
  );

  y = drawSectionHeading(pdf, y, "Certification & General Manager Approval");
  drawInfoGrid(
    pdf,
    y,
    [
      {
        label: "Calculated & Certified By (Finance)",
        value: run.calculated_by_name ?? "Finance Manager",
        sub: fmtDate(run.created_at),
      },
      {
        label: "General Manager Approval",
        value:
          run.approval_steps.find((s) => s.status === "approved")?.approver_name ??
          (run.status === "approved" || run.status === "finalized"
            ? "General Manager Approved"
            : "___________________________"),
        sub: run.finalized_at
          ? `Finalized ${fmtDate(run.finalized_at)}`
          : "Signature & Date: _______________",
      },
    ],
    2,
  );

  addPageFooters(pdf, companyName);
  return pdf.output("blob");
}

export function buildExecutiveKpiPackPdf(params: {
  companyName: string;
  currency: string;
  reportTitle: string;
  sopDeadline: string;
  kpis: MaintenanceKpiScorecard;
}): Blob {
  const { companyName, currency, reportTitle, sopDeadline, kpis } = params;
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  let y = drawHeader(pdf, {
    companyName,
    category: `SOP Phase 8 Executive Report · ${sopDeadline}`,
    title: reportTitle,
    statusText: kpis.availability_pct >= 85 ? "On Target" : "Attention Needed",
    statusTone: kpis.availability_pct >= 85 ? "pass" : "warn",
  });

  y = drawSectionHeading(pdf, y, "Enterprise Maintenance KPI Scorecard (6 SOP Targets)");
  y = drawInfoGrid(
    pdf,
    y,
    [
      { label: "Fleet Physical Availability (Target >= 85%)", value: `${kpis.availability_pct}%` },
      { label: "Preventive Maint Compliance (Target >= 95%)", value: `${kpis.pmc_pct}%` },
      { label: "Mean Time Between Failures (Target >= 150h)", value: `${kpis.mtbf_hours} hrs` },
      { label: "Mean Time to Repair (Target <= 4h)", value: `${kpis.mttr_hours} hrs` },
      { label: "First-Pick Spares Availability (Target >= 95%)", value: `${kpis.first_pick_spares_pct}%` },
      { label: "90-Day Downtime Reduction (Target 40%)", value: `${kpis.downtime_reduction_pct}% · Mix ${kpis.scheduled_pct}/${kpis.unscheduled_pct}` },
    ],
    3,
  );

  y = drawSectionHeading(pdf, y, "Asset Maintenance Economics (% of RAV)");
  y = drawTable(
    pdf,
    y,
    [
      { label: "Asset", width: 52 },
      { label: "RAV", width: 32, align: "right" },
      { label: "Cum. Maint", width: 32, align: "right" },
      { label: "% of RAV", width: 24, align: "right" },
      { label: "Recommendation", width: 42 },
    ],
    kpis.asset_economics.map((a) => [
      `${a.registration} · ${a.make_model}`,
      formatMoneyMinor(a.replacement_value_minor, currency),
      formatMoneyMinor(a.cumulative_maintenance_minor, currency),
      `${a.maint_pct_of_rav}%`,
      a.recommend_replacement ? "REPLACE / DISPOSE" : "Retain & Maintain",
    ]),
  );

  if (kpis.dealer_scorecards.length > 0) {
    y = drawSectionHeading(pdf, y, "External Dealer Performance Scorecards");
    drawTable(
      pdf,
      y,
      [
        { label: "Authorized Dealer", width: 64 },
        { label: "Completed / Open", width: 34, align: "right" },
        { label: "Avg Turnaround", width: 30, align: "right" },
        { label: "SLA %", width: 22, align: "right" },
        { label: "Total Spend", width: 32, align: "right" },
      ],
      kpis.dealer_scorecards.map((d) => [
        d.dealer_name,
        `${d.completed_work_orders} / ${d.open_work_orders}`,
        `${d.avg_turnaround_hours} hrs`,
        `${d.sla_compliance_pct}%`,
        formatMoneyMinor(d.total_spend_minor, currency),
      ]),
    );
  }

  addPageFooters(pdf, companyName);
  return pdf.output("blob");
}

export function buildAssetDisposalCertificatePdf(params: {
  companyName: string;
  currency: string;
  asset: FixedAsset;
}): Blob {
  const { companyName, currency, asset } = params;
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  let y = drawHeader(pdf, {
    companyName,
    category: "SOP Phase 8 · Asset Lifecycle Governance",
    title: `Asset Disposal Certificate — ${asset.asset_code}`,
    statusText: asset.status === "disposed" ? "Disposed & GL Posted" : "Pending Board Clearance",
    statusTone: asset.status === "disposed" ? "pass" : "warn",
    issuedAt: asset.disposal_date,
  });

  y = drawInfoGrid(
    pdf,
    y,
    [
      { label: "Fixed Asset", value: `${asset.asset_code} — ${asset.name}`, sub: asset.vehicle_registration ?? asset.category },
      { label: "Disposal Method & Buyer", value: (asset.disposal_method ?? asset.disposal_type ?? "auction").replaceAll("_", " "), sub: asset.buyer_or_auction_house ?? "Authorized buyer / auction" },
      { label: "Acquisition Cost / Accum. Depr.", value: `${formatMoneyMinor(asset.acquisition_cost_minor, currency)} / ${formatMoneyMinor(asset.accumulated_depreciation_minor, currency)}` },
      { label: "NBV vs Proceeds (Gain / Loss)", value: `NBV ${formatMoneyMinor(asset.net_book_value_minor, currency)} -> ${formatMoneyMinor(asset.disposal_proceeds_minor ?? 0, currency)}`, sub: asset.disposal_gain_loss_minor !== null ? `Gain/Loss: ${formatMoneyMinor(asset.disposal_gain_loss_minor, currency)}` : undefined },
    ],
    2,
  );

  y = drawSectionHeading(pdf, y, "4-Stage Executive & Board Disposal Sign-Offs");
  drawTable(
    pdf,
    y,
    [
      { label: "Stage", width: 22 },
      { label: "Executive Role", width: 52 },
      { label: "Status", width: 30 },
      { label: "Approver", width: 46 },
      { label: "Decided At", width: 32 },
    ],
    (asset.disposal_approval_steps ?? []).map((s) => [
      `Stage ${s.step_order}`,
      s.role,
      s.status.toUpperCase(),
      s.approver_name ?? "-",
      s.decided_at ? fmtDate(s.decided_at) : "-",
    ]),
  );

  addPageFooters(pdf, companyName);
  return pdf.output("blob");
}

export function buildSopCertificatePdf(doc: SopCertificateDoc): Blob {
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

  if (doc.template === "lease_agreement") {
    const sigs = doc.rental.contract_signatures;
    let y = drawHeader(pdf, {
      companyName: doc.companyName,
      branchName: doc.branchName,
      category: "SOP Controlled Document · Phase 4",
      title: `Equipment Lease Agreement — Rental #${doc.rental.id}`,
      statusText: sigs ? "Executed & Signed" : "Lease Agreement",
      statusTone: sigs ? "pass" : "neutral",
      issuedAt: doc.rental.created_at,
    });

    y = drawInfoGrid(
      pdf,
      y,
      [
        { label: "Lessee / Customer", value: doc.customerName },
        {
          label: "Leased Asset",
          value: `${doc.vehicleRegistration} — ${doc.vehicleLabel}`,
        },
        {
          label: "Lease Period",
          value: `${fmtDate(doc.startsAt)} -> ${fmtDate(doc.endsAt)}`,
        },
        {
          label: "Security Deposit & Driver",
          value: `${formatMoneyMinor(doc.rental.security_deposit_minor ?? 0, doc.currency)} (${doc.rental.deposit_status ?? "held"})`,
          sub: `Assigned Driver: ${doc.driverName}`,
        },
      ],
      2,
    );

    y = drawNotesBox(
      pdf,
      y,
      "Standard Enterprise Lease Governance Covenants",
      "1. The Lessee accepts the asset subject to the 11-point pre-dispatch technical inspection and geotagged photographic record executed at handover.\n2. Operating hours, mileage allowances, fuel-to-fuel return standards, and unauthorized geofence/site deviations are reconciled upon return under DriveCore SOP Phase 7.\n3. Security deposit release is strictly subject to 4-stage departmental clearance (Operations, Maintenance, Credit Control, and General Manager).",
    );

    y = drawSectionHeading(pdf, y, "Phase 4 Lease Execution Signatures");
    drawSignatureCards(pdf, y, [
      {
        roleLabel: "Lessee / Customer Signature",
        signerName: sigs?.customer_name,
        signedAt: sigs?.customer_signed_at,
        dataUrl: sigs?.customer_signature_data_url,
      },
      {
        roleLabel: "Personal / Corporate Guarantor Signature",
        signerName: sigs?.guarantor_name,
        signedAt: sigs?.guarantor_signed_at,
        dataUrl: sigs?.guarantor_signature_data_url,
      },
    ]);

    addPageFooters(pdf, doc.companyName);
    return pdf.output("blob");
  }

  if (doc.template === "handover_certificate") {
    const insp = doc.inspection;
    const isHandover = insp.type === "handover";
    let y = drawHeader(pdf, {
      companyName: doc.companyName,
      branchName: doc.branchName,
      category: isHandover
        ? "SOP Controlled Document · Phase 5"
        : "SOP Controlled Document · Phase 7",
      title: `${isHandover ? "Asset Handover" : "Asset Return"} Certificate — Rental #${doc.rental.id}`,
      statusText: isHandover ? "Pre-Dispatch Verified" : "Return Inspected",
      statusTone: "pass",
      issuedAt: insp.created_at,
    });

    y = drawInfoGrid(
      pdf,
      y,
      [
        {
          label: "Asset",
          value: doc.vehicleRegistration,
          sub: doc.vehicleLabel,
        },
        {
          label: "Odometer / Operating Hours",
          value: `${insp.odometer.toLocaleString()} km · ${insp.engine_hours ?? 0} hrs`,
        },
        { label: "Fuel Level", value: `${insp.fuel_level_pct}%` },
        {
          label: "Inspected By",
          value: insp.inspected_by_name ?? insp.recorded_by_name ?? "Operations",
          sub: fmtDate(insp.created_at),
        },
      ],
      4,
    );

    // 11-point SOP technical checklist grid
    y = drawSectionHeading(pdf, y, "11-Point SOP Technical Checklist");
    const checklist: Array<[string, boolean]> = [
      ["Engine oil & coolant (Critical)", insp.engine_oil_coolant_ok],
      ["Hydraulics & hoses (Critical)", insp.hydraulics_hoses_ok],
      ["Battery & 24V system (Critical)", insp.electrical_24v_ok],
      ["Service & parking brakes (Critical)", insp.brakes_ok],
      ["Tyres / tracks (Critical)", insp.tyres_tracks_ok],
      ["Fire ext & first-aid (Critical)", insp.safety_gear_ok],
      ["GPS tracker functional", insp.gps_tracker_ok],
      ["Driver licence verified", insp.driver_licence_verified],
      ["Medical & HSE clearance", insp.driver_medical_hse_verified],
      ["Exterior body & glass", insp.exterior_ok],
      ["Interior cab & controls", insp.interior_ok],
    ];
    const colW = (CONTENT_W - 4) / 2;
    for (let i = 0; i < checklist.length; i += 2) {
      y = ensureSpace(pdf, y, 8.5);
      for (let c = 0; c < 2 && i + c < checklist.length; c++) {
        const [label, ok] = checklist[i + c];
        const cx = MARGIN_X + c * (colW + 4);
        setRgb(pdf, "fill", C.white);
        setRgb(pdf, "draw", C.border);
        pdf.setLineWidth(0.2);
        pdf.roundedRect(cx, y, colW, 7.2, 1.2, 1.2, "FD");
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        setRgb(pdf, "text", C.ink);
        pdf.text(sanitize(label), cx + 2.5, y + 4.7);
        drawBadge(
          pdf,
          ok ? "PASS" : "FAIL",
          cx + colW - 2,
          y + 5.1,
          ok ? "pass" : "fail",
          "right",
        );
      }
      y += 8.4;
    }
    y += 3;

    // 6-slot Geotagged Photo Evidence Manifest
    if (insp.photos && insp.photos.length > 0) {
      y = drawSectionHeading(
        pdf,
        y,
        `Geotagged & Timestamped Photo Manifest (${insp.photos.length}/6)`,
      );
      const pGap = 3;
      const pW = (CONTENT_W - pGap * 2) / 3;
      const pH = 29;
      for (let i = 0; i < insp.photos.length; i += 3) {
        y = ensureSpace(pdf, y, pH + 4);
        for (let c = 0; c < 3 && i + c < insp.photos.length; c++) {
          const photo = insp.photos[i + c];
          const px = MARGIN_X + c * (pW + pGap);
          setRgb(pdf, "fill", C.white);
          setRgb(pdf, "draw", C.border);
          pdf.setLineWidth(0.25);
          pdf.roundedRect(px, y, pW, pH, 1.5, 1.5, "FD");
          setRgb(pdf, "fill", C.cardBg);
          pdf.rect(px + 1.5, y + 1.5, pW - 3, 17, "F");
          const okImg = drawSafeImage(
            pdf,
            photo.data_url,
            px + 1.5,
            y + 1.5,
            pW - 3,
            17,
          );
          if (!okImg) {
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(7);
            setRgb(pdf, "text", C.muted);
            pdf.text("Photo captured", px + pW / 2, y + 10.5, {
              align: "center",
            });
          }
          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(7.5);
          setRgb(pdf, "text", C.ink);
          pdf.text(
            sanitize(photo.slot.replaceAll("_", " ").toUpperCase()),
            px + 2,
            y + 22.5,
          );
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(6.5);
          setRgb(pdf, "text", C.muted);
          const geo =
            photo.latitude !== null && photo.longitude !== null
              ? ` (${photo.latitude}, ${photo.longitude})`
              : "";
          pdf.text(
            sanitize(`${fmtDate(photo.captured_at)}${geo}`).slice(0, 38),
            px + 2,
            y + 26.5,
          );
        }
        y += pH + 3;
      }
      y += 2;
    }

    y = drawNotesBox(
      pdf,
      y,
      "Condition / Damage Notes",
      insp.damage_notes || "No defects noted.",
    );

    y = drawSectionHeading(pdf, y, "Customer Acknowledgement Signature");
    y = drawSignatureCards(pdf, y, [
      {
        roleLabel: isHandover
          ? "Customer Handover Acknowledgement"
          : "Customer Return Acknowledgement",
        signerName: insp.customer_acknowledged_by ?? doc.customerName,
        signedAt: insp.created_at,
        dataUrl: insp.signature_data_url,
      },
    ]);

    addPageFooters(pdf, doc.companyName);
    return pdf.output("blob");
  }

  if (doc.template === "rts_certificate") {
    const wo = doc.workOrder;
    const rts = wo.rts_certificate;
    let y = drawHeader(pdf, {
      companyName: doc.companyName,
      branchName: doc.branchName,
      category: "SOP §4B Step 7 · Controlled Release",
      title: `Return-to-Service Certificate — WO #${wo.id}`,
      statusText: rts ? "Certified & Released" : "Release Form",
      statusTone: rts ? "pass" : "neutral",
      issuedAt: rts?.signed_at ?? wo.completed_at,
    });

    y = drawInfoGrid(
      pdf,
      y,
      [
        {
          label: "Asset Released",
          value: doc.vehicleRegistration,
          sub: doc.vehicleLabel,
        },
        {
          label: "Work Order & Route",
          value: `WO #${wo.id} · ${wo.title}`,
          sub:
            wo.maintenance_route === "external_dealer"
              ? `External Dealer (${wo.dealer_name ?? "OEM"})`
              : "Internal Workshop",
        },
        {
          label: "LOTO Safety Isolation",
          value: wo.loto_tag_number ?? "LOTO Verified",
          sub: `By ${wo.loto_verified_by ?? "Lead Mechanic"}`,
        },
      ],
      3,
    );

    y = drawSectionHeading(pdf, y, "Post-Repair Technical Validation Checks");
    const checks: Array<[string, boolean]> = [
      ["Hydraulic Pressure Test", Boolean(rts?.hydraulic_pressure_test_passed)],
      ["24V Electrical Load Test", Boolean(rts?.electrical_load_test_passed)],
      ["Safety Systems Validation", Boolean(rts?.safety_validation_passed)],
    ];
    const cGap = 3;
    const cW = (CONTENT_W - cGap * 2) / 3;
    y = ensureSpace(pdf, y, 16);
    for (let i = 0; i < checks.length; i++) {
      const [label, ok] = checks[i];
      const cx = MARGIN_X + i * (cW + cGap);
      setRgb(pdf, "fill", C.cardBg);
      setRgb(pdf, "draw", C.border);
      pdf.roundedRect(cx, y, cW, 14, 1.5, 1.5, "FD");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      setRgb(pdf, "text", C.ink);
      pdf.text(sanitize(label), cx + 3, y + 5.5);
      drawBadge(pdf, ok ? "PASSED" : "NOT RECORDED", cx + 3, y + 11.8, ok ? "pass" : "neutral");
    }
    y += 19;

    y = drawNotesBox(
      pdf,
      y,
      "Release Remarks",
      rts?.notes ||
        wo.completion_notes ||
        "Asset certified safe and returned to operational fleet availability.",
    );

    y = drawSectionHeading(pdf, y, "Distinct Dual Technical Sign-Offs");
    y = drawInfoGrid(
      pdf,
      y,
      [
        {
          label: "Maintenance Planner Sign-Off",
          value: rts?.planner_signed_by ?? "-",
          sub: `Certified ${fmtDate(rts?.signed_at ?? wo.completed_at)}`,
        },
        {
          label: "Maintenance Manager Sign-Off",
          value: rts?.manager_signed_by ?? "-",
          sub: `Certified ${fmtDate(rts?.signed_at ?? wo.completed_at)}`,
        },
      ],
      2,
    );

    addPageFooters(pdf, doc.companyName);
    return pdf.output("blob");
  }

  // Workshop Maintenance Job Card
  const wo = doc.workOrder;
  let y = drawHeader(pdf, {
    companyName: doc.companyName,
    branchName: doc.branchName,
    category: "SOP Phase 6 · Workshop Execution",
    title: `Workshop Maintenance Job Card — WO #${wo.id}`,
    statusText: wo.status.replaceAll("_", " "),
    statusTone:
      wo.status === "completed"
        ? "pass"
        : wo.status === "cancelled"
          ? "fail"
          : "warn",
    issuedAt: wo.created_at,
  });

  y = drawInfoGrid(
    pdf,
    y,
    [
      {
        label: "Asset",
        value: doc.vehicleRegistration,
        sub: doc.vehicleLabel,
      },
      {
        label: "Route & SLA Tier",
        value:
          wo.maintenance_route === "external_dealer"
            ? `External Dealer (${wo.dealer_name ?? "OEM"})`
            : "Internal Workshop",
        sub: `SLA: ${wo.sla_tier ?? "Standard"} · Due ${fmtDate(wo.due_at)}`,
      },
      {
        label: "LOTO Safety Box",
        value: wo.loto_verified
          ? `LOCKED (${wo.loto_tag_number ?? "Verified"})`
          : "Verify before start",
        sub: wo.loto_verified_by ?? "Lockout / Tagout isolation",
      },
    ],
    3,
  );

  y = drawNotesBox(
    pdf,
    y,
    "Job Scope & Fault Description",
    `${wo.title}\n${wo.notes || "Standard preventive/corrective workshop scope."}`,
  );

  y = drawSectionHeading(pdf, y, "OEM Spare Parts & Consumables Issued");
  const itemRows =
    (wo.items ?? []).length > 0
      ? (wo.items ?? []).map((item) => [
          item.sku ?? "-",
          item.name,
          String(item.quantity),
          formatMoneyMinor(item.unit_cost_minor, doc.currency),
          formatMoneyMinor(item.line_total_minor, doc.currency),
        ])
      : [["-", "No OEM spare parts issued yet.", "-", "-", "-"]];

  y = drawTable(
    pdf,
    y,
    [
      { label: "SKU", width: 32 },
      { label: "Part Description", width: 74 },
      { label: "Qty", width: 16, align: "right" },
      { label: "Unit Cost", width: 30, align: "right" },
      { label: "Line Total", width: 30, align: "right" },
    ],
    itemRows,
  );

  const totalCost =
    wo.total_cost_minor || wo.labour_cost_minor + wo.parts_cost_minor;
  drawInfoGrid(
    pdf,
    y,
    [
      {
        label: "Labour Cost",
        value: formatMoneyMinor(wo.labour_cost_minor, doc.currency),
      },
      {
        label: "OEM Parts Cost",
        value: formatMoneyMinor(wo.parts_cost_minor, doc.currency),
      },
      {
        label: "Total Job Cost",
        value: formatMoneyMinor(totalCost, doc.currency),
      },
    ],
    3,
  );

  addPageFooters(pdf, doc.companyName);
  return pdf.output("blob");
}
