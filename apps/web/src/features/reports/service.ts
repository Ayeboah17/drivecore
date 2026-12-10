import { z } from "zod";
import { ApiError, read, request } from "@/lib/api/client";
import {
  auditEventSchema,
  dashboardSummarySchema,
  financialReportSchema,
  fleetReportRowSchema,
  maintenanceKpiScorecardSchema,
  normalizePage,
  pageSchema,
  scheduledReportSchema,
  type AuditEventRecord,
  type DashboardSummary,
  type FinancialReport,
  type FleetReportRow,
  type MaintenanceKpiScorecard,
  type ScheduledReport,
} from "@/lib/api/contracts";

export async function getDashboardSummary(
  params: {
    companyId: string;
    branchId?: string;
    from?: string;
    to?: string;
  },
  signal: AbortSignal,
): Promise<DashboardSummary> {
  const query = new URLSearchParams({ company_id: params.companyId });
  if (params.branchId) query.set("branch_id", params.branchId);
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  const res = await read(
    `api/v1/dashboard/summary?${query.toString()}`,
    z.object({ data: dashboardSummarySchema }),
    signal,
  );
  return res.data;
}

export async function getFinancialReport(
  params: {
    companyId: string;
    branchId?: string;
    from?: string;
    to?: string;
  },
  signal: AbortSignal,
): Promise<FinancialReport> {
  const query = new URLSearchParams({ company_id: params.companyId });
  if (params.branchId) query.set("branch_id", params.branchId);
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  const res = await read(
    `api/v1/reports/financial?${query.toString()}`,
    z.object({ data: financialReportSchema }),
    signal,
  );
  return res.data;
}

const fleetReportEnvelopeSchema = z.object({
  data: z.union([
    z.array(fleetReportRowSchema),
    z.object({ rows: z.array(fleetReportRowSchema) }).transform((r) => r.rows),
  ]),
});

export async function getFleetReport(
  params: {
    companyId: string;
    branchId?: string;
    from?: string;
    to?: string;
  },
  signal: AbortSignal,
): Promise<FleetReportRow[]> {
  const query = new URLSearchParams({ company_id: params.companyId });
  if (params.branchId) query.set("branch_id", params.branchId);
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  const res = await read(
    `api/v1/reports/fleet?${query.toString()}`,
    fleetReportEnvelopeSchema,
    signal,
  );
  return res.data;
}

export async function listAuditEvents(
  params: {
    companyId: string;
    action?: string;
    entityType?: string;
    q?: string;
    page?: number;
  },
  signal: AbortSignal,
): Promise<{
  items: AuditEventRecord[];
  page: number;
  lastPage: number;
  pageSize: number;
  total: number;
}> {
  const query = new URLSearchParams({ company_id: params.companyId });
  if (params.action) query.set("action", params.action);
  if (params.entityType) query.set("entity_type", params.entityType);
  if (params.q?.trim()) query.set("q", params.q.trim());
  if (params.page && params.page > 1) query.set("page", String(params.page));
  const page = await read(
    `api/v1/audit-events?${query.toString()}`,
    pageSchema(auditEventSchema),
    signal,
  );
  return normalizePage(page);
}

export async function getMaintenanceKpiScorecard(
  params: { companyId: string; branchId?: string },
  signal?: AbortSignal,
): Promise<MaintenanceKpiScorecard> {
  const query = new URLSearchParams({ company_id: params.companyId });
  if (params.branchId) query.set("branch_id", params.branchId);
  const res = await read(
    `api/v1/reports/maintenance-kpis?${query.toString()}`,
    z.object({ data: maintenanceKpiScorecardSchema }),
    signal,
  );
  return res.data;
}

export async function listScheduledReports(
  companyId: string,
  signal?: AbortSignal,
): Promise<ScheduledReport[]> {
  const res = await read(
    `api/v1/reports/schedules?company_id=${encodeURIComponent(companyId)}`,
    z.object({ data: z.array(scheduledReportSchema) }),
    signal,
  );
  return res.data;
}

export async function updateScheduledReport(
  scheduleId: number,
  body: { recipients?: string[]; is_active?: boolean },
  signal?: AbortSignal,
): Promise<ScheduledReport> {
  const payload = await request(`api/v1/reports/schedules/${scheduleId}`, {
    method: "PATCH",
    body,
    signal,
  });
  const parsed = z.object({ data: scheduledReportSchema }).safeParse(payload);
  if (!parsed.success) {
    throw new ApiError(502, "Unexpected report schedule update response.");
  }
  return parsed.data.data;
}

export async function runScheduledReportNow(
  scheduleId: number,
  signal?: AbortSignal,
): Promise<ScheduledReport> {
  const payload = await request(`api/v1/reports/schedules/${scheduleId}/run`, {
    method: "POST",
    body: {},
    signal,
  });
  const parsed = z.object({ data: scheduledReportSchema }).safeParse(payload);
  if (!parsed.success) {
    throw new ApiError(502, "Unexpected report dispatch response.");
  }
  return parsed.data.data;
}
