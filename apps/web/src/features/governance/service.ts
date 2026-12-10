import { z } from "zod";
import { ApiError, read, request } from "@/lib/api/client";
import {
  approvalRequestSchema,
  collectionNoteSchema,
  complianceExpiryRowSchema,
  complianceSummarySchema,
  creditAccountSchema,
  customerSchema,
  customerStatementSchema,
  pageSchema,
  type ApprovalRequest,
  type CollectionNote,
  type ComplianceExpiryRow,
  type ComplianceSummary,
  type CreditAccount,
  type CustomerStatement,
} from "@/lib/api/contracts";

export async function listCreditAccounts(
  params: { companyId: string; branchId?: string; holdOnly?: boolean; q?: string },
  signal?: AbortSignal,
): Promise<{ supported: boolean; items: CreditAccount[] }> {
  const sp = new URLSearchParams({ company_id: params.companyId });
  if (params.branchId) sp.set("branch_id", params.branchId);
  if (params.holdOnly) sp.set("hold_only", "1");
  if (params.q?.trim()) sp.set("q", params.q.trim().slice(0, 100));
  try {
    const payload = await read(
      `api/v1/credit/accounts?${sp.toString()}`,
      pageSchema(creditAccountSchema),
      signal,
    );
    return { supported: true, items: payload.data };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      // Fallback to Laravel PR #13–#14 customers directory with credit fields
      const custSp = new URLSearchParams({
        company_id: params.companyId,
        include_stats: "1",
      });
      if (params.branchId) custSp.set("branch_id", params.branchId);
      if (params.q?.trim()) custSp.set("q", params.q.trim().slice(0, 100));
      const custPage = await read(
        `api/v1/customers?${custSp.toString()}`,
        pageSchema(customerSchema),
        signal,
      );
      const mapped: CreditAccount[] = custPage.data
        .map((c) => {
          const limit = c.credit_limit_minor ?? null;
          const openAr = c.stats?.open_ar_minor ?? 0;
          const onHold = Boolean(
            (c as unknown as Record<string, unknown>).is_on_credit_hold,
          );
          const holdReason =
            ((c as unknown as Record<string, unknown>).credit_hold_reason as
              | string
              | null
              | undefined) ?? null;
          return {
            customer_id: c.id,
            company_id: c.company_id,
            branch_id: c.branch_id,
            customer_name: c.name,
            customer_type: c.type,
            tin: c.tin ?? null,
            credit_limit_minor: limit,
            payment_terms_days: c.payment_terms_days ?? 30,
            is_on_credit_hold: onHold,
            credit_hold_reason: holdReason,
            open_ar_minor: openAr,
            overdue_minor: 0,
          };
        })
        .filter((row) => !params.holdOnly || row.is_on_credit_hold);
      return { supported: true, items: mapped };
    }
    throw err;
  }
}

export async function updateCreditAccount(
  customerId: number,
  body: {
    credit_limit_minor?: number | null;
    payment_terms_days?: number;
    is_on_credit_hold?: boolean;
    credit_hold_reason?: string | null;
  },
  signal?: AbortSignal,
): Promise<CreditAccount> {
  const payload = await request(`api/v1/customers/${customerId}/credit`, {
    method: "PATCH",
    body,
    signal,
  });
  const parsed = z.object({ data: creditAccountSchema }).safeParse(payload);
  if (parsed.success) return parsed.data.data;
  // Laravel CreditController::update returns RecordResource(Customer)
  const cust = z.object({ data: customerSchema }).parse(payload).data;
  const limit = cust.credit_limit_minor ?? body.credit_limit_minor ?? null;
  return {
    customer_id: cust.id,
    company_id: cust.company_id,
    branch_id: cust.branch_id,
    customer_name: cust.name,
    customer_type: cust.type,
    tin: cust.tin ?? null,
    credit_limit_minor: limit,
    payment_terms_days: cust.payment_terms_days ?? body.payment_terms_days ?? 30,
    is_on_credit_hold: Boolean(body.is_on_credit_hold),
    credit_hold_reason: body.credit_hold_reason ?? null,
    open_ar_minor: cust.stats?.open_ar_minor ?? 0,
    overdue_minor: 0,
    kyc_status: cust.kyc_status ?? "cleared",
    kyc_checklist: cust.kyc_checklist,
    guarantor_name: cust.guarantor_name ?? null,
    guarantor_phone: cust.guarantor_phone ?? null,
    guarantor_id_number: cust.guarantor_id_number ?? null,
    kyc_cleared_by_name: cust.kyc_cleared_by_name ?? null,
    kyc_cleared_at: cust.kyc_cleared_at ?? null,
    kyc_notes: cust.kyc_notes ?? null,
  };
}

