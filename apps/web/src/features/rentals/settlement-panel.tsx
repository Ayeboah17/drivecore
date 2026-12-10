"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  Landmark,
  Send,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { useSession } from "@/features/auth/session-provider";
import { useLiveContext } from "@/features/live/context";
import { decideApprovalRequest } from "@/features/governance/service";
import { ApiError, errorText } from "@/lib/api/client";
import {
  can,
  formatMoneyMinor,
  managedRoleLabels,
  parseMajorToMinor,
  type ManagedRoleName,
  type Rental,
  type RentalSettlement,
} from "@/lib/api/contracts";
import {
  humanizeFieldLabel,
  humanizeFieldMessage,
} from "@/lib/api/error-format";
import { StatusDotBadge, type StatusDotTone } from "@/components/data/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  finalizeRentalSettlement,
  getRentalSettlement,
  submitRentalSettlementForApproval,
  updateRentalSettlement,
} from "./service";

const SETTLEMENT_STATUS_LABELS: Record<
  RentalSettlement["status"],
  { label: string; tone: StatusDotTone }
> = {
  draft: { label: "Draft — Pending Assessment", tone: "warning" },
  pending_approval: { label: "Pending 4-Stage Approval", tone: "warning" },
  approved: { label: "GM Approved — Ready for Finance", tone: "success" },
  rejected: { label: "Rejected — Revision Required", tone: "danger" },
  finalized: { label: "Finalized & GL Posted", tone: "success" },
};

const DEFAULT_CHAIN_ROLES = [
  "operations-manager",
  "maintenance-manager",
  "credit-control-manager",
  "general-manager",
] as const;

function roleLabel(role: string): string {
  return managedRoleLabels[role as ManagedRoleName] ?? role;
}

