"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CarFront,
  ClipboardCheck,
  Download,
  Fuel,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Warehouse,
  Wrench,
} from "lucide-react";
import { useSession } from "@/features/auth/session-provider";
import { useLiveContext } from "@/features/live/context";
import {
  documentDownloadUrl,
  documentExpiryState,
  formatFileSize,
} from "@/features/documents/service";
import { UploadDocumentDialog } from "@/features/documents/upload-dialog";
import {
  createDailyInspection,
  createYardPreservation,
  getVehicleHistory,
  listDailyInspections,
  listYardPreservations,
  updateVehicleCompliance,
} from "./service";
import { ApiError, errorText } from "@/lib/api/client";
import {
  can,
  formatMoneyMinor,
  isHeavyEquipmentCategory,
  type DailyInspectionShiftType,
  type Vehicle,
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

type FileTab =
  | "rentals"
  | "fuel"
  | "maintenance"
  | "incidents"
  | "compliance"
  | "daily_checks"
  | "yard_preservation";

const DAILY_CHECK_ITEMS = [
  { key: "engine_oil_ok", label: "Engine oil level & pressure", critical: false },
  { key: "coolant_ok", label: "Coolant level & hoses", critical: false },
  {
    key: "hydraulic_sight_glass_ok",
    label: "Hydraulic fluid sight glass",
    critical: false,
  },
  {
    key: "hose_leaks_none",
    label: "No active hydraulic / fuel leaks",
    critical: true,
  },
  {
    key: "battery_24v_ok",
    label: "24V / 12V battery & electrical terminals",
    critical: true,
  },
  {
    key: "lights_warnings_ok",
    label: "Lights, beacons & dashboard warnings",
    critical: false,
  },
  { key: "brakes_ok", label: "Service & parking brakes", critical: true },
  {
    key: "tyres_tracks_ok",
    label: "Tyres / undercarriage tracks & lug nuts",
    critical: true,
  },
  {
    key: "safety_gear_ok",
    label: "Fire extinguisher, chocks & first-aid kit",
    critical: true,
  },
] as const;

type DailyCheckKey = (typeof DAILY_CHECK_ITEMS)[number]["key"];

export function VehicleDigitalFileTabs({ vehicle }: { vehicle: Vehicle }) {
  const { user } = useSession();
  const scope = useLiveContext();
  const qc = useQueryClient();
  const currency = scope.company?.currency || "GHC";
  const canFinance = !!user && can(user, "invoices.view");
  const canDownloadDocs = !!user && can(user, "documents.view");
  const canManageCompliance =
    !!user &&
    (can(user, "vehicles.manage") || can(user, "documents.manage"));
  const canUploadDocs = !!user && can(user, "documents.manage");
  const canLogChecks =
    !!user &&
    (can(user, "vehicles.view") ||
      can(user, "work_orders.view") ||
      can(user, "rentals.view"));

  const [tab, setTab] = useState<FileTab>("rentals");
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Compliance inline edit + upload dialogs
  const [editComplianceOpen, setEditComplianceOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [compProvider, setCompProvider] = useState("");
  const [compPolicy, setCompPolicy] = useState("");
  const [compInsuranceExp, setCompInsuranceExp] = useState("");
  const [compRoadworthyExp, setCompRoadworthyExp] = useState("");
  const [compLicenceExp, setCompLicenceExp] = useState("");
  const [compBusy, setCompBusy] = useState(false);

  // Daily inspection dialog state
  const [dailyOpen, setDailyOpen] = useState(false);
  const [shiftType, setShiftType] =
    useState<DailyInspectionShiftType>("pre_start");
  const [dailyDate, setDailyDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [dailyOdo, setDailyOdo] = useState(String(vehicle.odometer ?? 0));
  const [dailyHours, setDailyHours] = useState(
    String(vehicle.engine_hours ?? 0),
  );
  const [supervisorName, setSupervisorName] = useState("");
  const [dailyNotes, setDailyNotes] = useState("");
  const [checks, setChecks] = useState<Record<DailyCheckKey, boolean>>({
    engine_oil_ok: true,
    coolant_ok: true,
    hydraulic_sight_glass_ok: true,
    hose_leaks_none: true,
    battery_24v_ok: true,
    lights_warnings_ok: true,
    brakes_ok: true,
    tyres_tracks_ok: true,
    safety_gear_ok: true,
  });
  const [dailyBusy, setDailyBusy] = useState(false);

  // Yard preservation dialog state
  const [yardOpen, setYardOpen] = useState(false);
  const [yardDate, setYardDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [yardHours, setYardHours] = useState(String(vehicle.engine_hours ?? 0));
  const [rustProofingOk, setRustProofingOk] = useState(true);
  const [shelterStorageOk, setShelterStorageOk] = useState(true);
  const [engineTurnOk, setEngineTurnOk] = useState(true);
  const [fluidSamplingOk, setFluidSamplingOk] = useState(true);
  const [yardNotes, setYardNotes] = useState("");
  const [yardBusy, setYardBusy] = useState(false);

  const query = useQuery({
    queryKey: [...scope.key, "vehicles", "history", vehicle.id],
    queryFn: ({ signal }) =>
      getVehicleHistory(vehicle.id, scope.companyId, signal),
    retry: false,
  });

  const dailyQuery = useQuery({
    queryKey: [...scope.key, "vehicles", "daily-inspections", vehicle.id],
    queryFn: ({ signal }) =>
      listDailyInspections(
        { companyId: scope.companyId, vehicleId: vehicle.id },
        signal,
      ),
    retry: false,
  });

  const yardQuery = useQuery({
    queryKey: [...scope.key, "vehicles", "yard-preservations", vehicle.id],
    queryFn: ({ signal }) =>
      listYardPreservations(
        { companyId: scope.companyId, vehicleId: vehicle.id },
        signal,
      ),
    retry: false,
  });

  function openComplianceDialog() {
    setCompProvider(
      query.data?.compliance.insurance_provider ||
        vehicle.insurance_provider ||
        "",
    );
    setCompPolicy(
      query.data?.compliance.insurance_policy_number ||
        vehicle.insurance_policy_number ||
        "",
    );
    setCompInsuranceExp(
      (
        query.data?.compliance.insurance_expires_at ||
        vehicle.insurance_expires_at ||
        ""
      ).slice(0, 10),
    );
    setCompRoadworthyExp(
      (
        query.data?.compliance.roadworthy_expires_at ||
        vehicle.roadworthy_expires_at ||
        ""
      ).slice(0, 10),
    );
    setCompLicenceExp(
      (
        query.data?.compliance.licence_expires_at ||
        vehicle.licence_expires_at ||
        ""
      ).slice(0, 10),
    );
    setErrorMsg(null);
    setEditComplianceOpen(true);
  }

  async function handleSaveCompliance(e: React.FormEvent) {
    e.preventDefault();
    setCompBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await updateVehicleCompliance(vehicle, {
        insurance_provider: compProvider.trim() || null,
        insurance_policy_number: compPolicy.trim() || null,
        insurance_expires_at: compInsuranceExp || null,
        roadworthy_expires_at: compRoadworthyExp || null,
        licence_expires_at: compLicenceExp || null,
      });
      await qc.invalidateQueries({ queryKey: [...scope.key, "vehicles"] });
      setEditComplianceOpen(false);
      setNotice(
        `Updated statutory Insurance, Roadworthy, and Licence dates for ${vehicle.registration}.`,
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        const first = Object.values(err.fields).flat()[0];
        setErrorMsg(first || errorText(err));
      } else {
        setErrorMsg(errorText(err));
      }
    } finally {
      setCompBusy(false);
    }
  }

  async function handleSaveDailyInspection(e: React.FormEvent) {
    e.preventDefault();
    if (!supervisorName.trim()) {
      setErrorMsg("Enter the Site Supervisor sign-off name.");
      return;
    }
    setDailyBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const created = await createDailyInspection({
        company_id: Number(scope.companyId),
        branch_id: vehicle.branch_id,
        vehicle_id: vehicle.id,
        shift_type: shiftType,
        inspected_at: dailyDate,
        odometer: Number(dailyOdo) || 0,
        engine_hours: dailyHours.trim() ? Number(dailyHours) : null,
        ...checks,
        supervisor_signed_by: supervisorName.trim(),
        notes: dailyNotes.trim() || null,
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: [...scope.key, "vehicles"] }),
        qc.invalidateQueries({ queryKey: [...scope.key, "incidents"] }),
      ]);
      setDailyOpen(false);
      setDailyNotes("");
      setNotice(
        created.auto_incident_id
          ? `Critical safety defect logged — Auto-opened Breakdown Incident #${created.auto_incident_id} (LOTO Required) and placed ${vehicle.registration} on Awaiting Inspection safety hold.`
          : `Daily ${created.shift_type === "post_shift" ? "Post-Shift" : "Pre-Start"} inspection logged and signed by ${created.supervisor_signed_by}.`,
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setErrorMsg(Object.values(err.fields).flat()[0] || errorText(err));
      } else {
        setErrorMsg(errorText(err));
      }
    } finally {
      setDailyBusy(false);
    }
  }

  async function handleSaveYardPreservation(e: React.FormEvent) {
    e.preventDefault();
    setYardBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await createYardPreservation({
        company_id: Number(scope.companyId),
        branch_id: vehicle.branch_id,
        vehicle_id: vehicle.id,
        checked_at: yardDate,
        rust_proofing_ok: rustProofingOk,
        shelter_storage_ok: shelterStorageOk,
        engine_turn_ok: engineTurnOk,
        fluid_sampling_ok: fluidSamplingOk,
        engine_hours: yardHours.trim() ? Number(yardHours) : null,
        notes: yardNotes.trim() || null,
      });
      await qc.invalidateQueries({ queryKey: [...scope.key, "vehicles"] });
      setYardOpen(false);
      setYardNotes("");
      setNotice(`Yard preservation check logged for ${vehicle.registration}.`);
    } catch (err) {
      setErrorMsg(errorText(err));
    } finally {
      setYardBusy(false);
    }
  }

  if (query.isError) {
    return (
      <StatePanel title="Digital asset file history unavailable">
        {errorText(query.error)}
      </StatePanel>
    );
  }

  const data = query.data;
  const isHeavy =
    vehicle.asset_class === "heavy_equipment" ||
    isHeavyEquipmentCategory(vehicle.category);
  const dailyItems = dailyQuery.data?.items ?? [];
  const yardItems = yardQuery.data?.items ?? [];
  const hasCriticalFailureSelected = DAILY_CHECK_ITEMS.some(
    (item) => item.critical && !checks[item.key],
  );

  return (
    <section className="dc-shadow-card space-y-4 rounded-2xl border bg-surface p-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-section-heading">
            {isHeavy
              ? "Digital Asset File · Lifecycle & CMMS History"
              : "Digital Vehicle File · Lifecycle History"}
          </h2>
          <p className="text-xs text-muted-foreground">
            Consolidated rental, fuel, workshop, incident, compliance, daily
            pre-start checks, and yard preservation records for{" "}
            {vehicle.registration}.
          </p>
        </div>
      </div>

      {notice ? (
        <div
          role="status"
          className="rounded-xl border border-success/50 bg-success/10 px-3.5 py-2.5 text-xs font-medium text-success-foreground"
        >
          {notice}
        </div>
      ) : null}

      {errorMsg && !editComplianceOpen && !dailyOpen && !yardOpen ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/50 bg-danger/10 px-3.5 py-2.5 text-xs font-medium text-danger-foreground"
        >
          {errorMsg}
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label="Digital vehicle file history"
        className="flex flex-wrap gap-1.5 rounded-2xl border bg-background p-1.5"
      >
        {(
          [
            ["rentals", `Rentals (${data?.rentals.length ?? 0})`, CarFront],
            ["fuel", `Fuel (${data?.fuel.length ?? 0})`, Fuel],
            [
              "maintenance",
              `Maintenance (${data?.work_orders.length ?? 0})`,
              Wrench,
            ],
            [
              "incidents",
              `Incidents (${data?.incidents.length ?? 0})`,
              AlertTriangle,
            ],
            [
              "compliance",
              data?.compliance_documents.length
                ? `Compliance & Licensing (${data.compliance_documents.length})`
                : "Compliance & Licensing",
              ShieldCheck,
            ],
            [
              "daily_checks",
              `Daily Checks (${dailyItems.length})`,
              ClipboardCheck,
            ],
            [
              "yard_preservation",
              `Yard Preservation (${yardItems.length})`,
              Warehouse,
            ],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === k
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
            }`}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {query.isLoading || !data ? (
        <DataTableSkeleton columns={5} rows={3} />
      ) : tab === "rentals" ? (
        data.rentals.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No rental history recorded for this asset yet.
          </p>
        ) : (
          <DataTableFrame ariaLabel="Vehicle rental history">
            <DataTable>
              <DataTableHead>
                <tr>
                  <DataTableHeaderCell>Rental</DataTableHeaderCell>
                  <DataTableHeaderCell>Customer</DataTableHeaderCell>
                  <DataTableHeaderCell>Period</DataTableHeaderCell>
                  <DataTableHeaderCell>Status</DataTableHeaderCell>
                  {canFinance ? (
                    <DataTableHeaderCell align="right">
                      Revenue
                    </DataTableHeaderCell>
                  ) : null}
                </tr>
              </DataTableHead>
              <DataTableBody>
                {data.rentals.map((r) => (
                  <DataTableRow key={r.id}>
                    <DataTableCell className="font-mono text-xs font-semibold">
                      #{r.id}
                    </DataTableCell>
                    <DataTableCell className="text-xs">
                      {r.customer_name ?? "—"}
                    </DataTableCell>
                    <DataTableCell className="font-mono text-xs text-muted-foreground">
                      {r.started_at?.slice(0, 10) ?? "—"} →{" "}
                      {r.returned_at?.slice(0, 10) ?? "Active"}
                    </DataTableCell>
                    <DataTableCell>
                      <StatusDotBadge
                        tone={r.status === "active" ? "info" : "neutral"}
                      >
                        {r.status}
                      </StatusDotBadge>
                    </DataTableCell>
                    {canFinance ? (
                      <DataTableCell align="right" numeric>
                        {r.revenue_minor !== null
                          ? formatMoneyMinor(r.revenue_minor, currency)
                          : "—"}
                      </DataTableCell>
                    ) : null}
                  </DataTableRow>
                ))}
              </DataTableBody>
            </DataTable>
          </DataTableFrame>
        )
      ) : tab === "fuel" ? (
        data.fuel.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No fuel fills logged for this asset yet.
          </p>
        ) : (
          <DataTableFrame ariaLabel="Vehicle fuel history">
            <DataTable>
              <DataTableHead>
                <tr>
                  <DataTableHeaderCell>Date</DataTableHeaderCell>
                  <DataTableHeaderCell align="right">Litres</DataTableHeaderCell>
                  <DataTableHeaderCell align="right">
                    Odometer
                  </DataTableHeaderCell>
                  <DataTableHeaderCell align="right">
                    L/100km
                  </DataTableHeaderCell>
                  {canFinance ? (
                    <DataTableHeaderCell align="right">Cost</DataTableHeaderCell>
                  ) : null}
                </tr>
              </DataTableHead>
              <DataTableBody>
                {data.fuel.map((f) => (
                  <DataTableRow key={f.id}>
                    <DataTableCell className="font-mono text-xs">
                      {f.filled_at ? f.filled_at.slice(0, 10) : "—"}
                    </DataTableCell>
                    <DataTableCell align="right" numeric>
                      {f.litres.toFixed(1)} L
                    </DataTableCell>
                    <DataTableCell align="right" numeric>
                      {f.odometer_km !== null
                        ? `${f.odometer_km.toLocaleString()} km`
                        : "—"}
                    </DataTableCell>
                    <DataTableCell align="right" numeric>
                      {f.litres_per_100km !== null
                        ? `${f.litres_per_100km.toFixed(1)}`
                        : "—"}
                      {f.is_abnormal ? " ⚠" : ""}
                    </DataTableCell>
                    {canFinance ? (
                      <DataTableCell align="right" numeric>
                        {f.amount_minor !== null
                          ? formatMoneyMinor(f.amount_minor, currency)
                          : "—"}
                      </DataTableCell>
                    ) : null}
                  </DataTableRow>
                ))}
              </DataTableBody>
            </DataTable>
          </DataTableFrame>
        )
      ) : tab === "maintenance" ? (
        data.work_orders.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No workshop work orders recorded for this asset yet.
          </p>
        ) : (
          <DataTableFrame ariaLabel="Vehicle maintenance history">
            <DataTable>
              <DataTableHead>
                <tr>
                  <DataTableHeaderCell>WO #</DataTableHeaderCell>
                  <DataTableHeaderCell>Work order</DataTableHeaderCell>
                  <DataTableHeaderCell>Status</DataTableHeaderCell>
                  {canFinance ? (
                    <DataTableHeaderCell align="right">Cost</DataTableHeaderCell>
                  ) : null}
                </tr>
              </DataTableHead>
              <DataTableBody>
                {data.work_orders.map((w) => (
                  <DataTableRow key={w.id}>
                    <DataTableCell className="font-mono text-xs font-semibold">
                      WO #{w.id}
                    </DataTableCell>
                    <DataTableCell className="text-xs">{w.title}</DataTableCell>
                    <DataTableCell>
                      <StatusDotBadge
                        tone={w.status === "completed" ? "success" : "warning"}
                      >
                        {w.status.replace("_", " ")}
                      </StatusDotBadge>
                    </DataTableCell>
                    {canFinance ? (
                      <DataTableCell align="right" numeric>
                        {w.total_cost_minor !== null
                          ? formatMoneyMinor(w.total_cost_minor, currency)
                          : "—"}
                      </DataTableCell>
                    ) : null}
                  </DataTableRow>
                ))}
              </DataTableBody>
            </DataTable>
          </DataTableFrame>
        )
      ) : tab === "incidents" ? (
        data.incidents.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No accidents, breakdowns, or damage incidents logged for this asset.
          </p>
        ) : (
          <DataTableFrame ariaLabel="Vehicle incidents history">
            <DataTable>
              <DataTableHead>
                <tr>
                  <DataTableHeaderCell>Date</DataTableHeaderCell>
                  <DataTableHeaderCell>Type / Severity</DataTableHeaderCell>
                  <DataTableHeaderCell>Description</DataTableHeaderCell>
                  <DataTableHeaderCell>Claim #</DataTableHeaderCell>
                  <DataTableHeaderCell>Status</DataTableHeaderCell>
                </tr>
              </DataTableHead>
              <DataTableBody>
                {data.incidents.map((inc) => (
                  <DataTableRow key={inc.id}>
                    <DataTableCell className="font-mono text-xs">
                      {inc.occurred_at.slice(0, 10)}
                    </DataTableCell>
                    <DataTableCell className="text-xs capitalize">
                      {inc.incident_type.replace("_", " ")} · {inc.severity}
                    </DataTableCell>
                    <DataTableCell className="text-xs">
                      {inc.description}
                    </DataTableCell>
                    <DataTableCell className="font-mono text-xs text-muted-foreground">
                      {inc.insurance_claim_number ?? "—"}
                    </DataTableCell>
                    <DataTableCell>
                      <StatusDotBadge
                        tone={inc.status === "closed" ? "success" : "danger"}
                      >
                        {inc.status}
                      </StatusDotBadge>
                    </DataTableCell>
                  </DataTableRow>
                ))}
              </DataTableBody>
            </DataTable>
          </DataTableFrame>
        )
      ) : tab === "daily_checks" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                SOP §4A Daily Pre-Start &amp; Post-Shift Technical Checks
              </h3>
              <p className="text-xs text-muted-foreground">
                Failing a critical safety item automatically opens a Breakdown
                Incident (LOTO flagged) and places the asset in safety hold.
              </p>
            </div>
            {canLogChecks ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setDailyOdo(String(vehicle.odometer ?? 0));
                  setDailyHours(String(vehicle.engine_hours ?? 0));
                  setErrorMsg(null);
                  setDailyOpen(true);
                }}
              >
                <ClipboardCheck className="mr-1.5 size-3.5" aria-hidden="true" />
                Log daily check
              </Button>
            ) : null}
          </div>

          {dailyItems.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No daily operator inspections recorded for this asset yet.
            </p>
          ) : (
            <DataTableFrame ariaLabel="Daily operator checks">
              <DataTable>
                <DataTableHead>
                  <tr>
                    <DataTableHeaderCell>Date / Shift</DataTableHeaderCell>
                    <DataTableHeaderCell>Meter</DataTableHeaderCell>
                    <DataTableHeaderCell>Result</DataTableHeaderCell>
                    <DataTableHeaderCell>Supervisor sign-off</DataTableHeaderCell>
                    <DataTableHeaderCell>Notes / Escalation</DataTableHeaderCell>
                  </tr>
                </DataTableHead>
                <DataTableBody>
                  {dailyItems.map((chk) => (
                    <DataTableRow key={chk.id}>
                      <DataTableCell className="text-xs">
                        <span className="font-mono font-semibold">
                          {chk.inspected_at.slice(0, 10)}
                        </span>
                        <span className="ml-1.5 rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                          {chk.shift_type === "post_shift"
                            ? "Post-Shift"
                            : "Pre-Start"}
                        </span>
                      </DataTableCell>
                      <DataTableCell className="font-mono text-xs text-muted-foreground">
                        {chk.engine_hours !== null
                          ? `${chk.engine_hours.toLocaleString()} hrs`
                          : `${chk.odometer.toLocaleString()} km`}
                      </DataTableCell>
                      <DataTableCell>
                        <StatusDotBadge
                          tone={chk.overall_passed ? "success" : "danger"}
                        >
                          {chk.overall_passed
                            ? "Passed (9/9)"
                            : "Failed · Safety Hold"}
                        </StatusDotBadge>
                      </DataTableCell>
                      <DataTableCell className="text-xs">
                        {chk.supervisor_signed_by ?? "—"}
                      </DataTableCell>
                      <DataTableCell className="text-xs text-muted-foreground">
                        {chk.auto_incident_id ? (
                          <span className="mr-1.5 inline-flex items-center gap-1 rounded bg-danger/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-danger-foreground">
                            <ShieldAlert className="size-3" aria-hidden="true" />
                            Incident #{chk.auto_incident_id} (LOTO)
                          </span>
                        ) : null}
                        {chk.notes ?? "—"}
                      </DataTableCell>
                    </DataTableRow>
                  ))}
                </DataTableBody>
              </DataTable>
            </DataTableFrame>
          )}
        </div>
      ) : tab === "yard_preservation" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                SOP Phase 1 Idle Asset Yard Preservation Protocol
              </h3>
              <p className="text-xs text-muted-foreground">
                Tracks rust-proofing, shelter storage, periodic engine turns,
                and hydraulic/engine fluid sampling for idle machinery.
              </p>
            </div>
            {canLogChecks ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setYardHours(String(vehicle.engine_hours ?? 0));
                  setErrorMsg(null);
                  setYardOpen(true);
                }}
              >
                <Warehouse className="mr-1.5 size-3.5" aria-hidden="true" />
                Log yard preservation
              </Button>
            ) : null}
          </div>

          {yardItems.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No yard preservation logs recorded for this asset yet.
            </p>
          ) : (
            <DataTableFrame ariaLabel="Yard preservation logs">
              <DataTable>
                <DataTableHead>
                  <tr>
                    <DataTableHeaderCell>Date</DataTableHeaderCell>
                    <DataTableHeaderCell>Rust-proof</DataTableHeaderCell>
                    <DataTableHeaderCell>Shelter</DataTableHeaderCell>
                    <DataTableHeaderCell>Engine turn</DataTableHeaderCell>
                    <DataTableHeaderCell>Fluid sample</DataTableHeaderCell>
                    <DataTableHeaderCell>Inspector / Notes</DataTableHeaderCell>
                  </tr>
                </DataTableHead>
                <DataTableBody>
                  {yardItems.map((log) => (
                    <DataTableRow key={log.id}>
                      <DataTableCell className="font-mono text-xs font-semibold">
                        {log.checked_at.slice(0, 10)}
                        {log.engine_hours !== null ? (
                          <span className="block text-[10px] font-normal text-muted-foreground">
                            {log.engine_hours.toLocaleString()} hrs
                          </span>
                        ) : null}
                      </DataTableCell>
                      <DataTableCell>
                        <StatusDotBadge
                          tone={log.rust_proofing_ok ? "success" : "warning"}
                        >
                          {log.rust_proofing_ok ? "Pass" : "Action"}
                        </StatusDotBadge>
                      </DataTableCell>
                      <DataTableCell>
                        <StatusDotBadge
                          tone={log.shelter_storage_ok ? "success" : "warning"}
                        >
                          {log.shelter_storage_ok ? "Pass" : "Action"}
                        </StatusDotBadge>
                      </DataTableCell>
                      <DataTableCell>
                        <StatusDotBadge
                          tone={log.engine_turn_ok ? "success" : "warning"}
                        >
                          {log.engine_turn_ok ? "Done" : "Pending"}
                        </StatusDotBadge>
                      </DataTableCell>
                      <DataTableCell>
                        <StatusDotBadge
                          tone={log.fluid_sampling_ok ? "success" : "warning"}
                        >
                          {log.fluid_sampling_ok ? "Clean" : "Flagged"}
                        </StatusDotBadge>
                      </DataTableCell>
                      <DataTableCell className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">
                          {log.inspector_name ?? "—"}
                        </span>
                        {log.notes ? (
                          <span className="block">{log.notes}</span>
                        ) : null}
                      </DataTableCell>
                    </DataTableRow>
                  ))}
                </DataTableBody>
              </DataTable>
            </DataTableFrame>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Statutory Insurance, Roadworthy &amp; Licensing Dates
              </h3>
              <p className="text-xs text-muted-foreground">
                Renewals can be updated at any time — including while an asset
                is on active lease.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canManageCompliance ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={openComplianceDialog}
                >
                  <Pencil className="mr-1.5 size-3.5" aria-hidden="true" />
                  Edit compliance
                </Button>
              ) : null}
              {canUploadDocs ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setUploadOpen(true)}
                >
                  <Upload className="mr-1.5 size-3.5" aria-hidden="true" />
                  Upload certificate
                </Button>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border bg-background p-3.5">
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                Insurance
              </p>
              <p className="mt-1 text-sm font-bold">
                {data.compliance.insurance_provider ||
                  vehicle.insurance_provider ||
                  "Not set"}
              </p>
              <p className="font-mono text-xs text-muted-foreground">
                Policy:{" "}
                {data.compliance.insurance_policy_number ||
                  vehicle.insurance_policy_number ||
                  "—"}
              </p>
              <p className="mt-1 font-mono text-xs">
                Expires:{" "}
                <strong>
                  {(
                    data.compliance.insurance_expires_at ||
                    vehicle.insurance_expires_at
                  )?.slice(0, 10) || "Not set"}
                </strong>
              </p>
            </div>
            <div className="rounded-xl border bg-background p-3.5">
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                Roadworthy Certificate
              </p>
              <p className="mt-1 font-mono text-sm font-bold">
                {(
                  data.compliance.roadworthy_expires_at ||
                  vehicle.roadworthy_expires_at
                )?.slice(0, 10) || "Not set"}
              </p>
            </div>
            <div className="rounded-xl border bg-background p-3.5">
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                Vehicle Licence / Registration
              </p>
              <p className="mt-1 font-mono text-sm font-bold">
                {(
                  data.compliance.licence_expires_at ||
                  vehicle.licence_expires_at
                )?.slice(0, 10) || "Not set"}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Compliance &amp; Vehicle Documents
            </h3>
            {data.compliance_documents.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No compliance documents uploaded for this asset yet.
              </p>
            ) : (
              <DataTableFrame ariaLabel="Vehicle compliance documents">
                <DataTable>
                  <DataTableHead>
                    <tr>
                      <DataTableHeaderCell>Category</DataTableHeaderCell>
                      <DataTableHeaderCell>File</DataTableHeaderCell>
                      <DataTableHeaderCell>Expires</DataTableHeaderCell>
                      <DataTableHeaderCell>Uploaded</DataTableHeaderCell>
                      {canDownloadDocs ? (
                        <DataTableHeaderCell align="right">
                          Download
                        </DataTableHeaderCell>
                      ) : null}
                    </tr>
                  </DataTableHead>
                  <DataTableBody>
                    {data.compliance_documents.map((doc) => {
                      const expiryState = documentExpiryState(doc.expires_at);
                      return (
                        <DataTableRow key={doc.id}>
                          <DataTableCell className="text-xs capitalize">
                            {doc.category
                              ? doc.category.replace(/_/g, " ")
                              : "General"}
                          </DataTableCell>
                          <DataTableCell className="text-xs font-medium">
                            <span>{doc.original_name}</span>
                            {doc.size !== null ? (
                              <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                                ({formatFileSize(doc.size)})
                              </span>
                            ) : null}
                          </DataTableCell>
                          <DataTableCell>
                            {doc.expires_at ? (
                              <StatusDotBadge
                                tone={
                                  expiryState === "expired"
                                    ? "danger"
                                    : expiryState === "expiring"
                                      ? "warning"
                                      : "success"
                                }
                              >
                                {doc.expires_at.slice(0, 10)}
                              </StatusDotBadge>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                No expiry
                              </span>
                            )}
                          </DataTableCell>
                          <DataTableCell className="font-mono text-xs text-muted-foreground">
                            {doc.created_at ? doc.created_at.slice(0, 10) : "—"}
                          </DataTableCell>
                          {canDownloadDocs ? (
                            <DataTableCell align="right">
                              <a
                                href={documentDownloadUrl(doc.id)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
                              >
                                <Download
                                  className="size-3"
                                  aria-hidden="true"
                                />
                                Download
                              </a>
                            </DataTableCell>
                          ) : null}
                        </DataTableRow>
                      );
                    })}
                  </DataTableBody>
                </DataTable>
              </DataTableFrame>
            )}
          </div>
        </div>
      )}

      {/* Inline Edit Compliance Dialog */}
      <Dialog open={editComplianceOpen} onOpenChange={setEditComplianceOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl p-card sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Edit statutory compliance — {vehicle.registration}
            </DialogTitle>
            <DialogDescription>
              Update Insurance, Roadworthy Certificate, and Vehicle Licence
              expiry dates without touching financial or rental records.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveCompliance(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="comp-provider"
                  className="text-xs font-medium text-foreground"
                >
                  Insurance provider
                </label>
                <Input
                  id="comp-provider"
                  value={compProvider}
                  onChange={(e) => setCompProvider(e.target.value)}
                  placeholder="e.g. Enterprise Insurance"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="comp-policy"
                  className="text-xs font-medium text-foreground"
                >
                  Insurance policy #
                </label>
                <Input
                  id="comp-policy"
                  value={compPolicy}
                  onChange={(e) => setCompPolicy(e.target.value)}
                  placeholder="e.g. ENT-COMP-2027-001"
                />
              </div>
            </div>

            <DriveCoreDateField
              label="Insurance expiry"
              value={compInsuranceExp}
              optional
              onChange={setCompInsuranceExp}
            />
            <DriveCoreDateField
              label="Roadworthy expiry"
              value={compRoadworthyExp}
              optional
              onChange={setCompRoadworthyExp}
            />
            <DriveCoreDateField
              label="Licence / registration expiry"
              value={compLicenceExp}
              optional
              onChange={setCompLicenceExp}
            />

            {errorMsg ? (
              <p role="alert" className="text-xs text-danger-foreground">
                {errorMsg}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={compBusy}
                onClick={() => setEditComplianceOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={compBusy}>
                {compBusy ? "Saving…" : "Save compliance dates"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Upload Certificate Dialog */}
      <UploadDocumentDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        fixedBranchId={vehicle.branch_id}
        fixedEntityType="vehicle"
        fixedEntityId={vehicle.id}
        defaultCategory="roadworthy"
        onUploaded={(doc) => {
          void qc.invalidateQueries({ queryKey: [...scope.key, "vehicles"] });
          void qc.invalidateQueries({ queryKey: [...scope.key, "documents"] });
          setNotice(
            `Uploaded ${doc.original_name} (${(doc.category ?? "other").replace(/_/g, " ")}) to ${vehicle.registration}.`,
          );
        }}
      />

      {/* Daily Pre-Start / Post-Shift Inspection Dialog */}
      <Dialog open={dailyOpen} onOpenChange={setDailyOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl p-card sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              Log daily operator inspection — {vehicle.registration}
            </DialogTitle>
            <DialogDescription>
              Complete all 9 SOP §4A items with Site Supervisor digital sign-off.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleSaveDailyInspection(e)}
            className="space-y-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="daily-shift" className="text-xs font-medium">
                  Shift type
                </label>
                <DriveCoreSelect
                  id="daily-shift"
                  value={shiftType}
                  onValueChange={(v) =>
                    setShiftType(v as DailyInspectionShiftType)
                  }
                  options={[
                    { value: "pre_start", label: "Pre-Start (Before Shift)" },
                    { value: "post_shift", label: "Post-Shift (End of Day)" },
                  ]}
                />
              </div>
              <DriveCoreDateField
                label="Inspection date"
                value={dailyDate}
                onChange={setDailyDate}
              />
              <div className="space-y-1">
                <label htmlFor="daily-odo" className="text-xs font-medium">
                  Odometer (km)
                </label>
                <Input
                  id="daily-odo"
                  inputMode="numeric"
                  value={dailyOdo}
                  onChange={(e) => setDailyOdo(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="daily-hrs" className="text-xs font-medium">
                  Operating hours (engine hrs)
                </label>
                <Input
                  id="daily-hrs"
                  inputMode="decimal"
                  value={dailyHours}
                  onChange={(e) => setDailyHours(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                9-Point Technical &amp; Safety Checklist
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {DAILY_CHECK_ITEMS.map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start gap-2 text-xs text-foreground"
                  >
                    <input
                      type="checkbox"
                      checked={checks[item.key]}
                      onChange={(e) =>
                        setChecks((prev) => ({
                          ...prev,
                          [item.key]: e.target.checked,
                        }))
                      }
                      className="mt-0.5 size-4 rounded border-border"
                    />
                    <span>
                      {item.label}
                      {item.critical ? (
                        <span className="ml-1 text-[10px] font-semibold text-danger-foreground">
                          (Critical)
                        </span>
                      ) : null}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {hasCriticalFailureSelected ? (
              <div
                role="alert"
                className="rounded-xl border border-danger/60 bg-danger/10 p-3 text-xs font-medium text-danger-foreground"
              >
                Critical safety defect detected: submitting will automatically
                open a Tier 1 Breakdown Incident (LOTO required) and lock{" "}
                {vehicle.registration} in Awaiting Inspection safety hold.
              </div>
            ) : null}

            <div className="space-y-1">
              <label htmlFor="daily-sup" className="text-xs font-medium">
                Site Supervisor digital sign-off (Full name)
              </label>
              <Input
                id="daily-sup"
                required
                placeholder="e.g. Ama Yeboah (Site Supervisor)"
                value={supervisorName}
                onChange={(e) => setSupervisorName(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="daily-notes" className="text-xs font-medium">
                Operator notes (optional)
              </label>
              <Textarea
                id="daily-notes"
                rows={2}
                placeholder="Note fluid top-ups, noises, or observed leaks..."
                value={dailyNotes}
                onChange={(e) => setDailyNotes(e.target.value)}
              />
            </div>

            {errorMsg ? (
              <p role="alert" className="text-xs text-danger-foreground">
                {errorMsg}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={dailyBusy}
                onClick={() => setDailyOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={hasCriticalFailureSelected ? "destructive" : "default"}
                disabled={dailyBusy}
              >
                {dailyBusy
                  ? "Submitting…"
                  : hasCriticalFailureSelected
                    ? "Submit & trigger safety hold"
                    : "Submit daily check"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Yard Preservation Dialog */}
      <Dialog open={yardOpen} onOpenChange={setYardOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl p-card sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Log yard preservation — {vehicle.registration}
            </DialogTitle>
            <DialogDescription>
              Record idle asset rust-proofing, shelter storage, periodic engine
              turn, and fluid sampling per SOP Phase 1.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => void handleSaveYardPreservation(e)}
            className="space-y-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <DriveCoreDateField
                label="Check date"
                value={yardDate}
                onChange={setYardDate}
              />
              <div className="space-y-1">
                <label htmlFor="yard-hrs" className="text-xs font-medium">
                  Engine hours at check
                </label>
                <Input
                  id="yard-hrs"
                  inputMode="decimal"
                  value={yardHours}
                  onChange={(e) => setYardHours(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-2 rounded-xl border bg-muted/20 p-3 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={rustProofingOk}
                  onChange={(e) => setRustProofingOk(e.target.checked)}
                />
                Rust-proofing / corrosion coat OK
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={shelterStorageOk}
                  onChange={(e) => setShelterStorageOk(e.target.checked)}
                />
                Covered yard / shelter storage OK
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={engineTurnOk}
                  onChange={(e) => setEngineTurnOk(e.target.checked)}
                />
                Periodic engine turn-over completed
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={fluidSamplingOk}
                  onChange={(e) => setFluidSamplingOk(e.target.checked)}
                />
                Fluid / hydraulic lab sample clean
              </label>
            </div>

            <div className="space-y-1">
              <label htmlFor="yard-notes" className="text-xs font-medium">
                Preservation notes (optional)
              </label>
              <Textarea
                id="yard-notes"
                rows={2}
                placeholder="Battery trickle charge, desiccant caps, hydraulic rod grease..."
                value={yardNotes}
                onChange={(e) => setYardNotes(e.target.value)}
              />
            </div>

            {errorMsg ? (
              <p role="alert" className="text-xs text-danger-foreground">
                {errorMsg}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={yardBusy}
                onClick={() => setYardOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={yardBusy}>
                {yardBusy ? "Saving…" : "Save preservation log"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