export async function updateCustomerKycClearance(
  customerId: number,
  body: {
    kyc_status: "pending_kyc" | "under_review" | "cleared" | "rejected";
    kyc_checklist: {
      national_id_verified: boolean;
      driver_licence_verified: boolean;
      incorporation_cert_verified: boolean;
      tin_verified: boolean;
      bank_reference_verified: boolean;
      credit_registry_checked: boolean;
      guarantor_executed: boolean;
    };
    guarantor_name?: string | null;
    guarantor_phone?: string | null;
    guarantor_id_number?: string | null;
    kyc_notes?: string | null;
  },
  signal?: AbortSignal,
) {
  const payload = await request(`api/v1/customers/${customerId}/kyc-clearance`, {
    method: "POST",
    body,
    signal,
  });
  return z.object({ data: customerSchema }).parse(payload).data;
}

export async function listCollectionNotes(
  params: { companyId: string; branchId?: string; customerId?: number; status?: string },
  signal?: AbortSignal,
): Promise<{ supported: boolean; items: CollectionNote[] }> {
  const sp = new URLSearchParams({ company_id: params.companyId });
  if (params.branchId) sp.set("branch_id", params.branchId);
  if (params.customerId) sp.set("customer_id", String(params.customerId));
  if (params.status) sp.set("status", params.status);
  try {
    const payload = await read(
      `api/v1/collection-notes?${sp.toString()}`,
      pageSchema(collectionNoteSchema),
      signal,
    );
    return { supported: true, items: payload.data };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return { supported: false, items: [] };
    }
    throw err;
  }
}

export async function createCollectionNote(
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<CollectionNote> {
  const payload = await request("api/v1/collection-notes", {
    method: "POST",
    body,
    signal,
  });
  return z.object({ data: collectionNoteSchema }).parse(payload).data;
}

export async function updateCollectionNote(
  id: number,
  body: { status: string; notes?: string },
  signal?: AbortSignal,
): Promise<CollectionNote> {
  const payload = await request(`api/v1/collection-notes/${id}`, {
    method: "PATCH",
    body,
    signal,
  });
  return z.object({ data: collectionNoteSchema }).parse(payload).data;
}

export async function getCustomerStatement(
  customerId: number | string,
  params: { from?: string; to?: string },
  signal?: AbortSignal,
): Promise<CustomerStatement> {
  const sp = new URLSearchParams();
  if (params.from) sp.set("from", params.from);
  if (params.to) sp.set("to", params.to);
  const qs = sp.toString();
  const payload = await read(
    `api/v1/customers/${customerId}/statement${qs ? `?${qs}` : ""}`,
    z.object({ data: customerStatementSchema }),
    signal,
  );
  return payload.data;
}

export async function listApprovalRequests(
  params: { companyId: string; branchId?: string; type?: string; status?: string },
  signal?: AbortSignal,
): Promise<{ supported: boolean; items: ApprovalRequest[] }> {
  const sp = new URLSearchParams({ company_id: params.companyId });
  if (params.branchId) sp.set("branch_id", params.branchId);
  if (params.type) sp.set("type", params.type);
  if (params.status) sp.set("status", params.status);
  try {
    const payload = await read(
      `api/v1/approvals?${sp.toString()}`,
      pageSchema(approvalRequestSchema),
      signal,
    );
    return { supported: true, items: payload.data };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return { supported: false, items: [] };
    }
    throw err;
  }
}

export async function createApprovalRequest(
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<ApprovalRequest> {
  const payload = await request("api/v1/approvals", {
    method: "POST",
    body,
    signal,
  });
  return z.object({ data: approvalRequestSchema }).parse(payload).data;
}

export async function decideApprovalRequest(
  id: number,
  decision: "approve" | "reject",
  body: { approved_value?: string; decision_notes?: string },
  signal?: AbortSignal,
): Promise<ApprovalRequest> {
  const payload = await request(`api/v1/approvals/${id}/${decision}`, {
    method: "POST",
    body,
    signal,
  });
  return z.object({ data: approvalRequestSchema }).parse(payload).data;
}

const complianceResponseSchema = z.union([
  z
    .object({
      data: z.object({
        buckets: complianceSummarySchema,
        rows: z.array(complianceExpiryRowSchema),
      }),
    })
    .transform((r) => ({
      items: r.data.rows,
      summary: r.data.buckets,
    })),
  z
    .object({
      data: z.array(complianceExpiryRowSchema),
      meta: z
        .object({
          summary: complianceSummarySchema.optional(),
        })
        .optional(),
    })
    .transform((r) => ({
      items: r.data,
      summary: r.meta?.summary ?? null,
    })),
]);

export async function listComplianceExpiries(
  params: { companyId: string; branchId?: string; bucket?: string; category?: string },
  signal?: AbortSignal,
): Promise<{
  supported: boolean;
  items: ComplianceExpiryRow[];
  summary: ComplianceSummary | null;
}> {
  const sp = new URLSearchParams({ company_id: params.companyId });
  if (params.branchId) sp.set("branch_id", params.branchId);
  if (params.bucket) sp.set("bucket", params.bucket);
  if (params.category) sp.set("category", params.category);
  try {
    const payload = await read(
      `api/v1/compliance/expiries?${sp.toString()}`,
      complianceResponseSchema,
      signal,
    );
    return {
      supported: true,
      items: payload.items,
      summary: payload.summary,
    };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return { supported: false, items: [], summary: null };
    }
    throw err;
  }
}
