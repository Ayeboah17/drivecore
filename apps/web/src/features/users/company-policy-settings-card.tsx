"use client";

import { useState } from "react";
import { Plus, Save, SlidersHorizontal, Target, Trash2 } from "lucide-react";
import { useLiveContext } from "@/features/live/context";
import { updateCompanySettings } from "@/features/quotations/service";
import { errorText } from "@/lib/api/client";
import {
  parseMajorToMinor,
  type CompanySettings,
  type DiscountApprovalBand,
} from "@/lib/api/contracts";

const minorToMajor = (minor: number) => (minor / 100).toFixed(2);
import { Button } from "@/components/ui/button";
import { DriveCoreSelect } from "@/components/ui/drivecore-select";
import { Input } from "@/components/ui/input";

const BAND_ROLE_OPTIONS = [
  { value: "__none__", label: "No approval required" },
  { value: "commercial-manager", label: "Commercial Manager" },
  { value: "general-manager", label: "General Manager" },
  { value: "legal-compliance", label: "Legal & Compliance" },
  { value: "finance-manager", label: "Finance Manager" },
  { value: "credit-control-manager", label: "Credit Control Manager" },
  { value: "operations-manager", label: "Operations Manager" },
  { value: "maintenance-manager", label: "Maintenance Manager" },
  { value: "coo", label: "COO" },
  { value: "ceo", label: "CEO" },
  { value: "board-member", label: "Board of Directors" },
  { value: "system-administrator", label: "System Administrator" },
] as const;

const UNIT_GROUPS: ReadonlyArray<{
  id: string;
  title: string;
  units: readonly string[];
}> = [
  { id: "pct", title: "KPI Percentage Targets (%)", units: ["percent"] },
  {
    id: "hrs",
    title: "Turnaround & SLA Hours",
    units: ["hours", "business_hours"],
  },
  {
    id: "days",
    title: "Calendar & Business-Day Deadlines",
    units: ["days", "business_days", "day_of_month"],
  },
  {
    id: "tiers",
    title: "4-Tier Breakdown SLA Deadlines (Minutes)",
    units: ["minutes"],
  },
];

function formatUnitHint(unit: string): string {
  switch (unit) {
    case "percent":
      return "%";
    case "hours":
      return "hrs";
    case "business_hours":
      return "bus. hrs";
    case "days":
      return "days";
    case "business_days":
      return "bus. days";
    case "day_of_month":
      return "day of mo.";
    case "minutes":
      return "min";
    default:
      return unit;
  }
}

