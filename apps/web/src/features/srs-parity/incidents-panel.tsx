"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Plus,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { useLiveContext } from "@/features/live/context";
import { listRecords } from "@/features/records/service";
import {
  createIncident,
  createWorkOrderFromIncident,
  listIncidents,
  submitIncidentRca,
  updateIncident,
} from "./service";
import { ApiError, errorText } from "@/lib/api/client";
import {
  evaluateIncidentSla,
  formatMoneyMinor,
  incidentSeverities,
  incidentTypes,
  parseMajorToMinor,
  slaTierSpecs,
  slaTiers,
  type IncidentSeverity,
  type IncidentType,
  type SlaTier,
  type Vehicle,
  type VehicleIncident,
} from "@/lib/api/contracts";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableFrame,
  DataTableHead,
  DataTableHeaderCell,
  DataTableRow,
  DataTableSkeleton,
  PlateTag,
  StatusDotBadge,
} from "@/components/data/data-table";
import { StatePanel } from "@/components/layout/state-panel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DriveCoreDateField } from "@/components/ui/drivecore-calendar";
import { DriveCoreSelect } from "@/components/ui/drivecore-select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function IncidentsPanel({
  canManage,
  onWorkOrderCreated,
}: {
  canManage: boolean;
  onWorkOrderCreated?: (msg: string) => void;
}) {
  const scope = useLiveContext();
  const client = useQueryClient();
  const currency = scope.company?.currency || "GHC";
  const branchId = scope.branch !== "all" ? scope.branch : undefined;

  const [createOpen, setCreateOpen] = useState(false);
  const [vehicleId, setVehicleId] = useState("");
  const [incType, setIncType] = useState<IncidentType>("breakdown");
  const [severity, setSeverity] = useState<IncidentSeverity>("major");
  const [slaTier, setSlaTier] = useState<SlaTier>("tier_1_critical");
  const [lotoRequired, setLotoRequired] = useState(true);
  const [occurredAt, setOccurredAt] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [location, setLocation] = useState("");
  const [driverName, setDriverName] = useState("");
  const [claimNo, setClaimNo] = useState("");
  const [estCost, setEstCost] = useState("");
  const [description, setDescription] = useState("");
  const [markUnsafe, setMarkUnsafe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // 5-Why RCA modal state
  const [rcaIncident, setRcaIncident] = useState<VehicleIncident | null>(null);
  const [why1, setWhy1] = useState("");
  const [why2, setWhy2] = useState("");
  const [why3, setWhy3] = useState("");
  const [why4, setWhy4] = useState("");
  const [why5, setWhy5] = useState("");
  const [correctiveAction, setCorrectiveAction] = useState("");
  const [preventiveAction, setPreventiveAction] = useState("");
  const [rcaBusy, setRcaBusy] = useState(false);
  const [rcaError, setRcaError] = useState<string | null>(null);

  const incidentsQuery = useQuery({
    queryKey: [...scope.key, "incidents", branchId ?? "all"],
    queryFn: ({ signal }) =>
      listIncidents({ companyId: scope.companyId, branchId }, signal),
  });

  const vehiclesQuery = useQuery({
    queryKey: [...scope.key, "vehicles", "for-incidents"],
    queryFn: ({ signal }) =>
      listRecords(
        "vehicles",
        {
          companyId: scope.companyId,
          branch: scope.branch,
          q: "",
          filter: "",
          page: 1,
        },
        signal,
      ),
    enabled: createOpen,
  });

  async function refresh() {
    await Promise.all([
      client.invalidateQueries({ queryKey: [...scope.key, "incidents"] }),
      client.invalidateQueries({ queryKey: [...scope.key, "work-orders"] }),
      client.invalidateQueries({ queryKey: [...scope.key, "vehicles"] }),
    ]);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg(null);
    if (!vehicleId) {
      setErrMsg("Select an asset.");
      return;
    }
    if (!description.trim()) {
      setErrMsg("Describe the accident, breakdown, or damage.");
      return;
    }
    const costMinor = estCost.trim() ? parseMajorToMinor(estCost) : null;
    const defaultBranchId =
      scope.branch !== "all"
        ? Number(scope.branch)
        : scope.directory?.branches[0]?.id ?? 1;
    setBusy(true);
    try {
      await createIncident({
        company_id: Number(scope.companyId),
        branch_id: defaultBranchId,
        vehicle_id: Number(vehicleId),
        incident_type: incType,
        severity,
        sla_tier: slaTier,
        loto_required: lotoRequired,
        occurred_at: occurredAt,
        location: location.trim() || null,
        driver_name: driverName.trim() || null,
        insurance_claim_number: claimNo.trim() || null,
        estimated_cost_minor: costMinor,
        description: description.trim(),
        mark_vehicle_unsafe: markUnsafe,
      });
      setCreateOpen(false);
      setDescription("");
      setLocation("");
      setClaimNo("");
      setEstCost("");
      setNotice(
        `Incident logged under ${slaTierSpecs[slaTier].shortLabel} SLA (Max MTTR ≤ ${slaTierSpecs[slaTier].mttrHours}h).`,
      );
      await refresh();
    } catch (err) {
      setErrMsg(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleToWorkOrder(incidentId: number) {
    setErrMsg(null);
    setBusy(true);
    try {
      const res = await createWorkOrderFromIncident(incidentId);
      const msg = `Work order #${res.work_order.id} created from incident #${incidentId}.`;
      setNotice(msg);
      onWorkOrderCreated?.(msg);
      await refresh();
    } catch (err) {
      setErrMsg(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleCloseIncident(inc: VehicleIncident) {
    setErrMsg(null);
    setNotice("");
    setBusy(true);
    try {
      await updateIncident(inc.id, { status: "closed" });
      setNotice(`Incident #${inc.id} closed.`);
      await refresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setErrMsg(Object.values(err.fields).flat()[0] || errorText(err));
      } else {
        setErrMsg(errorText(err));
      }
    } finally {
      setBusy(false);
    }
  }

  function openRcaDialog(inc: VehicleIncident) {
    setWhy1(inc.rca?.why_1 ?? "");
    setWhy2(inc.rca?.why_2 ?? "");
    setWhy3(inc.rca?.why_3 ?? "");
    setWhy4(inc.rca?.why_4 ?? "");
    setWhy5(inc.rca?.why_5 ?? "");
    setCorrectiveAction(inc.rca?.corrective_action ?? "");
    setPreventiveAction(inc.rca?.preventive_action ?? "");
    setRcaError(null);
    setRcaIncident(inc);
  }

  async function handleSubmitRca(e: React.FormEvent) {
    e.preventDefault();
    if (!rcaIncident) return;
    setRcaBusy(true);
    setRcaError(null);
    try {
      await submitIncidentRca(rcaIncident.id, {
        why_1: why1.trim(),
        why_2: why2.trim(),
        why_3: why3.trim(),
        why_4: why4.trim(),
        why_5: why5.trim(),
        corrective_action: correctiveAction.trim(),
        preventive_action: preventiveAction.trim(),
      });
      setRcaIncident(null);
      setNotice(
        `5-Why Root Cause Analysis completed for Incident #${rcaIncident.id}. Incident may now be closed.`,
      );
      await refresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setRcaError(Object.values(err.fields).flat()[0] || errorText(err));
      } else {
        setRcaError(errorText(err));
      }
    } finally {
      setRcaBusy(false);
    }
  }

  const items = incidentsQuery.data?.items ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold tracking-tight">
            Breakdown Desk · 4-Tier SLA &amp; 5-Why RCA (SOP §4B)
          </h2>
          <p className="text-xs text-muted-foreground">
            Track 4-Tier breakdown MTTR timers, LOTO flags, &gt;24h GM/COO
            escalations, and mandatory 48-hour 5-Why Root Cause Analysis on Tier
            1 Critical incidents.
          </p>
        </div>
        {canManage ? (
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            Log incident
          </Button>
        ) : null}
      </div>

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-success bg-success/10 px-4 py-3 text-sm text-success-foreground"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      ) : null}

      {errMsg ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-danger bg-danger/10 px-4 py-3 text-sm text-danger-foreground"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>{errMsg}</span>
        </div>
      ) : null}

      {incidentsQuery.isLoading ? (
        <DataTableSkeleton columns={8} rows={3} />
      ) : items.length === 0 ? (
        <StatePanel title="No incidents logged">
          Report vehicle or heavy equipment accidents, breakdowns, or return
          damage here to enforce 4-Tier SLA timers and trigger workshop repairs.
        </StatePanel>
      ) : (
        <DataTableFrame ariaLabel="Vehicle incidents table">
          <DataTable>
            <DataTableHead>
              <tr>
                <DataTableHeaderCell>Date</DataTableHeaderCell>
                <DataTableHeaderCell>Asset</DataTableHeaderCell>
                <DataTableHeaderCell>4-Tier SLA &amp; MTTR</DataTableHeaderCell>
                <DataTableHeaderCell>Description</DataTableHeaderCell>
                <DataTableHeaderCell>5-Why RCA</DataTableHeaderCell>
                <DataTableHeaderCell align="right">Est. cost</DataTableHeaderCell>
                <DataTableHeaderCell>Status</DataTableHeaderCell>
                <DataTableHeaderCell align="right">Actions</DataTableHeaderCell>
              </tr>
            </DataTableHead>
            <DataTableBody>
              {items.map((inc) => {
                const sla = evaluateIncidentSla(inc);
                return (
                  <DataTableRow key={inc.id}>
                    <DataTableCell className="font-mono text-xs">
                      {inc.occurred_at.slice(0, 10)}
                    </DataTableCell>
                    <DataTableCell>
                      <PlateTag>
                        {inc.vehicle_registration ?? `VEH #${inc.vehicle_id}`}
                      </PlateTag>
                      <span className="mt-0.5 block text-[10px] capitalize text-muted-foreground">
                        {inc.incident_type.replace("_", " ")} · {inc.severity}
                      </span>
                    </DataTableCell>
                    <DataTableCell className="text-xs">
                      <div className="flex flex-col items-start gap-1">
                        <StatusDotBadge
                          tone={
                            sla.slaStatus === "breached"
                              ? "danger"
                              : sla.slaStatus === "at_risk"
                                ? "warning"
                                : sla.slaStatus === "resolved"
                                  ? "success"
                                  : "info"
                          }
                        >
                          {sla.spec.shortLabel} ·{" "}
                          {sla.slaStatus === "resolved"
                            ? "Resolved"
                            : sla.slaStatus === "breached"
                              ? `Breached (+${Math.abs(sla.remainingHours).toFixed(1)}h)`
                              : `${sla.remainingHours.toFixed(1)}h left`}
                        </StatusDotBadge>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          Triage ≤{sla.spec.triageMinutes}m · Diag ≤
                          {sla.spec.diagnosticHours}h · MTTR ≤{sla.spec.mttrHours}h
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {inc.loto_required ? (
                            <span className="inline-flex items-center gap-0.5 rounded bg-danger/10 px-1.5 py-0.5 text-[10px] font-semibold text-danger-foreground">
                              <ShieldAlert className="size-2.5" aria-hidden="true" />
                              LOTO Required
                            </span>
                          ) : null}
                          {sla.gmEscalationRequired ? (
                            <span className="inline-flex items-center gap-0.5 rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning-foreground">
                              <Clock className="size-2.5" aria-hidden="true" />
                              &gt;24h GM/COO Escalation
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </DataTableCell>
                    <DataTableCell className="max-w-xs text-xs">
                      <span className="line-clamp-2">{inc.description}</span>
                      {inc.insurance_claim_number ? (
                        <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                          Claim: {inc.insurance_claim_number}
                        </span>
                      ) : null}
                    </DataTableCell>
                    <DataTableCell className="text-xs">
                      {sla.rcaRequired ? (
                        sla.rcaCompleted ? (
                          <StatusDotBadge tone="success">
                            5-Why RCA Complete
                          </StatusDotBadge>
                        ) : (
                          <StatusDotBadge
                            tone={sla.rcaOverdue ? "danger" : "warning"}
                          >
                            {sla.rcaOverdue
                              ? "RCA Overdue (>48h)"
                              : "RCA Pending (48h)"}
                          </StatusDotBadge>
                        )
                      ) : (
                        <span className="text-muted-foreground">Optional</span>
                      )}
                    </DataTableCell>
                    <DataTableCell align="right" numeric>
                      {inc.estimated_cost_minor !== null
                        ? formatMoneyMinor(inc.estimated_cost_minor, currency)
                        : "—"}
                    </DataTableCell>
                    <DataTableCell>
                      <StatusDotBadge
                        tone={inc.status === "closed" ? "success" : "danger"}
                      >
                        {inc.status}
                      </StatusDotBadge>
                    </DataTableCell>
                    <DataTableCell align="right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {inc.work_order_id ? (
                          <span className="self-center font-mono text-xs text-muted-foreground">
                            WO #{inc.work_order_id}
                          </span>
                        ) : canManage && inc.status !== "closed" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void handleToWorkOrder(inc.id)}
                            className="h-7 gap-1 px-2 text-xs"
                          >
                            <Wrench className="size-3" aria-hidden="true" />
                            Create WO
                          </Button>
                        ) : null}
                        {canManage && sla.rcaRequired ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => openRcaDialog(inc)}
                            className="h-7 gap-1 px-2 text-xs"
                          >
                            <ClipboardList className="size-3" aria-hidden="true" />
                            {sla.rcaCompleted ? "View RCA" : "5-Why RCA"}
                          </Button>
                        ) : null}
                        {canManage && inc.status !== "closed" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void handleCloseIncident(inc)}
                            className="h-7 px-2 text-xs"
                          >
                            Close incident
                          </Button>
                        ) : null}
                      </div>
                    </DataTableCell>
                  </DataTableRow>
                );
              })}
            </DataTableBody>
          </DataTable>
        </DataTableFrame>
      )}

      {/* Log Incident Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Log accident or breakdown incident</DialogTitle>
            <DialogDescription>
              Assigns a 4-Tier SOP breakdown SLA timer, links to the Digital
              Asset File, and optionally places a safety hold.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Asset</label>
                <DriveCoreSelect
                  ariaLabel="Incident vehicle"
                  value={vehicleId}
                  onValueChange={setVehicleId}
                  options={[
                    { value: "", label: "Select asset…" },
                    ...(vehiclesQuery.data?.items ?? [])
                      .filter((v): v is Vehicle => "registration" in v)
                      .map((v) => ({
                        value: String(v.id),
                        label: `${v.registration} · ${v.make} ${v.model}`,
                      })),
                  ]}
                />
              </div>
              <DriveCoreDateField
                label="Incident date"
                value={occurredAt}
                onChange={setOccurredAt}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Incident type</label>
                <DriveCoreSelect
                  ariaLabel="Incident type"
                  value={incType}
                  onValueChange={(v) => setIncType(v as IncidentType)}
                  options={incidentTypes.map((t) => ({
                    value: t,
                    label: t.replace("_", " "),
                  }))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Severity</label>
                <DriveCoreSelect
                  ariaLabel="Incident severity"
                  value={severity}
                  onValueChange={(v) => setSeverity(v as IncidentSeverity)}
                  options={incidentSeverities.map((s) => ({
                    value: s,
                    label: s.replace("_", " "),
                  }))}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">
                SOP §4B Breakdown SLA Tier
              </label>
              <DriveCoreSelect
                ariaLabel="Breakdown SLA Tier"
                value={slaTier}
                onValueChange={(v) => {
                  const next = v as SlaTier;
                  setSlaTier(next);
                  if (next === "tier_1_critical") setLotoRequired(true);
                }}
                options={slaTiers.map((t) => ({
                  value: t,
                  label: `${slaTierSpecs[t].label} — MTTR ≤ ${slaTierSpecs[t].mttrHours}h`,
                }))}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="inc-loc" className="text-xs font-semibold">
                  Location
                </label>
                <Input
                  id="inc-loc"
                  placeholder="Highway / site"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="inc-claim" className="text-xs font-semibold">
                  Insurance claim #
                </label>
                <Input
                  id="inc-claim"
                  placeholder="CLM-2026-..."
                  value={claimNo}
                  onChange={(e) => setClaimNo(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="inc-cost" className="text-xs font-semibold">
                  Est. repair ({currency})
                </label>
                <Input
                  id="inc-cost"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={estCost}
                  onChange={(e) => setEstCost(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="inc-driver" className="text-xs font-semibold">
                Driver / operator name (optional)
              </label>
              <Input
                id="inc-driver"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="inc-desc" className="text-xs font-semibold">
                Incident details
              </label>
              <Textarea
                id="inc-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe fault symptoms, hydraulic/electrical failure, or site impact"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={lotoRequired}
                  onChange={(e) => setLotoRequired(e.target.checked)}
                  className="size-3.5 rounded border"
                />
                Flag <strong>Lock-Out / Tag-Out (LOTO) Required</strong>
              </label>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={markUnsafe}
                  onChange={(e) => setMarkUnsafe(e.target.checked)}
                  className="size-3.5 rounded border"
                />
                Mark asset status as{" "}
                <strong>
                  {incType === "accident" ? "Accident" : "Awaiting repair"}
                </strong>{" "}
                (blocks rental allocation)
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Logging…" : "Save incident"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* 5-Why Root Cause Analysis Dialog */}
      <Dialog
        open={!!rcaIncident}
        onOpenChange={(next) => {
          if (!next && !rcaBusy) setRcaIncident(null);
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ClipboardList className="size-4 text-link" aria-hidden="true" />
              SOP §4B Step 8 · 5-Why Root Cause Analysis (Incident #
              {rcaIncident?.id})
            </DialogTitle>
            <DialogDescription>
              Mandatory within 48 hours for Tier 1 Critical incidents. Required
              before final incident closure (does not delay Step 7 Return-to-Service
              release).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSubmitRca(e)} className="space-y-3">
            {(
              [
                ["why-1", "Why #1 (Immediate symptom)", why1, setWhy1],
                ["why-2", "Why #2 (Direct technical cause)", why2, setWhy2],
                ["why-3", "Why #3 (Systemic / component factor)", why3, setWhy3],
                ["why-4", "Why #4 (Process / PM control gap)", why4, setWhy4],
                ["why-5", "Why #5 (Fundamental root cause)", why5, setWhy5],
              ] as const
            ).map(([id, label, val, setter]) => (
              <div key={id} className="space-y-1">
                <label htmlFor={id} className="text-xs font-semibold">
                  {label}
                </label>
                <Input
                  id={id}
                  required
                  value={val}
                  onChange={(e) => setter(e.target.value)}
                  placeholder="Enter specific technical finding..."
                />
              </div>
            ))}

            <div className="space-y-1">
              <label htmlFor="rca-corrective" className="text-xs font-semibold">
                Corrective action taken
              </label>
              <Textarea
                id="rca-corrective"
                rows={2}
                required
                value={correctiveAction}
                onChange={(e) => setCorrectiveAction(e.target.value)}
                placeholder="Immediate OEM part replacement & pressure test completed..."
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="rca-preventive" className="text-xs font-semibold">
                Preventive action (PM / Fleet-wide control)
              </label>
              <Textarea
                id="rca-preventive"
                rows={2}
                required
                value={preventiveAction}
                onChange={(e) => setPreventiveAction(e.target.value)}
                placeholder="Add 250-hour hose pressure inspection to fleet PM schedule..."
              />
            </div>

            {rcaError ? (
              <p role="alert" className="text-xs text-danger-foreground">
                {rcaError}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={rcaBusy}
                onClick={() => setRcaIncident(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={rcaBusy}>
                {rcaBusy ? "Submitting…" : "Save 5-Why RCA"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
