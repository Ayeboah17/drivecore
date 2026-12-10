"use client";

import { useEffect, useState } from "react";
import { Download, Printer, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  buildBarcodeBars,
  buildQrStickerSheetPdf,
  generateQrDataUrl,
  type PrintableTagItem,
} from "./qr-service";

export function TagLabelModal({
  companyName,
  item,
  onClose,
}: {
  companyName: string;
  item: PrintableTagItem | null;
  onClose: () => void;
}) {
  const [qrUrl, setQrUrl] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!item) return;
    void generateQrDataUrl(item.tagCode).then((url) => {
      if (alive) setQrUrl(url);
    });
    return () => {
      alive = false;
    };
  }, [item]);

  if (!item) return null;

  const bars = buildBarcodeBars(item.tagCode);
  const totalUnits = bars.reduce((a, b) => a + b, 0);

  async function handleDownloadStickerPdf() {
    if (!item || busy) return;
    setBusy(true);
    try {
      const blob = await buildQrStickerSheetPdf({
        companyName,
        items: [item],
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `drivecore-tag-${item.tagCode.toLowerCase()}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={Boolean(item)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-2xl p-card">
        <DialogHeader className="print:hidden">
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="size-4 text-link" aria-hidden="true" />
            Printable QR &amp; Barcode Tag
          </DialogTitle>
          <DialogDescription>
            Adhesive yard / workshop tag for rapid camera or USB/Bluetooth HID
            scanning.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 rounded-xl border border-slate-300 bg-white p-4 text-slate-900 shadow-xs">
          <div className="flex items-center justify-between rounded-lg bg-slate-900 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white">
            <span>DriveCore ERP</span>
            <span>{item.kindLabel}</span>
          </div>
          <div className="flex items-center gap-4">
            {qrUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={qrUrl}
                alt={`QR code for ${item.tagCode}`}
                className="size-24 shrink-0 rounded border border-slate-200 p-1"
              />
            ) : (
              <div className="size-24 shrink-0 rounded border border-slate-200 bg-slate-50" />
            )}
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-extrabold">{item.title}</p>
              <p className="text-xs text-slate-600">{item.subtitle}</p>
              <p className="break-all font-mono text-[11px] font-bold text-slate-900">
                {item.tagCode}
              </p>
            </div>
          </div>
          <div className="border-t border-slate-200 pt-2">
            <svg
              viewBox={`0 0 ${totalUnits} 28`}
              preserveAspectRatio="none"
              className="h-10 w-full"
              role="img"
              aria-label={`Barcode for ${item.tagCode}`}
            >
              {bars
                .reduce<{ rects: Array<{ x: number; w: number; idx: number }>; offset: number }>(
                  (acc, w, idx) => {
                    if (idx % 2 === 0) {
                      acc.rects.push({ x: acc.offset, w, idx });
                    }
                    acc.offset += w;
                    return acc;
                  },
                  { rects: [], offset: 0 },
                )
                .rects.map((r) => (
                  <rect
                    key={r.idx}
                    x={r.x}
                    y={0}
                    width={r.w}
                    height={28}
                    fill="#0f172a"
                  />
                ))}
            </svg>
            <p className="mt-1 text-center font-mono text-[10px] text-slate-600">
              {item.tagCode}
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2 print:hidden">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => window.print()}
            className="gap-1.5"
          >
            <Printer className="size-3.5" aria-hidden="true" />
            Print
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => void handleDownloadStickerPdf()}
            className="gap-1.5"
          >
            <Download className="size-3.5" aria-hidden="true" />
            {busy ? "Generating…" : "Download Sticker PDF"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