export function CompanyPolicySettingsCard({
  initial,
  currency,
  canEdit,
  notice,
  onSaved,
}: {
  initial: CompanySettings;
  currency: string;
  canEdit: boolean;
  notice?: string;
  onSaved: (msg: string) => void;
}) {
  const scope = useLiveContext();

  // 1. Discount Approval Bands
  const [bands, setBands] = useState<DiscountApprovalBand[]>(
    initial.discount_approval_bands ?? [],
  );
  // 2. Return Settlement Defaults
  const defs = initial.return_settlement_defaults ?? {};
  const [dailyKmLimit, setDailyKmLimit] = useState(
    defs.daily_km_limit != null ? String(defs.daily_km_limit) : "",
  );
  const [dailyHoursLimit, setDailyHoursLimit] = useState(
    defs.daily_hours_limit != null ? String(defs.daily_hours_limit) : "",
  );
  const [excessKmRate, setExcessKmRate] = useState(
    defs.excess_km_rate_minor != null
      ? minorToMajor(defs.excess_km_rate_minor)
      : "",
  );
  const [excessHoursRate, setExcessHoursRate] = useState(
    defs.excess_hours_rate_minor != null
      ? minorToMajor(defs.excess_hours_rate_minor)
      : "",
  );
  const [fuelShortageRate, setFuelShortageRate] = useState(
    defs.fuel_shortage_pct_rate_minor != null
      ? minorToMajor(defs.fuel_shortage_pct_rate_minor)
      : "",
  );
  const [lateHourlyRate, setLateHourlyRate] = useState(
    defs.late_return_hourly_minor != null
      ? minorToMajor(defs.late_return_hourly_minor)
      : "",
  );

  // 3. Operational Targets
  const targetDefs = initial.operational_target_definitions ?? {};
  const [targetValues, setTargetValues] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const key of Object.keys(targetDefs)) {
      const v = initial.operational_targets?.[key];
      out[key] = v != null ? String(v) : "";
    }
    return out;
  });

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function saveDiscountBands() {
    if (!canEdit || busyKey) return;
    let prev = -1;
    for (let i = 0; i < bands.length; i++) {
      const pct = Number(bands[i].up_to_pct);
      if (Number.isNaN(pct) || pct <= prev || pct > 100) {
        setError(
          `Band #${i + 1}: "Up to %" must be strictly increasing between 0 and 100.`,
        );
        return;
      }
      prev = pct;
    }
    if (bands.length > 0 && prev !== 100) {
      setError("The final discount approval band must end at 100%.");
      return;
    }
    setBusyKey("bands");
    setError(null);
    const ac = new AbortController();
    try {
      await updateCompanySettings(
        scope.companyId,
        {
          discount_approval_bands: bands.map((b) => ({
            up_to_pct: Number(b.up_to_pct),
            approver_role: b.approver_role || null,
          })),
        },
        ac.signal,
      );
      onSaved("Discount approval bands updated.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyKey(null);
    }
  }

  async function saveSettlementDefaults() {
    if (!canEdit || busyKey) return;
    const parseOptInt = (v: string) => {
      if (!v.trim()) return null;
      const n = Number(v);
      return Number.isInteger(n) && n >= 0 ? n : undefined;
    };
    const parseOptMoney = (v: string) => {
      if (!v.trim()) return null;
      const m = parseMajorToMinor(v);
      return m !== null && m >= 0 ? m : undefined;
    };
    const dKm = parseOptInt(dailyKmLimit);
    const dHrs = dailyHoursLimit.trim() ? Number(dailyHoursLimit) : null;
    const kmRate = parseOptMoney(excessKmRate);
    const hrRate = parseOptMoney(excessHoursRate);
    const fuelRate = parseOptMoney(fuelShortageRate);
    const lateRate = parseOptMoney(lateHourlyRate);
    if (
      dKm === undefined ||
      (dHrs !== null && (Number.isNaN(dHrs) || dHrs < 0)) ||
      kmRate === undefined ||
      hrRate === undefined ||
      fuelRate === undefined ||
      lateRate === undefined
    ) {
      setError("Enter valid non-negative numbers for return settlement defaults.");
      return;
    }
    setBusyKey("settlement");
    setError(null);
    const ac = new AbortController();
    try {
      await updateCompanySettings(
        scope.companyId,
        {
          return_settlement_defaults: {
            daily_km_limit: dKm,
            daily_hours_limit: dHrs,
            excess_km_rate_minor: kmRate,
            excess_hours_rate_minor: hrRate,
            fuel_shortage_pct_rate_minor: fuelRate,
            late_return_hourly_minor: lateRate,
          },
        },
        ac.signal,
      );
      onSaved("Return settlement default rates updated.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyKey(null);
    }
  }

  async function saveOperationalTargets() {
    if (!canEdit || busyKey) return;
    const payload: Record<string, number | null> = {};
    for (const [key, def] of Object.entries(targetDefs)) {
      const raw = (targetValues[key] ?? "").trim();
      if (!raw) {
        payload[key] = null;
        continue;
      }
      const num = Number(raw);
      if (
        Number.isNaN(num) ||
        num < def.min ||
        num > def.max ||
        (def.integer && !Number.isInteger(num))
      ) {
        setError(
          `${def.label} must be ${def.integer ? "a whole number" : "a number"} between ${def.min} and ${def.max}.`,
        );
        return;
      }
      payload[key] = num;
    }
    setBusyKey("targets");
    setError(null);
    const ac = new AbortController();
    try {
      await updateCompanySettings(
        scope.companyId,
        { operational_targets: payload },
        ac.signal,
      );
      onSaved("Operational & SLA targets updated.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyKey(null);
    }
  }

  const defEntries = Object.entries(targetDefs);

  return (
    <div className="max-w-3xl space-y-6">
      {notice ? (
        <div
          role="status"
          className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-success-foreground"
        >
          {notice}
        </div>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger-foreground"
        >
          {error}
        </div>
      ) : null}

      {/* 1. Discount Approval Bands */}
      <section className="dc-shadow-card space-y-4 rounded-2xl border border-border/80 bg-surface p-card">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-section-heading">
              <SlidersHorizontal className="size-4 text-link" aria-hidden="true" />
              Discount Approval Bands
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Configure strictly increasing quotation discount tiers ending at
              100%. Applied automatically to new quotations.
            </p>
          </div>
          {canEdit ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setBands([
                    { up_to_pct: 5, approver_role: "commercial-manager" },
                    { up_to_pct: 15, approver_role: "general-manager" },
                    { up_to_pct: 100, approver_role: "legal-compliance" },
                  ])
                }
              >
                Load SOP 5 / 15 / 100%
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setBands((prev) => [
                    ...prev,
                    { up_to_pct: 100, approver_role: "general-manager" },
                  ])
                }
                className="gap-1"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add band
              </Button>
            </div>
          ) : null}
        </div>

        {bands.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No custom discount bands configured (falls back to the single
            discount threshold in Financial &amp; Tax).
          </p>
        ) : (
          <div className="space-y-2">
            {bands.map((band, idx) => (
              <div
                key={idx}
                className="grid items-center gap-2 rounded-xl border border-border/70 bg-muted/20 p-2.5 sm:grid-cols-[130px_1fr_auto]"
              >
                <div className="space-y-1">
                  <label
                    htmlFor={`band-pct-${idx}`}
                    className="text-[11px] font-medium text-muted-foreground"
                  >
                    Up to (%)
                  </label>
                  <Input
                    id={`band-pct-${idx}`}
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    disabled={!canEdit || busyKey !== null}
                    value={String(band.up_to_pct)}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setBands((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, up_to_pct: val } : item,
                        ),
                      );
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Required Approver Role
                  </span>
                  <DriveCoreSelect
                    ariaLabel={`Band ${idx + 1} approver role`}
                    disabled={!canEdit || busyKey !== null}
                    value={band.approver_role ?? "__none__"}
                    onValueChange={(v) =>
                      setBands((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                approver_role: v === "__none__" ? null : v,
                              }
                            : item,
                        ),
                      )
                    }
                    options={[...BAND_ROLE_OPTIONS]}
                  />
                </div>
                {canEdit ? (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove band ${idx + 1}`}
                    onClick={() =>
                      setBands((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="mt-4 text-muted-foreground hover:text-danger-foreground"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}

        {canEdit ? (
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={busyKey !== null}
              onClick={() => void saveDiscountBands()}
              className="gap-1.5"
            >
              <Save className="size-3.5" aria-hidden="true" />
              {busyKey === "bands" ? "Saving…" : "Save discount bands"}
            </Button>
          </div>
        ) : null}
      </section>

      {/* 2. Return Settlement Defaults */}
      <section className="dc-shadow-card space-y-4 rounded-2xl border border-border/80 bg-surface p-card">
        <div className="border-b border-border/70 pb-3">
          <h2 className="text-section-heading">
            Phase 7 Return Settlement Defaults
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Default allowances and variance surcharge rates ({currency}) used
            when a rental has no rate-card override.
          </p>
        </div>

        <fieldset
          disabled={!canEdit || busyKey !== null}
          className="grid gap-3 sm:grid-cols-2"
        >
          <div className="space-y-1">
            <label htmlFor="rsd-daily-km" className="text-xs font-medium">
              Daily km allowance
            </label>
            <Input
              id="rsd-daily-km"
              inputMode="numeric"
              placeholder="250"
              value={dailyKmLimit}
              onChange={(e) => setDailyKmLimit(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="rsd-daily-hrs" className="text-xs font-medium">
              Daily operating-hours allowance
            </label>
            <Input
              id="rsd-daily-hrs"
              inputMode="decimal"
              placeholder="10"
              value={dailyHoursLimit}
              onChange={(e) => setDailyHoursLimit(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="rsd-km-rate" className="text-xs font-medium">
              Excess km rate ({currency})
            </label>
            <Input
              id="rsd-km-rate"
              inputMode="decimal"
              placeholder="4.50"
              value={excessKmRate}
              onChange={(e) => setExcessKmRate(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="rsd-hr-rate" className="text-xs font-medium">
              Excess engine-hour rate ({currency})
            </label>
            <Input
              id="rsd-hr-rate"
              inputMode="decimal"
              placeholder="250.00"
              value={excessHoursRate}
              onChange={(e) => setExcessHoursRate(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="rsd-fuel-rate" className="text-xs font-medium">
              Fuel shortage rate per 1% ({currency})
            </label>
            <Input
              id="rsd-fuel-rate"
              inputMode="decimal"
              placeholder="15.00"
              value={fuelShortageRate}
              onChange={(e) => setFuelShortageRate(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="rsd-late-rate" className="text-xs font-medium">
              Late return hourly fee ({currency})
            </label>
            <Input
              id="rsd-late-rate"
              inputMode="decimal"
              placeholder="150.00"
              value={lateHourlyRate}
              onChange={(e) => setLateHourlyRate(e.target.value)}
            />
          </div>
        </fieldset>

        {canEdit ? (
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={busyKey !== null}
              onClick={() => void saveSettlementDefaults()}
              className="gap-1.5"
            >
              <Save className="size-3.5" aria-hidden="true" />
              {busyKey === "settlement" ? "Saving…" : "Save settlement defaults"}
            </Button>
          </div>
        ) : null}
      </section>

      {/* 3. Operational & SLA Targets */}
      <section className="dc-shadow-card space-y-4 rounded-2xl border border-border/80 bg-surface p-card">
        <div className="border-b border-border/70 pb-3">
          <h2 className="flex items-center gap-2 text-section-heading">
            <Target className="size-4 text-link" aria-hidden="true" />
            Operational &amp; SLA Targets
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Company-level KPI benchmarks and breakdown SLA deadlines driving
            dashboards and escalations.
          </p>
        </div>

        {defEntries.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Operational target definitions were not returned by the server.
          </p>
        ) : (
          <div className="space-y-3">
            {UNIT_GROUPS.map((group) => {
              const items = defEntries.filter(([, d]) =>
                group.units.includes(d.unit),
              );
              if (items.length === 0) return null;
              return (
                <details
                  key={group.id}
                  open={group.id === "pct"}
                  className="rounded-xl border border-border/70 bg-muted/15 p-3"
                >
                  <summary className="cursor-pointer text-xs font-semibold">
                    {group.title} ({items.length})
                  </summary>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {items.map(([key, def]) => (
                      <div key={key} className="space-y-1">
                        <label
                          htmlFor={`target-${key}`}
                          className="flex items-center justify-between text-xs font-medium"
                        >
                          <span>{def.label}</span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {formatUnitHint(def.unit)}
                          </span>
                        </label>
                        <Input
                          id={`target-${key}`}
                          type="number"
                          min={def.min}
                          max={def.max}
                          step={def.integer ? 1 : "any"}
                          disabled={!canEdit || busyKey !== null}
                          value={targetValues[key] ?? ""}
                          onChange={(e) =>
                            setTargetValues((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>
                </details>
              );
            })}
          </div>
        )}

        {canEdit && defEntries.length > 0 ? (
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={busyKey !== null}
              onClick={() => void saveOperationalTargets()}
              className="gap-1.5"
            >
              <Save className="size-3.5" aria-hidden="true" />
              {busyKey === "targets" ? "Saving…" : "Save operational targets"}
            </Button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
