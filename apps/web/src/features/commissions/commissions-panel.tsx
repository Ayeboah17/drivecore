"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  Calculator,
  CheckCircle2,
  Download,
  Landmark,
  Send,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { useSession } from "@/features/auth/session-provider";
import { useLiveContext } from "@/features/live/context";
import { decideApprovalRequest } from "@/features/governance/service";
import { buildCommissionSchedulePdf } from "@/features/pdf/styled-pdf-builder";
import { ApiError, errorText } from "@/lib/api/client";
import {
  can,
  formatMoneyMinor,
  type CommissionRun,
} from "@/lib/api/contracts";
import {
  humanizeFieldLabel,
  humanizeFieldMessage,
} from "@/lib/api/error-format";
import { StatusDotBadge, type StatusDotTone } from "@/components/data/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  calculateCommissionRun,
  finalizeCommissionRun,
  listCommissionRuns,
  listSalesTargets,
  submitCommissionRunForApproval,
} from "./service";

const RUN_STATUS_META: Record<
  CommissionRun["status"],
  { label: string; tone: StatusDotTone }
> = {
  draft: { label: "Draft — Certified by Finance", tone: "warning" },
  pending_approval: { label: "Pending GM Approval", tone: "warning" },
  approved: { label: "GM Approved — Ready for GL", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  finalized: { label: "Finalized & GL Posted", tone: "success" },
};

export function SalesCommissionsPanel() {
  const { user } = useSession();
  const scope = useLiveContext();
  const client = useQueryClient();
  const currency = scope.company?.currency || "GHC";

  const canManage =
    !!user && (user.is_platform_admin || can(user, "invoices.manage"));
  const canGmApprove =
    !!user &&
    (user.is_platform_admin ||
      user.roles.includes("general-manager") ||
      user.roles.includes("company-admin"));

  const [periodLabel, setPeriodLabel] = useState("2026-Q4");
  const [quarterLabel, setQuarterLabel] = useState("2026-Q4");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<unknown>(null);

  const targetsQuery = useQuery({
    queryKey: [...scope.key, "commissions", "targets"],
    queryFn: ({ signal }) => listSalesTargets(scope.companyId, signal),
    staleTime: 0,
  });

  const runsQuery = useQuery({
    queryKey: [...scope.key, "commissions", "runs"],
    queryFn: ({ signal }) => listCommissionRuns(scope.companyId, signal),
    staleTime: 0,
  });

  async function refreshAll() {
    await Promise.all([
      client.invalidateQueries({ queryKey: [...scope.key, "commissions"] }),
      client.invalidateQueries({ queryKey: [...scope.key, "approvals"] }),
      client.invalidateQueries({ queryKey: [...scope.key, "gl"] }),
    ]);
  }

  async function handleCalculate() {
    if (busyKey) return;
    setBusyKey("calculate");
    setError(null);
    setNotice("");
    try {
      const created = await calculateCommissionRun({
        company_id: Number(scope.companyId),
        period_label: periodLabel.trim() || "2026-Q4",
        quarter_label: quarterLabel.trim() || "2026-Q4",
      });
      setNotice(
        `Calculated cash-basis Commission Schedule #${created.id} (${created.lines.length} paid deal(s), grand total ${formatMoneyMinor(created.grand_total_minor, currency)}).`,
      );
      await refreshAll();
    } catch (err) {
      setError(err);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSubmitApproval(runId: number) {
    if (busyKey) return;
    setBusyKey(`submit-${runId}`);
    setError(null);
    try {
      await submitCommissionRunForApproval(runId);
      setNotice(
        `Commission Schedule #${runId} submitted to General Manager for approval.`,
      );
      await refreshAll();
    } catch (err) {
      setError(err);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleGmApprove(run: CommissionRun) {
    if (busyKey || !run.approval_request_id) return;
    setBusyKey(`gm-${run.id}`);
    setError(null);
    try {
      await decideApprovalRequest(run.approval_request_id, "approve", {
        decision_notes: "Verified against SOP ownership splits, caps, and quarterly bonus targets.",
      });
      setNotice(
        `General Manager approved Commission Schedule #${run.id}. Ready for Finance GL posting.`,
      );
      await refreshAll();
    } catch (err) {
      setError(err);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleFinalize(runId: number) {
    if (busyKey) return;
    setBusyKey(`finalize-${runId}`);
    setError(null);
    try {
      const fin = await finalizeCommissionRun(runId);
      setNotice(
        `Finalized Commission Schedule #${fin.id} and posted balanced GL entry #${fin.gl_journal_entry_id ?? "posted"} (Dr 5000 / Cr 2000).`,
      );
      await refreshAll();
    } catch (err) {
      setError(err);
    } finally {
      setBusyKey(null);
    }
  }

  function handleDownloadPdf(run: CommissionRun) {
    const blob = buildCommissionSchedulePdf({
      companyName: scope.company?.name ?? `Company #${scope.companyId}`,
      currency,
      run,
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `drivecore-commission-schedule-${run.id}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice(`Downloaded Certified Commission Schedule PDF (#${run.id}).`);
  }

  const targets = targetsQuery.data ?? [];
  const runs = runsQuery.data ?? [];

  return (
    <div className="space-y-6">
      {/* SOP Policy Strip */}
      <section className="dc-shadow-card space-y-4 rounded-2xl border bg-surface p-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-section-heading">
              <Award className="size-4 text-link" aria-hidden="true" />
              Sales Commissions &amp; Quarterly Bonus Engine
            </h2>
            <p className="text-xs text-muted-foreground">
              Cash-basis accrual on PAID rental principal (excluding VAT &amp;
              deposits): Third-Party 10% Finder / 10% Mgmt (80% company) ·
              Company-Owned 3% Finder / 3% Mgmt · Caps: GHS 50,000 (Vehicles) /
              GHS 100,000 (Excavators &amp; Heavy) · +5% Quarterly Bonus at
              ≥120% target.
            </p>
          </div>
          {canManage ? (
            <div className="flex flex-wrap items-end gap-2">
              <div className="w-28 space-y-1">
                <label
                  htmlFor="comm-period"
                  className="text-[11px] font-semibold text-muted-foreground"
                >
                  Period
                </label>
                <Input
                  id="comm-period"
                  value={periodLabel}
                  onChange={(e) => setPeriodLabel(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="w-28 space-y-1">
                <label
                  htmlFor="comm-quarter"
                  className="text-[11px] font-semibold text-muted-foreground"
                >
                  Quarter
                </label>
                <Input
                  id="comm-quarter"
                  value={quarterLabel}
                  onChange={(e) => setQuarterLabel(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <Button
                type="button"
                size="sm"
                disabled={busyKey !== null}
                onClick={() => {
                  void handleCalculate();
                }}
                className="gap-1.5"
              >
                <Calculator className="size-3.5" aria-hidden="true" />
                {busyKey === "calculate"
                  ? "Calculating…"
                  : "Calculate Commission Run"}
              </Button>
            </div>
          ) : null}
        </div>

        {/* Quarterly Sales Targets */}
        <div className="grid gap-3 sm:grid-cols-2">
          {targets.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/20 p-3 text-xs"
            >
              <div className="space-y-0.5">
                <p className="font-semibold">{t.user_name}</p>
                <p className="font-mono text-[11px] text-muted-foreground">
                  {t.quarter_label} Target:{" "}
                  {formatMoneyMinor(t.target_revenue_minor, currency)} ·
                  Collected:{" "}
                  {formatMoneyMinor(t.collected_revenue_minor, currency)} (
                  {t.achievement_pct}%)
                </p>
              </div>
              <StatusDotBadge tone={t.bonus_eligible ? "success" : "neutral"}>
                {t.bonus_eligible
                  ? "+5% Bonus Qualified (≥120%)"
                  : `${t.achievement_pct}% of target`}
              </StatusDotBadge>
            </div>
          ))}
        </div>
      </section>

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-success bg-success/10 px-4 py-3 text-sm text-success-foreground"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="space-y-1 rounded-2xl border border-danger bg-danger/10 px-4 py-3 text-sm text-danger-foreground"
        >
          <p className="font-semibold">{errorText(error)}</p>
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

      {/* Commission Runs */}
      {runs.length === 0 ? (
        <section className="dc-shadow-card rounded-2xl border bg-surface p-card text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <TrendingUp className="size-4 text-muted-foreground" aria-hidden="true" />
            <span>
              No commission schedules generated yet. Click{" "}
              <strong>Calculate Commission Run</strong> to compute cash-basis
              commissions from collected rental invoices.
            </span>
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {runs.map((run) => {
            const meta = RUN_STATUS_META[run.status];
            return (
              <section
                key={run.id}
                aria-label={`Commission Schedule #${run.id}`}
                className="dc-shadow-card space-y-4 rounded-2xl border bg-surface p-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold">
                        Commission Schedule #{run.id} · {run.period_label}
                      </h3>
                      <StatusDotBadge tone={meta.tone}>{meta.label}</StatusDotBadge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Calculated by {run.calculated_by_name ?? "Finance"} ·{" "}
                      {run.lines.length} paid deal(s)
                      {run.gl_journal_entry_id
                        ? ` · GL JE #${run.gl_journal_entry_id} (Dr 5000 / Cr 2000)`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownloadPdf(run)}
                      className="gap-1.5"
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                      Certified Schedule PDF
                    </Button>
                    {canManage &&
                    (run.status === "draft" || run.status === "rejected") ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyKey !== null}
                        onClick={() => {
                          void handleSubmitApproval(run.id);
                        }}
                        className="gap-1.5"
                      >
                        <Send className="size-3.5" aria-hidden="true" />
                        Submit for GM Approval
                      </Button>
                    ) : null}
                    {canGmApprove && run.status === "pending_approval" ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyKey !== null}
                        onClick={() => {
                          void handleGmApprove(run);
                        }}
                        className="gap-1.5"
                      >
                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                        GM Approve Schedule
                      </Button>
                    ) : null}
                    {canManage && run.status !== "finalized" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant={run.status === "approved" ? "default" : "outline"}
                        disabled={busyKey !== null}
                        onClick={() => {
                          void handleFinalize(run.id);
                        }}
                        className="gap-1.5"
                      >
                        <Landmark className="size-3.5" aria-hidden="true" />
                        Finalize &amp; Post GL
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
                    <p className="text-[11px] text-muted-foreground">
                      Paid Eligible Revenue
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold">
                      {formatMoneyMinor(run.total_eligible_revenue_minor, currency)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
                    <p className="text-[11px] text-muted-foreground">
                      Base Commission (Capped)
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold">
                      {formatMoneyMinor(run.total_commission_minor, currency)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
                    <p className="text-[11px] text-muted-foreground">
                      +5% Quarterly Bonus
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-success-foreground">
                      {formatMoneyMinor(run.total_bonus_minor, currency)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
                    <p className="text-[11px] font-semibold text-primary">
                      Grand Total Payout
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-extrabold text-primary">
                      {formatMoneyMinor(run.grand_total_minor, currency)}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-border/70">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-muted/30 text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Invoice / Asset</th>
                        <th className="px-3 py-2 font-semibold">Ownership Split</th>
                        <th className="px-3 py-2 text-right font-semibold">
                          Collected Net
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          Finder
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          Management
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          Bonus
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {run.lines.map((line) => (
                        <tr key={line.id}>
                          <td className="px-3 py-2">
                            <span className="font-mono font-semibold">
                              {line.invoice_number}
                            </span>{" "}
                            · {line.vehicle_registration}
                            {line.cap_applied ? (
                              <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning-foreground">
                                <ShieldAlert className="size-3" aria-hidden="true" />
                                Cap applied
                              </span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2">
                            <StatusDotBadge
                              tone={
                                line.ownership_type === "third_party"
                                  ? "warning"
                                  : "neutral"
                              }
                            >
                              {line.ownership_type === "third_party"
                                ? "Third-Party (10%/10%)"
                                : "Company-Owned (3%/3%)"}
                            </StatusDotBadge>
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            {formatMoneyMinor(line.collected_net_minor, currency)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            {formatMoneyMinor(line.finder_amount_minor, currency)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            {formatMoneyMinor(line.manager_amount_minor, currency)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-success-foreground">
                            {formatMoneyMinor(
                              line.quarterly_bonus_minor,
                              currency,
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold">
                            {formatMoneyMinor(
                              line.capped_total_minor +
                                line.quarterly_bonus_minor,
                              currency,
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
