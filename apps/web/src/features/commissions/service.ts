import { z } from "zod";
import { ApiError, read, request } from "@/lib/api/client";
import {
  commissionRunSchema,
  salesTargetSchema,
  type CommissionRun,
  type SalesTarget,
} from "@/lib/api/contracts";

export async function listSalesTargets(
  companyId: string,
  signal?: AbortSignal,
): Promise<SalesTarget[]> {
  const payload = await read(
    `api/v1/commissions/targets?company_id=${encodeURIComponent(companyId)}`,
    z.object({ data: z.array(salesTargetSchema) }),
    signal,
  );
  return payload.data;
}

export async function updateSalesTarget(
  targetId: number,
  targetRevenueMinor: number,
  signal?: AbortSignal,
): Promise<SalesTarget> {
  const payload = await request(`api/v1/commissions/targets/${targetId}`, {
    method: "PATCH",
    body: { target_revenue_minor: targetRevenueMinor },
    signal,
  });
  const parsed = z.object({ data: salesTargetSchema }).safeParse(payload);
  if (!parsed.success) {
    throw new ApiError(502, "Unexpected sales target update response.");
  }
  return parsed.data.data;
}

export async function listCommissionRuns(
  companyId: string,
  signal?: AbortSignal,
): Promise<CommissionRun[]> {
  const payload = await read(
    `api/v1/commissions/runs?company_id=${encodeURIComponent(companyId)}`,
    z.object({ data: z.array(commissionRunSchema) }),
    signal,
  );
  return payload.data;
}

export async function calculateCommissionRun(
  body: { company_id: number; period_label: string; quarter_label: string },
  signal?: AbortSignal,
): Promise<CommissionRun> {
  const payload = await request("api/v1/commissions/runs", {
    method: "POST",
    body,
    signal,
  });
  const parsed = z.object({ data: commissionRunSchema }).safeParse(payload);
  if (!parsed.success) {
    throw new ApiError(502, "Unexpected commission calculation response.");
  }
  return parsed.data.data;
}

export async function submitCommissionRunForApproval(
  runId: number,
  signal?: AbortSignal,
): Promise<CommissionRun> {
  const payload = await request(
    `api/v1/commissions/runs/${runId}/submit-approval`,
    { method: "POST", body: {}, signal },
  );
  const parsed = z.object({ data: commissionRunSchema }).safeParse(payload);
  if (!parsed.success) {
    throw new ApiError(502, "Unexpected commission approval submission response.");
  }
  return parsed.data.data;
}

export async function finalizeCommissionRun(
  runId: number,
  signal?: AbortSignal,
): Promise<CommissionRun> {
  const payload = await request(`api/v1/commissions/runs/${runId}/finalize`, {
    method: "POST",
    body: {},
    signal,
  });
  const parsed = z.object({ data: commissionRunSchema }).safeParse(payload);
  if (!parsed.success) {
    throw new ApiError(502, "Unexpected commission finalization response.");
  }
  return parsed.data.data;
}
