"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, QrCode, Search, ArrowRight } from "lucide-react";
import { useLiveContext } from "@/features/live/context";
import { errorText } from "@/lib/api/client";
import type { ScanResolveResult } from "@/lib/api/contracts";
import { StatusDotBadge } from "@/components/data/data-table";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { resolveScannedTag } from "./qr-service";

export function QuickScanModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const scope = useLiveContext();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ScanResolveResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraMsg, setCameraMsg] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
    setCameraMsg("");
  }

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  async function handleLookup(rawValue?: string) {
    const query = (rawValue ?? code).trim();
    if (!query || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const resolved = await resolveScannedTag(scope.companyId, query);
      setResult(resolved);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function startCameraScan() {
    setCameraMsg("");
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setCameraMsg(
        "Camera access is unavailable in this browser. Use a USB/Bluetooth barcode scanner or enter the tag code below.",
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (
              src: HTMLVideoElement,
            ) => Promise<Array<{ rawValue: string }>>;
          };
        }
      ).BarcodeDetector;
      if (!BarcodeDetectorCtor) {
        setCameraMsg(
          "Camera preview active. Native BarcodeDetector is not enabled in this browser — use USB/Bluetooth HID scan or type the tag code.",
        );
        return;
      }
      const detector = new BarcodeDetectorCtor({
        formats: ["qr_code", "code_128", "code_39"],
      });
      const interval = window.setInterval(async () => {
        if (!videoRef.current || !streamRef.current) {
          window.clearInterval(interval);
          return;
        }
        try {
          const detected = await detector.detect(videoRef.current);
          if (detected.length > 0 && detected[0].rawValue) {
            window.clearInterval(interval);
            streamRef.current?.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
            setCameraActive(false);
            setCode(detected[0].rawValue);
            void handleLookup(detected[0].rawValue);
          }
        } catch {
          // ignore single frame error
        }
      }, 500);
    } catch {
      setCameraMsg(
        "Camera permission denied or unavailable. Use a USB/Bluetooth HID scanner or enter the code manually.",
      );
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) stopCamera();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-lg rounded-2xl p-card">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="size-4 text-link" aria-hidden="true" />
            Scan Asset or OEM Spare Part QR / Barcode
          </DialogTitle>
          <DialogDescription>
            Scan with a USB/Bluetooth HID scanner (presses Enter automatically),
            use your device camera, or enter a DriveCore tag code (e.g.{" "}
            <code className="font-mono text-xs">
              DC-AST-1-16-HE-CAT320-25
            </code>{" "}
            or <code className="font-mono text-xs">HYD-FLT-320D</code>).
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleLookup();
          }}
          className="space-y-3"
        >
          <div className="flex gap-2">
            <Input
              aria-label="QR or Barcode tag code"
              autoFocus
              placeholder="Scan or enter DC-AST-..., DC-PRT-..., plate, or SKU"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Button type="submit" disabled={busy || !code.trim()} className="gap-1.5">
              <Search className="size-3.5" aria-hidden="true" />
              {busy ? "Scanning…" : "Resolve"}
            </Button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void startCameraScan()}
              className="gap-1.5"
            >
              <Camera className="size-3.5" aria-hidden="true" />
              {cameraActive ? "Camera active" : "Use device camera"}
            </Button>
            <span className="text-[11px] text-muted-foreground">
              HID keyboard wedge ready
            </span>
          </div>

          {cameraActive ? (
            <video
              ref={videoRef}
              muted
              playsInline
              className="h-44 w-full rounded-xl border bg-black object-cover"
            />
          ) : null}

          {cameraMsg ? (
            <p className="text-xs text-muted-foreground">{cameraMsg}</p>
          ) : null}
        </form>

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-danger bg-danger/10 p-3 text-xs text-danger-foreground"
          >
            {error}
          </div>
        ) : null}

        {result ? (
          <div className="space-y-3 rounded-xl border border-success/40 bg-success/10 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold uppercase text-success-foreground">
                {result.entity_type === "vehicle"
                  ? "Digital Asset Matched"
                  : "OEM Spare Part Matched"}
              </span>
              <StatusDotBadge tone="success">{result.status}</StatusDotBadge>
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">
                {result.title}
              </p>
              <p className="text-muted-foreground">{result.subtitle}</p>
              <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                Tag: {result.tag_code}
              </p>
            </div>
            {Object.keys(result.meta).length > 0 ? (
              <dl className="grid grid-cols-3 gap-2 rounded-lg border border-border/60 bg-surface p-2 font-mono text-[10px]">
                {Object.entries(result.meta).map(([k, v]) => (
                  <div key={k}>
                    <dt className="uppercase text-muted-foreground">
                      {k.replaceAll("_", " ")}
                    </dt>
                    <dd className="font-bold text-foreground">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                scope.navigate(result.href);
              }}
              className="w-full gap-1.5"
            >
              Open {result.entity_type === "vehicle" ? "Digital Asset File" : "Spare Part Record"}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
