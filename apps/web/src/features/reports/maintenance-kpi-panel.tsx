"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Archive,
  Download,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { useLiveContext } from "@/features/live/context";
import { buildExecutiveKpiPackPdf } from "@/features/pdf/styled-pdf-builder";
import { errorText } from "@/lib/api/client";
import { formatMoneyMinor } from "@/lib/api/contracts";
import { PlateTag, StatusDotBadge } from "@/components/data/data-table";
import { StatePanel } from "@/components/layout/state-panel";
import { Button } from "@/components/ui/button";
import { getMaintenanceKpiScorecard } from "./service";

export function MaintenanceKpiPanel() {
  const scope = useLiveContext();
  const currency = scope.company?.currency || "GHC";
  const branchId = scope.branch !== "all" ? scope.branch : undefined;

  const query = useQuery({
    queryKey: [...scope.key, "reports", "maintenance-kpis", branchId ?? "all"],
    queryFn: ({ signal }) =>
      getMaintenanceKpiScorecard(
        { companyId: scope.companyId, branchId },
        signal,
      ),
    staleTime: 0,
  });

  if (query.isPending) {
    return (
      <section className="dc-shadow-card rounded-2xl border bg-surface p-card text-sm text-muted-foreground">
        Loading Executive Maintenance KPI Scorecard…
      </section>
    );
  }
  if (query.error || !query.data) {
    return (
      <StatePanel title="Maintenance KPIs unavailable">
        {errorText(query.error)}
      </StatePanel>
    );
  }

  const k = query.data;
  const kpiCards = [
    {
      label: "Fleet Physical Availability",
      value: `${k.availability_pct}%`,
      target: "Target ≥ 85%",
      pass: k.availability_pct >= 85,
    },
    {
      label: "Preventive Maint Compliance",
      value: `${k.pmc_pct}%`,
      target: "Target ≥ 95%",
      pass: k.pmc_pct >= 95,
    },
    {
      label: "Mean Time Between Failures",
      value: `${k.mtbf_hours} hrs`,
      target: "Target ≥ 150 hrs",
      pass: k.mtbf_hours >= 150,
    },
    {
      label: "Average Mean Time to Repair",
      value: `${k.mttr_hours} hrs`,
      target: "Target ≤ 4 hrs",
      pass: k.mttr_hours <= 4,
    },
    {
      label: "First-Pick Spares Availability",
      value: `${k.first_pick_spares_pct}%`,
      target: "Target ≥ 95%",
      pass: k.first_pick_spares_pct >= 95,
    },
    {
      label: "90-Day Downtime Reduction",
      value: `${k.downtime_reduction_pct}%`,
      target: "Target ≥ 40%",
      pass: k.downtime_reduction_pct >= 40,
    },
  ];

  const replacementFlags = k.asset_economics.filter(
    (a) => a.recommend_replacement,
  );

  function handleExportPdf() {
    const blob = buildExecutiveKpiPackPdf({
      companyName: scope.company?.name ?? `Company #${scope.companyId}`,
      currency,
      reportTitle: "Executive Maintenance KPI Scorecard",
      sopDeadline: "Tuesday, 9:00 AM",
      kpis: k,
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `drivecore-maintenance-kpi-scorecard-co${scope.companyId}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-6">
      {/* Header & PDF Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-section-heading">
            <Activity className="size-4 text-link" aria-hidden="true" />
            SOP Phase 8 Enterprise Maintenance KPI Scorecard
          </h2>
          <p className="text-xs text-muted-foreground">
            Live CMMS reliability, spares availability, RAV cost economics,
            hydraulic/electrical risk watchlists, and external dealer
            scorecards.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleExportPdf}
          className="gap-1.5"
        >
          <Download className="size-3.5" aria-hidden="true" />
          Download Executive KPI PDF
        </Button>
      </div>

      {/* 6 SOP Target Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="dc-shadow-card space-y-2 rounded-2xl border bg-surface p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                {card.label}
              </p>
              <StatusDotBadge tone={card.pass ? "success" : "danger"}>
                {card.pass ? "On Target" : "Below SOP"}
              </StatusDotBadge>
            </div>
            <p className="font-mono text-2xl font-extrabold tabular-nums">
              {card.value}
            </p>
            <p className="text-[11px] text-muted-foreground">{card.target}</p>
          </div>
        ))}
      </div>

      {/* 80/20 Scheduled vs Unscheduled Workload Split */}
      <section className="dc-shadow-card space-y-3 rounded-2xl border bg-surface p-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold">
            Maintenance Workload Mix (SOP Target: 80% Scheduled / 20%
            Unscheduled)
          </h3>
          <span className="font-mono text-xs font-semibold">
            {k.scheduled_pct}% Scheduled · {k.unscheduled_pct}% Unscheduled
          </span>
        </div>
        <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="bg-emerald-500 transition-all"
            style={{ width: `${Math.min(100, Math.max(0, k.scheduled_pct))}%` }}
          />
          <div
            className="bg-amber-500 transition-all"
            style={{
              width: `${Math.min(100, Math.max(0, k.unscheduled_pct))}%`,
            }}
          />
        </div>
      </section>

      {/* Repair-vs-Replacement Alerts */}
      {replacementFlags.length > 0 ? (
        <section
          aria-label="Repair vs Replacement Recommendations"
          className="space-y-2 rounded-2xl border border-warning/50 bg-warning/10 p-4"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-warning-foreground">
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            Automated Repair-vs-Replacement Alert (≥{k.rav_threshold_pct}% of
            Replacement Asset Value)
          </div>
          <div className="space-y-2">
            {replacementFlags.map((item) => (
              <div
                key={item.vehicle_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-surface px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-bold">
                    {item.registration}
                  </span>{" "}
                  · {item.make_model} — Cumulative maintenance{" "}
                  <strong>
                    {formatMoneyMinor(
                      item.cumulative_maintenance_minor,
                      currency,
                    )}
                  </strong>{" "}
                  ({item.maint_pct_of_rav}% of RAV)
                </div>
                <Link
                  href={`/companies/${scope.companyId}/finance?tab=assets&branch=all`}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground hover:opacity-90"
                >
                  <Archive className="size-3" aria-hidden="true" />
                  Initiate 4-Stage Disposal
                </Link>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Hydraulic & Electrical Watchlist + External Dealer Scorecards */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="dc-shadow-card space-y-3 rounded-2xl border bg-surface p-card">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <ShieldAlert className="size-4 text-danger-foreground" aria-hidden="true" />
            Hydraulic &amp; 24V Electrical Risk Watchlist
          </h3>
          {k.hydraulic_electrical_watchlist.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No active hydraulic or electrical risk alerts across the fleet.
            </p>
          ) : (
            <ul className="space-y-2 text-xs">
              {k.hydraulic_electrical_watchlist.map((w) => (
                <li
                  key={w.vehicle_id}
                  className="rounded-xl border border-border/70 bg-muted/20 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/companies/${scope.companyId}/vehicles/${w.vehicle_id}?branch=all`}
                      className="font-mono font-bold text-link hover:underline"
                    >
                      {w.registration} · {w.make_model}
                    </Link>
                    <StatusDotBadge
                      tone={w.risk_level === "high" ? "danger" : "warning"}
                    >
                      {w.risk_system.replaceAll("_", " ")} ({w.open_issues_count})
                    </StatusDotBadge>
                  </div>
                  <p className="mt-1 text-muted-foreground">{w.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="dc-shadow-card space-y-3 rounded-2xl border bg-surface p-card">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Wrench className="size-4 text-link" aria-hidden="true" />
            External Dealer Performance Scorecards
          </h3>
          {k.dealer_scorecards.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No external dealer warranty records found.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border/70">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/30 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Dealer</th>
                    <th className="px-3 py-2 text-right font-semibold">
                      Done / Open
                    </th>
                    <th className="px-3 py-2 text-right font-semibold">
                      Avg Hrs
                    </th>
                    <th className="px-3 py-2 text-right font-semibold">
                      SLA %
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {k.dealer_scorecards.map((d) => (
                    <tr key={d.dealer_name}>
                      <td className="px-3 py-2 font-medium">{d.dealer_name}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {d.completed_work_orders} / {d.open_work_orders}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {d.avg_turnaround_hours}h
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">
                        {d.sla_compliance_pct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Asset Maintenance Cost % of RAV & Category Availability */}
      <section className="dc-shadow-card space-y-3 rounded-2xl border bg-surface p-card">
        <h3 className="text-sm font-bold">
          Asset Maintenance Cost (% of RAV) &amp; Cost per km / Engine Hour
        </h3>
        <div className="overflow-x-auto rounded-xl border border-border/70">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-muted/30 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-semibold">Asset</th>
                <th className="px-3 py-2 text-right font-semibold">RAV</th>
                <th className="px-3 py-2 text-right font-semibold">
                  Cum. Maintenance
                </th>
                <th className="px-3 py-2 text-right font-semibold">% of RAV</th>
                <th className="px-3 py-2 text-right font-semibold">
                  Cost / km or hr
                </th>
                <th className="px-3 py-2 font-semibold">Lifecycle Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {k.asset_economics.map((a) => (
                <tr key={a.vehicle_id}>
                  <td className="px-3 py-2">
                    <Link
                      href={`/companies/${scope.companyId}/vehicles/${a.vehicle_id}?branch=all`}
                      className="inline-flex items-center gap-2 hover:underline"
                    >
                      <PlateTag>{a.registration}</PlateTag>
                      <span>{a.make_model}</span>
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    {formatMoneyMinor(a.replacement_value_minor, currency)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    {formatMoneyMinor(a.cumulative_maintenance_minor, currency)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">
                    {a.maint_pct_of_rav}%
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-muted-foreground">
                    {a.cost_per_hour_minor !== null
                      ? `${formatMoneyMinor(a.cost_per_hour_minor, currency)}/hr`
                      : a.cost_per_km_minor !== null
                        ? `${formatMoneyMinor(a.cost_per_km_minor, currency)}/km`
                        : "—"}
                  </td>
                  <td className="px-3 py-2">
                    <StatusDotBadge
                      tone={a.recommend_replacement ? "danger" : "success"}
                    >
                      {a.recommend_replacement
                        ? "Recommend Replacement"
                        : "Healthy"}
                    </StatusDotBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
