"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Save, ShieldCheck } from "lucide-react";
import { useLiveContext } from "@/features/live/context";
import { getApprovalThresholds, updateApprovalThresholds } from "./service";
import { errorText } from "@/lib/api/client";
import {
  approvalTypeLabels,
  approvalTypes,
  assignableRoleNames,
  managedRoleLabels,
  parseMajorToMinor,
  type ApprovalThreshold,
  type ManagedRoleName,
} from "@/lib/api/contracts";
import { Button } from "@/components/ui/button";
import { DriveCoreSelect } from "@/components/ui/drivecore-select";
import { Input } from "@/components/ui/input";

const APPROVER_ROLES: ManagedRoleName[] = assignableRoleNames.filter(
  (r) =>
    r !== "driver" &&
    r !== "mechanic-technician" &&
    r !== "external-dealer-engineer" &&
    r !== "internal-auditor",
);

function defaultThresholds(): ApprovalThreshold[] {
  return approvalTypes.map((type, idx) => {
    const chain =
      type === "vehicle_disposal"
        ? ["general-manager", "coo", "ceo", "board-member"]
        : type === "credit_limit"
          ? ["credit-control-manager", "general-manager"]
          : type === "vehicle_repair"
            ? ["maintenance-manager"]
            : type === "discount"
              ? ["commercial-manager"]
              : ["finance-manager", "general-manager"];
    return {
      id: idx + 1,
      tier_order: 1,
      label: approvalTypeLabels[type],
      type,
      threshold_minor: type === "discount" ? null : 500_000,
      min_minor: null,
      max_minor: type === "discount" ? null : 500_000,
      threshold_pct: type === "discount" ? 5 : null,
      min_pct: null,
      max_pct: type === "discount" ? 5 : null,
      requires_custom_terms: false,
      is_international: false,
      approver_role: chain[0],
      approver_chain: chain,
      is_active: true,
    };
  });
}

export function ApprovalThresholdsCard({ canEdit }: { canEdit: boolean }) {
  const scope = useLiveContext();
  const client = useQueryClient();
  const currency = scope.company?.currency || "GHC";

  const query = useQuery({
    queryKey: [...scope.key, "approval-thresholds"],
    queryFn: ({ signal }) => getApprovalThresholds(scope.companyId, signal),
    retry: false,
  });

  const [draft, setDraft] = useState<ApprovalThreshold[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<string | null>(null);

  const rows = draft ?? query.data ?? defaultThresholds();

  function updateRowAt(index: number, patch: Partial<ApprovalThreshold>) {
    const next = rows.map((r, idx) => (idx === index ? { ...r, ...patch } : r));
    setDraft(next);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    setError(null);
    setNotice("");
    setBusy(true);
    try {
      const saved = await updateApprovalThresholds(scope.companyId, rows);
      setDraft(saved);
      setNotice("Approval thresholds matrix updated.");
      await client.invalidateQueries({
        queryKey: [...scope.key, "approval-thresholds"],
      });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="dc-shadow-card max-w-4xl space-y-4 rounded-2xl border border-border/80 bg-surface p-card"
    >
      <div className="space-y-1 border-b border-border/70 pb-3">
        <h2 className="flex items-center gap-2 text-section-heading">
          <ShieldCheck className="size-4 text-link" aria-hidden="true" />
          Enterprise Multi-Stage Approval Thresholds (SOP §5)
        </h2>
        <p className="text-xs text-muted-foreground">
          Configure tiered monetary/discount limits and sequential SOP §5
          approver chains across all governed enterprise domains.
        </p>
      </div>

      <fieldset disabled={!canEdit || busy} className="space-y-2.5">
        {rows.map((row, idx) => {
          const isPct = row.type === "discount";
          const rowTitle = row.label || approvalTypeLabels[row.type];
          const chainDisplay = (row.approver_chain ?? [row.approver_role])
            .map((r) => managedRoleLabels[r as ManagedRoleName] ?? r)
            .join(" → ");
          return (
            <div
              key={`${row.type}-${row.id ?? row.tier_order ?? idx}-${idx}`}
              className="grid gap-3 rounded-xl border bg-background p-3 sm:grid-cols-[1.45fr_0.95fr_1.3fr]"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label={`Enable ${rowTitle} threshold`}
                    checked={row.is_active}
                    onChange={(e) =>
                      updateRowAt(idx, { is_active: e.target.checked })
                    }
                    className="size-3.5 rounded border"
                  />
                  <span className="text-xs font-semibold">{rowTitle}</span>
                </div>
                <p className="pl-5 text-[11px] text-muted-foreground">
                  Domain: {approvalTypeLabels[row.type]} · Sequential chain:{" "}
                  <strong className="font-medium text-foreground">
                    {chainDisplay}
                  </strong>
                </p>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">
                  {isPct ? "Tier ceiling (%)" : `Tier threshold (${currency})`}
                </label>
                <Input
                  aria-label={`${rowTitle} limit`}
                  inputMode="decimal"
                  defaultValue={
                    isPct
                      ? String(row.max_pct ?? row.threshold_pct ?? 10)
                      : ((row.max_minor ?? row.threshold_minor ?? 0) / 100).toFixed(2)
                  }
                  onBlur={(e) => {
                    if (isPct) {
                      const n = Number(e.target.value);
                      if (!Number.isNaN(n) && n >= 0 && n <= 100) {
                        updateRowAt(idx, { threshold_pct: n, max_pct: n });
                      }
                    } else {
                      const m = parseMajorToMinor(e.target.value);
                      if (m !== null) {
                        updateRowAt(idx, { threshold_minor: m, max_minor: m });
                      }
                    }
                  }}
                />
              </div>
              <div className="space-y-1">
                <span className="block text-[11px] text-muted-foreground">
                  Stage 1 lead approver role
                </span>
                <DriveCoreSelect
                  ariaLabel={`${rowTitle} approver role`}
                  value={row.approver_role}
                  onValueChange={(v) => {
                    const rest = (row.approver_chain ?? []).slice(1);
                    updateRowAt(idx, {
                      approver_role: v,
                      approver_chain: [v, ...rest],
                    });
                  }}
                  options={APPROVER_ROLES.map((r) => ({
                    value: r,
                    label: managedRoleLabels[r],
                  }))}
                />
              </div>
            </div>
          );
        })}
      </fieldset>

      {notice ? (
        <p
          role="status"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
        >
          <CheckCircle2 className="size-4" aria-hidden="true" />
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-danger-foreground">
          {error}
        </p>
      ) : null}

      {canEdit ? (
        <div className="flex justify-end">
          <Button type="submit" disabled={busy} className="gap-1.5">
            <Save className="size-4" aria-hidden="true" />
            {busy ? "Saving…" : "Save approval thresholds"}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
