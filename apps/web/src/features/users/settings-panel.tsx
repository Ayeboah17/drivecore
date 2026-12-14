"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Gauge,
  Mail,
  Percent,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Target,
} from "lucide-react";
import { useSession } from "@/features/auth/session-provider";
import { useLiveContext } from "@/features/live/context";
import {
  getCompanySettings,
  updateCompanySettings,
} from "@/features/quotations/service";
import { ApiError, errorText } from "@/lib/api/client";
import {
  canManageCompanySettings,
  type CompanySettings,
  type DistanceUnit,
  type FuelEfficiencyUnit,
  type VolumeUnit,
  type WeightUnit,
} from "@/lib/api/contracts";
import {
  humanizeFieldLabel,
  humanizeFieldMessage,
} from "@/lib/api/error-format";
import { StatePanel } from "@/components/layout/state-panel";
import { Button } from "@/components/ui/button";
import { DriveCoreSelect } from "@/components/ui/drivecore-select";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ApprovalThresholdsCard } from "@/features/srs-parity/approval-thresholds-card";
import { CompanyPolicySettingsCard } from "@/features/users/company-policy-settings-card";
import { EmailSettingsCard } from "@/features/users/email-settings-card";

type SettingsSection =
  | "financial"
  | "policies"
  | "operations"
  | "security"
  | "approvals"
  | "email";

const SETTINGS_SECTIONS: {
  id: SettingsSection;
  label: string;
  description: string;
  icon: typeof Percent;
}[] = [
  {
    id: "financial",
    label: "Financial & Tax",
    description: "VAT rate and quotation discount threshold",
    icon: Percent,
  },
  {
    id: "policies",
    label: "Policies & SLA Targets",
    description: "Discount bands, settlement defaults & KPI targets",
    icon: Target,
  },
  {
    id: "operations",
    label: "Units & Operations",
    description: "Display units and inspection photo rules",
    icon: Gauge,
  },
  {
    id: "security",
    label: "Security & 2FA",
    description: "Two-factor policy for privileged roles",
    icon: ShieldCheck,
  },
  {
    id: "approvals",
    label: "Approval Thresholds",
    description: "7-type commercial and finance approval limits",
    icon: SlidersHorizontal,
  },
  {
    id: "email",
    label: "Email & SMTP",
    description: "Outgoing mail server for invitations and alerts",
    icon: Mail,
  },
];

const CURRENCY_OPTIONS = [
  { value: "GHC", label: "Ghana Cedi (GHC)" },
  { value: "USD", label: "US Dollar (USD)" },
  { value: "EUR", label: "Euro (EUR)" },
] as const;

type SupportedCurrency = (typeof CURRENCY_OPTIONS)[number]["value"];

function normalizeCurrencyOption(raw: string | undefined): SupportedCurrency {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "USD") return "USD";
  if (upper === "EUR") return "EUR";
  return "GHC";
}

