"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  CheckCircle2,
  Download,
  Mail,
  Save,
  Send,
} from "lucide-react";
import { useLiveContext } from "@/features/live/context";
import { buildExecutiveKpiPackPdf } from "@/features/pdf/styled-pdf-builder";
import { errorText } from "@/lib/api/client";
import type { ScheduledReport } from "@/lib/api/contracts";
import { StatusDotBadge } from "@/components/data/data-table";
import { StatePanel } from "@/components/layout/state-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getMaintenanceKpiScorecard,
  listScheduledReports,
  runScheduledReportNow,
  updateScheduledReport,
} from "./service";

export function ScheduledReportsPanel() {
  const scope = useLiveContext();
  const client = useQueryClient();
  const currency = scope.company?.currency || "GHC";

  const [draftRecipients, setDraftRecipients] = useState<
    Record<number, string>
  >({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<string | null>(null);

  const schedulesQuery = useQuery({
    queryKey: [...scope.key, "reports", "schedules"],
    queryFn: ({ signal }) => listScheduledReports(scope.companyId, signal),
    staleTime: 0,
  });

  if (schedulesQuery.isPending) {
    return (
      <section className="dc-shadow-card rounded-2xl border bg-surface p-card text-sm text-muted-foreground">
        Loading SOP scheduled executive reports…
      </section>
    );
  }
  if (schedulesQuery.error) {
    return (
      <StatePanel title="Scheduled reports unavailable">
        {errorText(schedulesQuery.error)}
      </StatePanel>
    );
  }

  const schedules = schedulesQuery.data ?? [];

  async function handleSaveRecipients(rec: ScheduledReport) {
    setBusyId(rec.id);
    setError(null);
    try {
      const raw = draftRecipients[rec.id] ?? rec.recipients.join(", ");
      const recipients = raw
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await updateScheduledReport(rec.id, { recipients });
      setNotice(`Saved ${recipients.length} recipient(s) for "${rec.title}".`);
      await client.invalidateQueries({
        queryKey: [...scope.key, "reports", "schedules"],
      });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleRunNow(rec: ScheduledReport) {
    setBusyId(rec.id);
    setError(null);
    try {
      const updated = await runScheduledReportNow(rec.id);
      setNotice(
        `Dispatched "${updated.title}" (${updated.last_status ?? "delivered"}).`,
      );
      await client.invalidateQueries({
        queryKey: [...scope.key, "reports", "schedules"],
      });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDownloadPdf(rec: ScheduledReport) {
    setBusyId(rec.id);
    setError(null);
    try {
      const kpis = await getMaintenanceKpiScorecard({
        companyId: scope.companyId,
      });
      const blob = buildExecutiveKpiPackPdf({
        companyName: scope.company?.name ?? `Company #${scope.companyId}`,
        currency,
        reportTitle: rec.title,
        sopDeadline: rec.sop_deadline,
        kpis,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `drivecore-${rec.report_key}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`Downloaded styled PDF for "${rec.title}".`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-section-heading">
          <CalendarClock className="size-4 text-link" aria-hidden="true" />
          SOP Scheduled Executive Reporting Cadence (6 Mandatory Reports)
        </h2>
        <p className="text-xs text-muted-foreground">
          Configure executive distribution recipients, download styled A4 PDF
          packs on demand, or trigger immediate SMTP dispatch.
        </p>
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

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-danger bg-danger/10 px-4 py-3 text-sm text-danger-foreground"
        >
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {schedules.map((rec) => {
          const val = draftRecipients[rec.id] ?? rec.recipients.join(", ");
          return (
            <section
              key={rec.id}
              className="dc-shadow-card space-y-3 rounded-2xl border bg-surface p-card"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold">{rec.title}</h3>
                  <p className="text-xs text-muted-foreground">
                    SOP Deadline: <strong>{rec.sop_deadline}</strong> (
                    {rec.cadence})
                  </p>
                </div>
                <StatusDotBadge tone={rec.is_active ? "success" : "neutral"}>
                  {rec.is_active ? "Scheduled" : "Paused"}
                </StatusDotBadge>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={`sched-rec-${rec.id}`}
                  className="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground"
                >
                  <Mail className="size-3" aria-hidden="true" />
                  Executive recipients (comma-separated)
                </label>
                <div className="flex gap-2">
                  <Input
                    id={`sched-rec-${rec.id}`}
                    value={val}
                    onChange={(e) =>
                      setDraftRecipients((prev) => ({
                        ...prev,
                        [rec.id]: e.target.value,
                      }))
                    }
                    className="h-8 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyId === rec.id}
                    onClick={() => void handleSaveRecipients(rec)}
                    className="gap-1"
                  >
                    <Save className="size-3" aria-hidden="true" />
                    Save
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px] text-muted-foreground">
                <span>
                  {rec.last_run_at
                    ? `Last run: ${new Date(rec.last_run_at).toLocaleString()} · ${rec.last_status ?? "ok"}`
                    : "Not dispatched yet"}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyId === rec.id}
                    onClick={() => void handleDownloadPdf(rec)}
                    className="gap-1"
                  >
                    <Download className="size-3" aria-hidden="true" />
                    Download PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyId === rec.id}
                    onClick={() => void handleRunNow(rec)}
                    className="gap-1"
                  >
                    <Send className="size-3" aria-hidden="true" />
                    Send Now
                  </Button>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
