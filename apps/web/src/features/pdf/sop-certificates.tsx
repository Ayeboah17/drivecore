"use client";

import { useState } from "react";
import { Download, Printer, ShieldCheck } from "lucide-react";
import { DriveCoreLogo } from "@/components/brand/drivecore-mark";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatMoneyMinor,
  type Rental,
  type VehicleInspection,
  type WorkOrder,
} from "@/lib/api/contracts";
import { buildSopCertificatePdf } from "./styled-pdf-builder";

export type SopCertificateDoc =
  | {
      template: "lease_agreement";
      companyName: string;
      branchName?: string;
      currency: string;
      customerName: string;
      vehicleRegistration: string;
      vehicleLabel: string;
      driverName: string;
      startsAt?: string | null;
      endsAt?: string | null;
      rental: Rental;
    }
  | {
      template: "handover_certificate";
      companyName: string;
      branchName?: string;
      customerName: string;
      vehicleRegistration: string;
      vehicleLabel: string;
      rental: Rental;
      inspection: VehicleInspection;
    }
  | {
      template: "rts_certificate";
      companyName: string;
      branchName?: string;
      vehicleRegistration: string;
      vehicleLabel: string;
      workOrder: WorkOrder;
    }
  | {
      template: "job_card";
      companyName: string;
      branchName?: string;
      currency: string;
      vehicleRegistration: string;
      vehicleLabel: string;
      workOrder: WorkOrder;
    };