function SettingsCoreForm({
  section,
  initial,
  currency,
  canEdit,
  notice,
  onSaved,
}: {
  section: "financial" | "operations" | "security";
  initial: CompanySettings;
  currency: string;
  canEdit: boolean;
  notice: string;
  onSaved: (msg: string) => void;
}) {
  const scope = useLiveContext();
  const session = useSession();
  const formId = useId();
  const initialCurrency = normalizeCurrencyOption(currency);
  const [selectedCurrency, setSelectedCurrency] =
    useState<SupportedCurrency>(initialCurrency);
  const [vat, setVat] = useState(String(initial.vat_rate_pct));
  const [threshold, setThreshold] = useState(
    String(initial.discount_approval_threshold_pct),
  );
  const [fuelUnit, setFuelUnit] = useState<FuelEfficiencyUnit>(
    initial.fuel_efficiency_unit ?? "l_per_100km",
  );
  const [distUnit, setDistUnit] = useState<DistanceUnit>(
    initial.distance_unit ?? "km",
  );
  const [volUnit, setVolUnit] = useState<VolumeUnit>(
    initial.volume_unit ?? "l",
  );
  const [weightUnit, setWeightUnit] = useState<WeightUnit>(
    initial.weight_unit ?? "kg",
  );
  const [requirePhotos, setRequirePhotos] = useState(
    Boolean(initial.require_inspection_photos),
  );
  const [require2fa, setRequire2fa] = useState(
    Boolean(initial.require_2fa_for_privileged),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const lock = useRef(false);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      controller.current?.abort();
    };
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canEdit || lock.current) return;
    const vatNum = Number(vat);
    const thresholdNum = Number(threshold);
    if (
      vat.trim() === "" ||
      Number.isNaN(vatNum) ||
      vatNum < 0 ||
      vatNum > 100
    ) {
      setError(new Error("Enter a VAT rate between 0 and 100%."));
      return;
    }
    if (
      threshold.trim() === "" ||
      Number.isNaN(thresholdNum) ||
      thresholdNum < 0 ||
      thresholdNum > 100
    ) {
      setError(
        new Error("Enter a discount approval threshold between 0 and 100%."),
      );
      return;
    }

    lock.current = true;
    setBusy(true);
    setError(null);
    controller.current = new AbortController();
    try {
      await updateCompanySettings(
        scope.companyId,
        {
          currency: selectedCurrency,
          vat_rate_pct: vatNum,
          discount_approval_threshold_pct: thresholdNum,
          fuel_efficiency_unit: fuelUnit,
          distance_unit: distUnit,
          volume_unit: volUnit,
          weight_unit: weightUnit,
          require_inspection_photos: requirePhotos,
          require_2fa_for_privileged: require2fa,
        },
        controller.current.signal,
      );
      const label =
        section === "financial"
          ? "Financial & tax settings updated."
          : section === "operations"
            ? "Units & operational settings updated."
            : "Security & 2FA policy updated.";
      onSaved(label);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        session.expire();
      }
      setError(failure);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <form
      noValidate
      aria-busy={busy}
      onSubmit={(e) => {
        void handleSubmit(e);
      }}
      className="dc-shadow-card max-w-2xl space-y-5 rounded-2xl border border-border/80 bg-surface p-card"
    >
      {section === "financial" ? (
        <>
          <div className="space-y-1 border-b border-border/70 pb-4">
            <h2 className="flex items-center gap-2 text-section-heading">
              <Percent className="size-4 text-link" aria-hidden="true" />
              Financial &amp; Tax Settings
            </h2>
            <p className="text-xs text-muted-foreground">
              Applied to new quotations and invoices for {scope.company?.name} (
              {currency}). Existing quotations keep their snapshotted rates.
            </p>
          </div>

          <fieldset
            disabled={!canEdit || busy}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="space-y-1.5 sm:col-span-2">
              <span className="block text-sm font-medium">
                Company currency
              </span>
              <DriveCoreSelect
                ariaLabel="Company currency"
                value={selectedCurrency}
                onValueChange={(v) =>
                  setSelectedCurrency(v as SupportedCurrency)
                }
                options={[...CURRENCY_OPTIONS]}
              />
              {selectedCurrency !== initialCurrency ? (
                <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                  Applies to display and new records across this company.
                  Existing posted invoices and ledger amounts are not
                  FX-converted.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Default currency shown to all users in this company (GHC, USD,
                  or EUR).
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`${formId}-vat`} className="text-sm font-medium">
                VAT rate (%)
              </label>
              <Input
                id={`${formId}-vat`}
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={vat}
                onChange={(e) => setVat(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Applied after discount on new quotations.
              </p>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor={`${formId}-threshold`}
                className="text-sm font-medium"
              >
                Discount approval threshold (%)
              </label>
              <Input
                id={`${formId}-threshold`}
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Discounts strictly above this percentage require Finance or
                Admin approval.
              </p>
            </div>
          </fieldset>
        </>
      ) : section === "operations" ? (
        <>
          <div className="space-y-1 border-b border-border/70 pb-4">
            <h2 className="flex items-center gap-2 text-section-heading">
              <Gauge className="size-4 text-link" aria-hidden="true" />
              Units &amp; Operational Policies
            </h2>
            <p className="text-xs text-muted-foreground">
              Records are stored canonically in metric (km, L, kg) and converted
              instantly in your browser.
            </p>
          </div>

          <fieldset
            disabled={!canEdit || busy}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="space-y-1.5">
              <span className="block text-sm font-medium">
                Fuel efficiency unit
              </span>
              <DriveCoreSelect
                ariaLabel="Fuel efficiency unit"
                value={fuelUnit}
                onValueChange={(v) => setFuelUnit(v as FuelEfficiencyUnit)}
                options={[
                  { value: "l_per_100km", label: "L/100km (default)" },
                  { value: "km_per_l", label: "km/L" },
                  { value: "mpg_us", label: "MPG (US)" },
                  { value: "mpg_uk", label: "MPG (UK)" },
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <span className="block text-sm font-medium">Distance unit</span>
              <DriveCoreSelect
                ariaLabel="Distance unit"
                value={distUnit}
                onValueChange={(v) => setDistUnit(v as DistanceUnit)}
                options={[
                  { value: "km", label: "Kilometres (km)" },
                  { value: "mi", label: "Miles (mi)" },
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <span className="block text-sm font-medium">
                Fuel volume unit
              </span>
              <DriveCoreSelect
                ariaLabel="Fuel volume unit"
                value={volUnit}
                onValueChange={(v) => setVolUnit(v as VolumeUnit)}
                options={[
                  { value: "l", label: "Litres (L)" },
                  { value: "gal_us", label: "US Gallons (gal)" },
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <span className="block text-sm font-medium">Weight unit</span>
              <DriveCoreSelect
                ariaLabel="Weight unit"
                value={weightUnit}
                onValueChange={(v) => setWeightUnit(v as WeightUnit)}
                options={[
                  { value: "kg", label: "Kilograms (kg)" },
                  { value: "lb", label: "Pounds (lb)" },
                ]}
              />
            </div>

            <label className="flex items-center gap-2.5 rounded-xl border bg-muted/20 p-3 text-xs text-foreground sm:col-span-2">
              <input
                type="checkbox"
                checked={requirePhotos}
                onChange={(e) => setRequirePhotos(e.target.checked)}
                className="size-3.5 rounded border"
              />
              Require inspection photos before completing handover/return
            </label>
          </fieldset>
        </>
      ) : (
        <>
          <div className="space-y-1 border-b border-border/70 pb-4">
            <h2 className="flex items-center gap-2 text-section-heading">
              <ShieldCheck className="size-4 text-link" aria-hidden="true" />
              Security &amp; Two-Factor Policy (SRS §25)
            </h2>
            <p className="text-xs text-muted-foreground">
              Enforce strong multi-factor authentication for executive,
              financial, and administrative accounts.
            </p>
          </div>

          <fieldset disabled={!canEdit || busy} className="space-y-3">
            <label className="flex items-start gap-2.5 rounded-xl border bg-muted/20 p-3.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={require2fa}
                onChange={(e) => setRequire2fa(e.target.checked)}
                className="mt-0.5 size-3.5 rounded border"
              />
              <span>
                <strong className="text-foreground">
                  Require TOTP 2FA for privileged roles
                </strong>{" "}
                (CEO, General Manager, Finance Manager, Credit Control Manager,
                System Administrator). Unenrolled privileged users are prompted
                to configure 2FA on /account before accessing workspaces.
              </span>
            </label>
          </fieldset>
        </>
      )}

      {notice ? (
        <p
          role="status"
          className="rounded-xl border border-success/40 bg-success/10 px-3 py-2 text-xs text-success-foreground"
        >
          {notice}
        </p>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="space-y-1 rounded-xl border border-danger bg-danger/10 p-3 text-sm text-danger-foreground"
        >
          <p>{errorText(error)}</p>
          {error instanceof ApiError && error.status === 422 ? (
            <ul className="list-disc pl-4 text-xs">
              {Object.entries(error.fields).map(([field, msgs]) => (
                <li key={field}>
                  {humanizeFieldLabel(field)}:{" "}
                  {msgs.map(humanizeFieldMessage).join(" ")}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {canEdit ? (
        <div className="flex justify-end">
          <Button type="submit" disabled={busy} className="gap-1.5">
            <Save className="size-4" aria-hidden="true" />
            {busy ? "Saving…" : "Save settings"}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

export function FinancialSettingsPanel() {
  const scope = useLiveContext();
  const { user } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const client = useQueryClient();
  const [notice, setNotice] = useState("");
  const canEdit = !!user && canManageCompanySettings(user, scope.companyId);

  const rawSection = searchParams.get("section") as SettingsSection | null;
  const activeSection: SettingsSection = SETTINGS_SECTIONS.some(
    (s) => s.id === rawSection,
  )
    ? (rawSection as SettingsSection)
    : "financial";

  function selectSection(next: SettingsSection) {
    setNotice("");
    const sp = new URLSearchParams(searchParams.toString());
    sp.set("tab", "settings");
    sp.set("section", next);
    router.replace(`/companies/${scope.companyId}/users?${sp.toString()}`, {
      scroll: false,
    });
  }

  const query = useQuery({
    queryKey: [...scope.key, "company-settings"],
    queryFn: ({ signal }) => getCompanySettings(scope.companyId, signal),
    staleTime: 0,
  });

  if (query.isPending) {
    return (
      <div role="status" className="max-w-3xl space-y-3">
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    );
  }

  if (query.error || !query.data) {
    return (
      <StatePanel
        title="Company settings unavailable"
        onRetry={() => {
          void query.refetch();
        }}
      >
        {errorText(query.error)}
      </StatePanel>
    );
  }

  const formKey = `${activeSection}:${query.data.company_id}:${query.data.currency ?? ""}:${query.data.vat_rate_pct}:${query.data.discount_approval_threshold_pct}:${query.data.fuel_efficiency_unit}:${query.data.distance_unit}:${query.data.volume_unit}:${query.data.weight_unit}:${query.data.require_inspection_photos}:${query.data.require_2fa_for_privileged}`;

  return (
    <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
      {/* Section Navigation Rail */}
      <nav
        aria-label="Company settings sections"
        className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
      >
        {SETTINGS_SECTIONS.map((item) => {
          const Icon = item.icon;
          const selected = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={selected ? "page" : undefined}
              onClick={() => selectSection(item.id)}
              className={`flex shrink-0 items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                selected
                  ? "border-primary/30 bg-surface text-foreground shadow-xs"
                  : "border-transparent bg-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              }`}
            >
              <Icon
                className={`mt-0.5 size-4 shrink-0 ${
                  selected ? "text-primary" : "text-muted-foreground"
                }`}
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block text-xs font-semibold">{item.label}</span>
                <span className="hidden text-[11px] text-muted-foreground lg:block">
                  {item.description}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* Active Settings Section Panel */}
      <div className="min-w-0">
        {activeSection === "policies" ? (
          <CompanyPolicySettingsCard
            key={`policies:${query.data.company_id}:${JSON.stringify(query.data.discount_approval_bands)}:${JSON.stringify(query.data.return_settlement_defaults)}`}
            initial={query.data}
            currency={query.data.currency || scope.company?.currency || "GHC"}
            canEdit={canEdit}
            notice={notice}
            onSaved={(msg) => {
              setNotice(msg);
              void client.invalidateQueries({
                queryKey: [...scope.key, "company-settings"],
              });
            }}
          />
        ) : activeSection === "approvals" ? (
          <ApprovalThresholdsCard canEdit={canEdit} />
        ) : activeSection === "email" ? (
          <EmailSettingsCard canEdit={canEdit} />
        ) : (
          <SettingsCoreForm
            key={formKey}
            section={activeSection}
            initial={query.data}
            currency={query.data.currency || scope.company?.currency || "GHC"}
            canEdit={canEdit}
            notice={notice}
            onSaved={(msg) => {
              setNotice(msg);
              void client.invalidateQueries({
                queryKey: [...scope.key, "company-settings"],
              });
              void client.invalidateQueries({
                queryKey: ["live", "company-settings", scope.companyId],
              });
              void client.invalidateQueries({
                predicate: (q) =>
                  q.queryKey[0] === "live" && q.queryKey[3] === "directory",
              });
            }}
          />
        )}
      </div>
    </div>
  );
}