export function RentalSettlementPanel({
  rental,
  onChanged,
}: {
  rental: Rental;
  onChanged: (message: string) => void;
}) {
  const { user } = useSession();
  const scope = useLiveContext();
  const client = useQueryClient();
  const currency = scope.company?.currency || "GHC";

  const [damageAmount, setDamageAmount] = useState<string | null>(null);
  const [damageNotes, setDamageNotes] = useState<string | null>(null);
  const [decisionNotes, setDecisionNotes] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const settlementQuery = useQuery({
    queryKey: [...scope.key, "rentals", String(rental.id), "settlement"],
    queryFn: ({ signal }) => getRentalSettlement(rental.id, signal),
    enabled: rental.status === "returned",
    staleTime: 0,
  });

  if (rental.status !== "returned") return null;
  if (settlementQuery.isPending) {
    return (
      <section className="dc-shadow-card rounded-2xl border bg-surface p-card text-sm text-muted-foreground">
        Loading Phase 7 return variance &amp; deposit reconciliation…
      </section>
    );
  }
  if (settlementQuery.error) {
    const isMissingRoute =
      settlementQuery.error instanceof ApiError &&
      settlementQuery.error.status === 404;
    return (
      <section className="dc-shadow-card rounded-2xl border bg-surface p-card text-sm text-muted-foreground">
        {isMissingRoute ? (
          <p>
            Phase 7 return settlement is unavailable on the currently running
            API server (404). If running locally with{" "}
            <code className="font-mono text-xs">npm run dev:live-demo</code>,
            restart the server to load the Milestone 19 API routes.
          </p>
        ) : (
          <p className="text-danger-foreground">
            Could not load return settlement: {errorText(settlementQuery.error)}
          </p>
        )}
      </section>
    );
  }

  const settlement = settlementQuery.data;
  if (!settlement) return null;

  const canEditDamage =
    !!user &&
    (user.is_platform_admin ||
      can(user, "work_orders.manage") ||
      can(user, "rentals.manage") ||
      can(user, "invoices.manage"));
  const canSubmitApproval = canEditDamage;
  const canFinalizeFinance =
    !!user && (user.is_platform_admin || can(user, "invoices.manage"));

  const isEditable =
    settlement.status === "draft" || settlement.status === "rejected";
  const effectiveDamageInput =
    damageAmount !== null
      ? damageAmount
      : (settlement.damage_repair_estimate_minor / 100).toFixed(2);
  const effectiveNotesInput =
    damageNotes !== null ? damageNotes : (settlement.damage_notes ?? "");

  const steps =
    settlement.approval_steps.length > 0
      ? settlement.approval_steps
      : DEFAULT_CHAIN_ROLES.map((role, idx) => ({
          step_order: idx + 1,
          role,
          status: "pending" as const,
          approver_id: null,
          approver_name: null,
          decided_at: null,
          notes: null,
        }));

  const activePendingStep =
    settlement.status === "pending_approval"
      ? steps.find((s) => s.status === "pending") ?? null
      : null;

  const canInlineDecide =
    Boolean(activePendingStep && settlement.approval_request_id && user) &&
    (user!.is_platform_admin ||
      user!.roles.includes("company-admin") ||
      user!.roles.includes(activePendingStep!.role));

  const statusMeta = SETTLEMENT_STATUS_LABELS[settlement.status];

  async function invalidateAll() {
    await Promise.all([
      client.invalidateQueries({
        queryKey: [...scope.key, "rentals", String(rental.id), "settlement"],
      }),
      client.invalidateQueries({ queryKey: [...scope.key, "rentals"] }),
      client.invalidateQueries({ queryKey: [...scope.key, "approvals"] }),
      client.invalidateQueries({ queryKey: [...scope.key, "invoices"] }),
      client.invalidateQueries({ queryKey: [...scope.key, "gl"] }),
    ]);
  }

  async function handleSaveDamage(e: React.FormEvent) {
    e.preventDefault();
    if (busyAction) return;
    const minor = parseMajorToMinor(effectiveDamageInput);
    if (minor === null || minor < 0) {
      setError(new Error("Enter a valid nonnegative damage repair estimate."));
      return;
    }
    setBusyAction("save-damage");
    setError(null);
    try {
      await updateRentalSettlement(rental.id, {
        damage_repair_estimate_minor: minor,
        damage_notes: effectiveNotesInput.trim() || null,
      });
      setDamageAmount(null);
      setDamageNotes(null);
      await invalidateAll();
      onChanged("Return damage repair estimate updated.");
    } catch (err) {
      setError(err);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSubmitApproval() {
    if (busyAction) return;
    setBusyAction("submit-approval");
    setError(null);
    try {
      await submitRentalSettlementForApproval(rental.id, {
        notes: effectiveNotesInput.trim() || undefined,
      });
      await invalidateAll();
      onChanged(
        "Deposit settlement submitted to the 4-stage approval chain (Operations → Maintenance → Credit Control → GM).",
      );
    } catch (err) {
      setError(err);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleStageDecision(decision: "approve" | "reject") {
    if (busyAction || !settlement?.approval_request_id) return;
    setBusyAction(`stage-${decision}`);
    setError(null);
    try {
      await decideApprovalRequest(settlement.approval_request_id, decision, {
        decision_notes: decisionNotes.trim() || undefined,
      });
      setDecisionNotes("");
      await invalidateAll();
      onChanged(
        decision === "approve"
          ? `Approved stage (${roleLabel(activePendingStep?.role ?? "")}) for Rental #${rental.id} settlement.`
          : `Rejected Rental #${rental.id} deposit settlement.`,
      );
    } catch (err) {
      setError(err);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleFinalize() {
    if (busyAction) return;
    setBusyAction("finalize");
    setError(null);
    try {
      const finalized = await finalizeRentalSettlement(rental.id);
      await invalidateAll();
      onChanged(
        `Deposit settlement #${finalized.id} finalized & balanced GL journal posted.`,
      );
    } catch (err) {
      setError(err);
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <section
      aria-label="Phase 7 Return Variance and Deposit Settlement"
      className="dc-shadow-card space-y-5 rounded-2xl border bg-surface p-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ClipboardCheck
              className="size-4 text-link"
              aria-hidden="true"
            />
            <h2 className="text-section-heading">
              Phase 7: Return Variance &amp; Deposit Reconciliation
            </h2>
            <StatusDotBadge tone={statusMeta.tone}>
              {statusMeta.label}
            </StatusDotBadge>
          </div>
          <p className="text-xs text-muted-foreground">
            Automated excess mileage/hours, fuel shortage, late-return, and
            Maintenance damage reconciliation routed through 4-stage SOP
            approval before Finance GL settlement.
          </p>
        </div>
        {settlement.approval_request_id ? (
          <Link
            href={`/companies/${scope.companyId}/operations?tab=approvals&branch=all`}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-border px-3 text-xs font-semibold text-link hover:bg-muted/50"
          >
            <FileSpreadsheet className="size-3.5" aria-hidden="true" />
            Approval #{settlement.approval_request_id}
          </Link>
        ) : null}
      </div>

      {/* Top Financial Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            Security Deposit Held
          </p>
          <p className="mt-1 font-mono text-base font-bold tabular-nums">
            {formatMoneyMinor(settlement.security_deposit_minor, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-border/70 bg-muted/20 p-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            Total Variance Deductions
          </p>
          <p className="mt-1 font-mono text-base font-bold tabular-nums text-warning-foreground">
            {formatMoneyMinor(settlement.total_deductions_minor, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-success/40 bg-success/10 p-3">
          <p className="text-[11px] font-medium text-success-foreground">
            Net Refund to Customer
          </p>
          <p className="mt-1 font-mono text-base font-bold tabular-nums text-success-foreground">
            {formatMoneyMinor(settlement.net_refund_minor, currency)}
          </p>
        </div>
        <div
          className={`rounded-xl border p-3 ${
            settlement.balance_due_minor > 0
              ? "border-danger/40 bg-danger/10"
              : "border-border/70 bg-muted/20"
          }`}
        >
          <p
            className={`text-[11px] font-medium ${
              settlement.balance_due_minor > 0
                ? "text-danger-foreground"
                : "text-muted-foreground"
            }`}
          >
            Additional Balance Due
          </p>
          <p
            className={`mt-1 font-mono text-base font-bold tabular-nums ${
              settlement.balance_due_minor > 0 ? "text-danger-foreground" : ""
            }`}
          >
            {formatMoneyMinor(settlement.balance_due_minor, currency)}
          </p>
        </div>
      </div>

      {/* Itemized Variance Table */}
      <div className="overflow-x-auto rounded-xl border border-border/70">
        <table className="w-full text-left text-xs">
          <thead className="border-b bg-muted/30 text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-semibold">Variance Line</th>
              <th className="px-3 py-2 font-semibold">Measured Basis</th>
              <th className="px-3 py-2 text-right font-semibold">Rate</th>
              <th className="px-3 py-2 text-right font-semibold">Deduction</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            <tr>
              <td className="px-3 py-2 font-medium">Excess Mileage</td>
              <td className="px-3 py-2 font-mono text-muted-foreground">
                {settlement.handover_odometer.toLocaleString()} →{" "}
                {settlement.return_odometer.toLocaleString()} km (allowance{" "}
                {settlement.allowed_km.toLocaleString()} km; excess{" "}
                {settlement.excess_km.toLocaleString()} km)
              </td>
              <td className="px-3 py-2 text-right font-mono">
                {formatMoneyMinor(settlement.excess_km_rate_minor, currency)}/km
              </td>
              <td className="px-3 py-2 text-right font-mono font-semibold">
                {formatMoneyMinor(settlement.excess_km_fee_minor, currency)}
              </td>
            </tr>
            {settlement.allowed_hours > 0 || settlement.excess_hours > 0 ? (
              <tr>
                <td className="px-3 py-2 font-medium">Excess Operating Hours</td>
                <td className="px-3 py-2 font-mono text-muted-foreground">
                  {settlement.handover_engine_hours} →{" "}
                  {settlement.return_engine_hours} hrs (allowance{" "}
                  {settlement.allowed_hours} hrs; excess{" "}
                  {settlement.excess_hours} hrs)
                </td>
                <td className="px-3 py-2 text-right font-mono">
                  {formatMoneyMinor(settlement.excess_hours_rate_minor, currency)}
                  /hr
                </td>
                <td className="px-3 py-2 text-right font-mono font-semibold">
                  {formatMoneyMinor(
                    settlement.excess_hours_fee_minor,
                    currency,
                  )}
                </td>
              </tr>
            ) : null}
            <tr>
              <td className="px-3 py-2 font-medium">Fuel Shortage</td>
              <td className="px-3 py-2 font-mono text-muted-foreground">
                {settlement.handover_fuel_pct}% → {settlement.return_fuel_pct}%
                ({settlement.fuel_shortage_pct}% shortage)
              </td>
              <td className="px-3 py-2 text-right font-mono">
                {formatMoneyMinor(1500, currency)}/%
              </td>
              <td className="px-3 py-2 text-right font-mono font-semibold">
                {formatMoneyMinor(
                  settlement.fuel_shortage_fee_minor,
                  currency,
                )}
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-medium">Late Return Fee</td>
              <td className="px-3 py-2 font-mono text-muted-foreground">
                {settlement.late_hours} late hour(s) past scheduled return
              </td>
              <td className="px-3 py-2 text-right font-mono">
                {formatMoneyMinor(settlement.late_return_hourly_minor, currency)}/hr
              </td>
              <td className="px-3 py-2 text-right font-mono font-semibold">
                {formatMoneyMinor(settlement.late_return_fee_minor, currency)}
              </td>
            </tr>
            <tr>
              <td className="px-3 py-2 font-medium">
                Maintenance Damage Repair Estimate
              </td>
              <td className="px-3 py-2 text-muted-foreground">
                {settlement.damage_notes || "No workshop damage notes entered."}
              </td>
              <td className="px-3 py-2 text-right font-mono">Assessed</td>
              <td className="px-3 py-2 text-right font-mono font-semibold">
                {formatMoneyMinor(
                  settlement.damage_repair_estimate_minor,
                  currency,
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Maintenance Damage Repair Assessment Editor */}
      {isEditable && canEditDamage ? (
        <form
          onSubmit={(e) => {
            void handleSaveDamage(e);
          }}
          className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3.5"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Maintenance Damage Assessment &amp; Repair Estimate
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label
                htmlFor="settlement-damage-amount"
                className="text-xs font-medium"
              >
                Repair estimate ({currency})
              </label>
              <Input
                id="settlement-damage-amount"
                inputMode="decimal"
                value={effectiveDamageInput}
                onChange={(e) => setDamageAmount(e.target.value)}
                disabled={busyAction !== null}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label
                htmlFor="settlement-damage-notes"
                className="text-xs font-medium"
              >
                Workshop assessment notes
              </label>
              <Textarea
                id="settlement-damage-notes"
                rows={2}
                placeholder="Itemized body, tyre, hydraulic, or cab repair estimate…"
                value={effectiveNotesInput}
                onChange={(e) => setDamageNotes(e.target.value)}
                disabled={busyAction !== null}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={busyAction !== null}
            >
              {busyAction === "save-damage"
                ? "Saving estimate…"
                : "Save repair estimate"}
            </Button>
            {canSubmitApproval ? (
              <Button
                type="button"
                size="sm"
                disabled={busyAction !== null}
                onClick={() => {
                  void handleSubmitApproval();
                }}
                className="gap-1.5"
              >
                <Send className="size-3.5" aria-hidden="true" />
                {busyAction === "submit-approval"
                  ? "Submitting…"
                  : "Submit for 4-Stage Approval"}
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}

      {/* 4-Stage Sequential Approval Chain Stepper */}
      <div className="space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          4-Stage Departmental Approval Sign-Off (SOP Phase 7)
        </p>
        <div className="grid gap-2.5 sm:grid-cols-4">
          {steps.map((step) => {
            const isApproved = step.status === "approved";
            const isRejected = step.status === "rejected";
            const isActive =
              settlement.status === "pending_approval" &&
              activePendingStep?.step_order === step.step_order;
            return (
              <div
                key={step.step_order}
                className={`rounded-xl border p-3 text-xs ${
                  isApproved
                    ? "border-success/50 bg-success/10"
                    : isRejected
                      ? "border-danger/50 bg-danger/10"
                      : isActive
                        ? "border-link/60 bg-link/5"
                        : "border-border/70 bg-muted/15"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10px] font-semibold uppercase text-muted-foreground">
                    Stage {step.step_order}
                  </span>
                  {isApproved ? (
                    <CheckCircle2
                      className="size-3.5 text-success-foreground"
                      aria-hidden="true"
                    />
                  ) : isRejected ? (
                    <XCircle
                      className="size-3.5 text-danger-foreground"
                      aria-hidden="true"
                    />
                  ) : (
                    <Clock
                      className="size-3.5 text-muted-foreground"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <p className="mt-1 font-semibold">{roleLabel(step.role)}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {isApproved
                    ? `Approved by ${step.approver_name ?? "Approver"}`
                    : isRejected
                      ? `Rejected by ${step.approver_name ?? "Approver"}`
                      : isActive
                        ? "Awaiting sign-off"
                        : settlement.status === "finalized"
                          ? "Completed"
                          : "Queued"}
                </p>
              </div>
            );
          })}
        </div>

        {canInlineDecide && activePendingStep ? (
          <div className="flex flex-col gap-2 rounded-xl border border-link/40 bg-link/5 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs font-semibold">
                Action required: Stage {activePendingStep.step_order} (
                {roleLabel(activePendingStep.role)})
              </p>
              <Input
                aria-label="Stage approval notes"
                placeholder="Optional sign-off notes…"
                value={decisionNotes}
                onChange={(e) => setDecisionNotes(e.target.value)}
                disabled={busyAction !== null}
                className="h-8 text-xs"
              />
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busyAction !== null}
                onClick={() => {
                  void handleStageDecision("reject");
                }}
              >
                Reject
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busyAction !== null}
                onClick={() => {
                  void handleStageDecision("approve");
                }}
              >
                {busyAction === "stage-approve"
                  ? "Approving…"
                  : `Approve Stage ${activePendingStep.step_order}`}
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Finance Finalization & GL Posting */}
      {settlement.status === "finalized" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-success/40 bg-success/10 p-3 text-xs text-success-foreground">
          <div className="flex items-center gap-2">
            <Landmark className="size-4 shrink-0" aria-hidden="true" />
            <span>
              Finalized by {settlement.finalized_by_name ?? "Finance"} · GL
              Journal{" "}
              {settlement.gl_journal_entry_id
                ? `#${settlement.gl_journal_entry_id}`
                : "posted"}{" "}
              (Dr 2200 / Dr 1100 / Cr 4000 / Cr 1000)
              {settlement.final_invoice_id
                ? ` · Balance-Due Invoice #${settlement.final_invoice_id}`
                : ""}
            </span>
          </div>
          {settlement.final_invoice_id ? (
            <Link
              href={`/companies/${scope.companyId}/finance/invoices/${settlement.final_invoice_id}?branch=all`}
              className="font-semibold underline"
            >
              Open balance invoice
            </Link>
          ) : null}
        </div>
      ) : canFinalizeFinance ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-muted/20 p-3.5">
          <div className="flex items-start gap-2 text-xs">
            <ShieldAlert
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                Finance Deposit Settlement &amp; GL Posting
              </p>
              <p className="text-muted-foreground">
                {settlement.status === "approved"
                  ? "All 4 approvals completed. Ready to release net refund / post balance-due invoice & balanced GL entry."
                  : "Locked until Operations, Maintenance, Credit Control, and General Manager approve all 4 stages."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant={settlement.status === "approved" ? "default" : "outline"}
            disabled={busyAction !== null}
            onClick={() => {
              void handleFinalize();
            }}
            className="gap-1.5"
          >
            <Landmark className="size-3.5" aria-hidden="true" />
            {busyAction === "finalize"
              ? "Posting GL…"
              : "Finalize Settlement & Post GL"}
          </Button>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="space-y-1 rounded-xl border border-danger bg-danger/10 p-3 text-xs text-danger-foreground"
        >
          <p className="font-semibold">{errorText(error)}</p>
          {error instanceof ApiError && error.status === 422 ? (
            <ul className="list-disc pl-4">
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
    </section>
  );
}