function fmtTs(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

function certificateTitle(doc: SopCertificateDoc): string {
  switch (doc.template) {
    case "lease_agreement":
      return `Equipment Lease Agreement — Rental #${doc.rental.id}`;
    case "handover_certificate":
      return `${doc.inspection.type === "handover" ? "Asset Handover" : "Asset Return"} Certificate — Rental #${doc.rental.id}`;
    case "rts_certificate":
      return `Return-to-Service Certificate — WO #${doc.workOrder.id}`;
    case "job_card":
      return `Workshop Maintenance Job Card — WO #${doc.workOrder.id}`;
  }
}

export function SopCertificateModal({
  doc,
  onClose,
}: {
  doc: SopCertificateDoc | null;
  onClose: () => void;
}) {
  const [statusMessage, setStatusMessage] = useState("");
  if (!doc) return null;

  const title = certificateTitle(doc);

  function handleDownloadPdf() {
    if (!doc) return;
    const blob = buildSopCertificatePdf(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const suffix =
      doc.template === "lease_agreement" ||
      doc.template === "handover_certificate"
        ? `rental-${doc.rental.id}`
        : `wo-${doc.workOrder.id}`;
    a.download = `drivecore-${doc.template}-${suffix}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatusMessage("PDF certificate downloaded.");
  }

  function handlePrint() {
    window.print();
    setStatusMessage("Print dialog opened.");
  }

  return (
    <Dialog
      open={Boolean(doc)}
      onOpenChange={(open) => {
        if (!open) {
          setStatusMessage("");
          onClose();
        }
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl p-card sm:max-w-3xl">
        <DialogHeader className="print:hidden">
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-link" aria-hidden="true" />
            {title}
          </DialogTitle>
          <DialogDescription>
            DriveCore 360° Enterprise SOP controlled document template. Print
            directly or download as PDF.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
          {statusMessage ? (
            <span
              role="status"
              className="mr-auto text-xs font-medium text-success-foreground"
            >
              {statusMessage}
            </span>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleDownloadPdf}
            className="gap-1.5"
          >
            <Download className="size-3.5" aria-hidden="true" />
            Download PDF
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handlePrint}
            className="gap-1.5"
          >
            <Printer className="size-3.5" aria-hidden="true" />
            Print template
          </Button>
        </div>

        {/* Printable A4 Sheet Container */}
        <article
          aria-label={title}
          className="space-y-5 rounded-xl border border-border bg-white p-6 text-slate-900 shadow-xs"
        >
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="space-y-1">
              <DriveCoreLogo />
              <p className="text-xs font-semibold text-slate-700">
                {doc.companyName}
                {doc.branchName ? ` · ${doc.branchName}` : ""}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                SOP Controlled Document
              </p>
              <h3 className="text-base font-extrabold text-slate-900">
                {title}
              </h3>
              <p className="font-mono text-[11px] text-slate-500">
                Printed {new Date().toLocaleString()}
              </p>
            </div>
          </header>

          {doc.template === "lease_agreement" ? (
            <div className="space-y-4 text-xs">
              <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Lessee / Customer
                  </p>
                  <p className="mt-0.5 font-bold">{doc.customerName}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Leased Asset
                  </p>
                  <p className="mt-0.5 font-bold">
                    {doc.vehicleRegistration} — {doc.vehicleLabel}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Lease Period
                  </p>
                  <p className="mt-0.5 font-mono">
                    {fmtTs(doc.startsAt)} → {fmtTs(doc.endsAt)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Security Deposit &amp; Driver
                  </p>
                  <p className="mt-0.5 font-mono">
                    {formatMoneyMinor(
                      doc.rental.security_deposit_minor ?? 0,
                      doc.currency,
                    )}{" "}
                    ({doc.rental.deposit_status ?? "held"}) · {doc.driverName}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 text-[11px] leading-relaxed text-slate-700">
                <p className="font-bold uppercase tracking-wide text-slate-900">
                  Standard Enterprise Lease Governance Covenants
                </p>
                <p>
                  1. The Lessee accepts the asset subject to the 11-point
                  pre-dispatch technical inspection and geotagged photographic
                  record executed at handover.
                </p>
                <p>
                  2. Operating hours, mileage allowances, fuel-to-fuel return
                  standards, and unauthorized geofence/site deviations are
                  reconciled upon return under DriveCore SOP Phase 7.
                </p>
                <p>
                  3. Security deposit release is strictly subject to 4-stage
                  departmental clearance (Operations, Maintenance, Credit
                  Control, and General Manager).
                </p>
              </div>

              <div className="grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Lessee / Customer E-Signature
                  </p>
                  {doc.rental.contract_signatures?.customer_signature_data_url ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={
                          doc.rental.contract_signatures
                            .customer_signature_data_url
                        }
                        alt="Customer lease signature"
                        className="h-16 w-full rounded border border-slate-100 bg-white object-contain"
                      />
                      <p className="font-semibold">
                        {doc.rental.contract_signatures.customer_name}
                      </p>
                      <p className="font-mono text-[10px] text-slate-500">
                        Signed{" "}
                        {fmtTs(
                          doc.rental.contract_signatures.customer_signed_at,
                        )}
                      </p>
                    </>
                  ) : (
                    <div className="flex h-14 items-end px-2 pb-2">
                      <div className="w-full border-b border-slate-400" />
                    </div>
                  )}
                </div>
                <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Personal / Corporate Guarantor E-Signature
                  </p>
                  {doc.rental.contract_signatures
                    ?.guarantor_signature_data_url ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={
                          doc.rental.contract_signatures
                            .guarantor_signature_data_url
                        }
                        alt="Guarantor lease signature"
                        className="h-16 w-full rounded border border-slate-100 bg-white object-contain"
                      />
                      <p className="font-semibold">
                        {doc.rental.contract_signatures.guarantor_name}
                      </p>
                      <p className="font-mono text-[10px] text-slate-500">
                        Signed{" "}
                        {fmtTs(
                          doc.rental.contract_signatures.guarantor_signed_at,
                        )}
                      </p>
                    </>
                  ) : (
                    <div className="flex h-14 items-end px-2 pb-2">
                      <div className="w-full border-b border-slate-400" />
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {doc.template === "handover_certificate" ? (
            <div className="space-y-4 text-xs">
              <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Asset
                  </p>
                  <p className="mt-0.5 font-bold">
                    {doc.vehicleRegistration}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {doc.vehicleLabel}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Odometer / Hours
                  </p>
                  <p className="mt-0.5 font-mono font-bold">
                    {doc.inspection.odometer.toLocaleString()} km ·{" "}
                    {doc.inspection.engine_hours ?? 0} hrs
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Fuel Level
                  </p>
                  <p className="mt-0.5 font-mono font-bold">
                    {doc.inspection.fuel_level_pct}%
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Inspected By
                  </p>
                  <p className="mt-0.5 font-semibold">
                    {doc.inspection.inspected_by_name ??
                      doc.inspection.recorded_by_name ??
                      "Operations"}
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">
                    {fmtTs(doc.inspection.created_at)}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-2 font-bold uppercase tracking-wide text-slate-800">
                  11-Point SOP Technical Checklist
                </p>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {(
                    [
                      ["Engine oil & coolant (Critical)", doc.inspection.engine_oil_coolant_ok],
                      ["Hydraulics & hoses (Critical)", doc.inspection.hydraulics_hoses_ok],
                      ["Battery & 24V system (Critical)", doc.inspection.electrical_24v_ok],
                      ["Service & parking brakes (Critical)", doc.inspection.brakes_ok],
                      ["Tyres / tracks (Critical)", doc.inspection.tyres_tracks_ok],
                      ["Fire ext & first-aid (Critical)", doc.inspection.safety_gear_ok],
                      ["GPS tracker functional", doc.inspection.gps_tracker_ok],
                      ["Driver licence verified", doc.inspection.driver_licence_verified],
                      ["Medical & HSE clearance", doc.inspection.driver_medical_hse_verified],
                      ["Exterior body & glass", doc.inspection.exterior_ok],
                      ["Interior cab & controls", doc.inspection.interior_ok],
                    ] as const
                  ).map(([label, ok]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between rounded border border-slate-200 px-2 py-1"
                    >
                      <span className="truncate pr-1 text-[11px]">{label}</span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          ok
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {ok ? "PASS" : "FAIL"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {doc.inspection.photos && doc.inspection.photos.length > 0 ? (
                <div>
                  <p className="mb-2 font-bold uppercase tracking-wide text-slate-800">
                    Geotagged &amp; Timestamped Photo Manifest (
                    {doc.inspection.photos.length}/6)
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {doc.inspection.photos.map((photo) => (
                      <div
                        key={photo.slot}
                        className="rounded border border-slate-200 p-1.5"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.data_url ?? ""}
                          alt={photo.slot}
                          className="h-14 w-full rounded object-cover"
                        />
                        <p className="mt-1 font-semibold uppercase text-[10px]">
                          {photo.slot.replace("_", " ")}
                        </p>
                        <p className="font-mono text-[9px] text-slate-500">
                          {fmtTs(photo.captured_at)}
                          {photo.latitude !== null && photo.longitude !== null
                            ? ` (${photo.latitude}, ${photo.longitude})`
                            : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="grid gap-4 border-t border-slate-200 pt-3 sm:grid-cols-2">
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Condition / Damage Notes
                  </p>
                  <p className="mt-1 text-slate-700">
                    {doc.inspection.damage_notes || "No defects noted."}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Customer Acknowledgement Signature
                  </p>
                  {doc.inspection.signature_data_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={doc.inspection.signature_data_url}
                      alt="Customer inspection signature"
                      className="mt-1 h-14 w-full object-contain"
                    />
                  ) : null}
                  <p className="mt-1 font-semibold">
                    {doc.inspection.customer_acknowledged_by ?? doc.customerName}
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {doc.template === "rts_certificate" ? (
            <div className="space-y-4 text-xs">
              <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Asset Released
                  </p>
                  <p className="mt-0.5 font-bold">
                    {doc.vehicleRegistration}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {doc.vehicleLabel}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Work Order &amp; Route
                  </p>
                  <p className="mt-0.5 font-bold">
                    WO #{doc.workOrder.id} · {doc.workOrder.title}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {doc.workOrder.maintenance_route === "external_dealer"
                      ? `External Dealer (${doc.workOrder.dealer_name ?? "OEM"})`
                      : "Internal Workshop"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    LOTO Safety Isolation
                  </p>
                  <p className="mt-0.5 font-mono font-bold">
                    {doc.workOrder.loto_tag_number ?? "LOTO Verified"}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    By {doc.workOrder.loto_verified_by ?? "Lead Mechanic"}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-bold uppercase tracking-wide text-slate-800">
                  SOP §4B Step 7 · Post-Repair Technical Validation
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(
                    [
                      [
                        "Hydraulic Pressure Test",
                        doc.workOrder.rts_certificate
                          ?.hydraulic_pressure_test_passed,
                      ],
                      [
                        "24V Electrical Load Test",
                        doc.workOrder.rts_certificate
                          ?.electrical_load_test_passed,
                      ],
                      [
                        "Safety Systems Validation",
                        doc.workOrder.rts_certificate?.safety_validation_passed,
                      ],
                    ] as const
                  ).map(([label, ok]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <span className="font-medium">{label}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          ok
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {ok ? "PASSED" : "NOT RECORDED"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  Release Remarks
                </p>
                <p className="mt-1 text-slate-700">
                  {doc.workOrder.rts_certificate?.notes ||
                    doc.workOrder.completion_notes ||
                    "Asset certified safe and returned to operational fleet availability."}
                </p>
              </div>

              <div className="grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Maintenance Planner Sign-Off
                  </p>
                  <p className="mt-2 font-bold">
                    {doc.workOrder.rts_certificate?.planner_signed_by ?? "—"}
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">
                    Certified{" "}
                    {fmtTs(
                      doc.workOrder.rts_certificate?.signed_at ??
                        doc.workOrder.completed_at,
                    )}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Maintenance Manager Sign-Off
                  </p>
                  <p className="mt-2 font-bold">
                    {doc.workOrder.rts_certificate?.manager_signed_by ?? "—"}
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">
                    Certified{" "}
                    {fmtTs(
                      doc.workOrder.rts_certificate?.signed_at ??
                        doc.workOrder.completed_at,
                    )}
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {doc.template === "job_card" ? (
            <div className="space-y-4 text-xs">
              <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Asset
                  </p>
                  <p className="mt-0.5 font-bold">
                    {doc.vehicleRegistration}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {doc.vehicleLabel}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Route &amp; SLA Tier
                  </p>
                  <p className="mt-0.5 font-bold">
                    {doc.workOrder.maintenance_route === "external_dealer"
                      ? `External Dealer (${doc.workOrder.dealer_name ?? "OEM"})`
                      : "Internal Workshop"}
                  </p>
                  <p className="font-mono text-[11px] text-slate-600">
                    {doc.workOrder.sla_tier ?? "Standard"} · Status:{" "}
                    {doc.workOrder.status}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    LOTO Safety Box
                  </p>
                  <p className="mt-0.5 font-mono font-bold">
                    {doc.workOrder.loto_verified
                      ? `LOCKED (${doc.workOrder.loto_tag_number ?? "Verified"})`
                      : "Verify before start"}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {doc.workOrder.loto_verified_by ?? "Verify before work"}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  Job Scope &amp; Fault Description
                </p>
                <p className="mt-1 font-semibold">{doc.workOrder.title}</p>
                <p className="mt-0.5 text-slate-700">
                  {doc.workOrder.notes || "Standard preventive/corrective scope."}
                </p>
              </div>

              <div>
                <p className="mb-1.5 font-bold uppercase tracking-wide text-slate-800">
                  OEM Spare Parts &amp; Consumables Issued
                </p>
                <table className="w-full border-collapse border border-slate-200 text-left text-[11px]">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="border border-slate-200 px-2 py-1">SKU</th>
                      <th className="border border-slate-200 px-2 py-1">Part</th>
                      <th className="border border-slate-200 px-2 py-1 text-right">
                        Qty
                      </th>
                      <th className="border border-slate-200 px-2 py-1 text-right">
                        Unit Cost
                      </th>
                      <th className="border border-slate-200 px-2 py-1 text-right">
                        Line Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(doc.workOrder.items ?? []).length > 0 ? (
                      (doc.workOrder.items ?? []).map((item) => (
                        <tr key={item.id}>
                          <td className="border border-slate-200 px-2 py-1 font-mono">
                            {item.sku ?? "—"}
                          </td>
                          <td className="border border-slate-200 px-2 py-1">
                            {item.name}
                          </td>
                          <td className="border border-slate-200 px-2 py-1 text-right font-mono">
                            {item.quantity}
                          </td>
                          <td className="border border-slate-200 px-2 py-1 text-right font-mono">
                            {formatMoneyMinor(item.unit_cost_minor, doc.currency)}
                          </td>
                          <td className="border border-slate-200 px-2 py-1 text-right font-mono font-semibold">
                            {formatMoneyMinor(
                              item.line_total_minor,
                              doc.currency,
                            )}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={5}
                          className="border border-slate-200 px-2 py-2 text-center text-slate-500"
                        >
                          No OEM spare parts issued yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Labour Cost
                  </p>
                  <p className="font-mono text-sm font-bold">
                    {formatMoneyMinor(
                      doc.workOrder.labour_cost_minor,
                      doc.currency,
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    OEM Parts Cost
                  </p>
                  <p className="font-mono text-sm font-bold">
                    {formatMoneyMinor(
                      doc.workOrder.parts_cost_minor,
                      doc.currency,
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                    Total Job Cost
                  </p>
                  <p className="font-mono text-sm font-bold">
                    {formatMoneyMinor(
                      doc.workOrder.total_cost_minor,
                      doc.currency,
                    )}
                  </p>
                </div>
              </div>
            </div>
          ) : null}
        </article>
      </DialogContent>
    </Dialog>
  );
}
