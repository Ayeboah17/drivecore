import { expect, test } from "@playwright/test";
import {
  apAgeingSchema,
  auditEventSchema,
  balanceSheetSchema,
  cashFlowStatementSchema,
  companyMailSettingsSchema,
  complianceExpiryRowSchema,
  maintenanceScheduleSchema,
  meetingSchema,
  normalizePage,
  pageSchema,
  pnlStatementSchema,
  vatReturnSchema,
  vehicleHistorySchema,
} from "../../src/lib/api/contracts";

test("M16.5.7 Zod contracts normalize exact drivecore-backend f02f39c JSON payloads", () => {
  // 1. P&L from StatementController::show('pnl')
  const pnl = pnlStatementSchema.parse({
    statement: "pnl",
    summary: {
      revenue_minor: 500000,
      expenses_minor: 180000,
      net_profit_minor: 320000,
    },
    rows: [
      {
        code: "4000",
        name: "Rental Revenue",
        type: "revenue",
        debit_minor: 0,
        credit_minor: 500000,
        balance_minor: -500000,
      },
      {
        code: "5000",
        name: "Fleet & Operating Expenses",
        type: "expense",
        debit_minor: 180000,
        credit_minor: 0,
        balance_minor: 180000,
      },
    ],
  });
  expect(pnl.total_revenue_minor).toBe(500000);
  expect(pnl.total_expenses_minor).toBe(180000);
  expect(pnl.net_profit_minor).toBe(320000);
  expect(pnl.revenue_lines).toHaveLength(1);
  expect(pnl.expense_lines).toHaveLength(1);

  // 2. Balance Sheet from StatementController::show('balance-sheet')
  const bs = balanceSheetSchema.parse({
    statement: "balance-sheet",
    summary: {
      assets_minor: 400000,
      liabilities_minor: 80000,
      equity_minor: 0,
      retained_profit_minor: 320000,
      liabilities_and_equity_minor: 400000,
      balance_difference_minor: 0,
    },
    rows: [
      {
        code: "1000",
        name: "Cash & Bank",
        type: "asset",
        debit_minor: 400000,
        credit_minor: 0,
        balance_minor: 400000,
      },
      {
        code: "2100",
        name: "VAT Payable",
        type: "liability",
        debit_minor: 0,
        credit_minor: 80000,
        balance_minor: -80000,
      },
    ],
  });
  expect(bs.total_assets_minor).toBe(400000);
  expect(bs.total_equity_minor).toBe(320000);
  expect(bs.is_balanced).toBe(true);

  // 3. Cash Flow from StatementController::show('cash-flow')
  const cf = cashFlowStatementSchema.parse({
    statement: "cash-flow",
    summary: {
      cash_inflows_minor: 600000,
      cash_outflows_minor: 200000,
      net_cash_flow_minor: 400000,
    },
    rows: [],
  });
  expect(cf.net_cash_change_minor).toBe(400000);
  expect(cf.operating_lines).toHaveLength(2);

  // 4. VAT Return from StatementController::show('vat-return')
  const vat = vatReturnSchema.parse({
    output_vat_minor: 75000,
    input_vat_minor: 15000,
    net_vat_minor: 60000,
  });
  expect(vat.net_vat_payable_minor).toBe(60000);

  // 5. AP Ageing from PayablesController::ageing
  const ap = apAgeingSchema.parse({
    buckets: { current: 10000, d1_30: 5000, d31_60: 0, d61_90: 0, d90_plus: 0 },
    total_outstanding_minor: 15000,
    rows: [],
  });
  expect(ap.total_open_minor).toBe(15000);

  // 6. Flat Laravel paginator on Audit Trail (without company_id)
  const auditPage = normalizePage(
    pageSchema(auditEventSchema).parse({
      current_page: 1,
      last_page: 1,
      per_page: 25,
      total: 1,
      data: [
        {
          id: 42,
          actor_name: "Kofi Yeboah",
          action: "invoice.issued",
          entity_type: "invoice",
          entity_id: 9,
          summary: "invoice.issued invoice #9",
          created_at: "2026-12-01T10:00:00Z",
        },
      ],
    }),
  );
  expect(auditPage.items).toHaveLength(1);
  expect(auditPage.total).toBe(1);

  // 7. Compliance Expiry row from ComplianceController::index
  const comp = complianceExpiryRowSchema.parse({
    id: 700,
    company_id: 1,
    branch_id: 2,
    entity_type: "vehicle",
    entity_id: 10,
    original_name: "insurance.pdf",
    category: "insurance",
    expires_at: "2026-12-10T00:00:00Z",
    bucket: "d14",
  });
  expect(comp.document_id).toBe(700);

  // 8. Preventive Maintenance Schedule from FleetControlController::index
  const sched = maintenanceScheduleSchema.parse({
    id: 5,
    company_id: 1,
    branch_id: 2,
    vehicle_id: 10,
    service_name: "10,000 km Oil Service",
    interval_km: 10000,
    due_status: "scheduled",
    is_active: true,
  });
  expect(sched.status).toBe("ok");

  // 9. Meeting & Mail Settings from PR #14
  const mail = companyMailSettingsSchema.parse({
    provider: "resend",
    host: "smtp.resend.com",
    port: 587,
    encryption: "tls",
    username: "resend",
    has_password: true,
    from_name: "DriveCore",
    from_address: "invites@drivecore.gh",
    is_enabled: true,
    last_tested_at: null,
    last_test_status: null,
  });
  expect(mail.has_password).toBe(true);

  const meeting = meetingSchema.parse({
    id: 1,
    company_id: 1,
    branch_id: 2,
    organizer_user_id: 3,
    organizer: { id: 3, name: "Ama Osei" },
    title: "Standup",
    description: "Daily check-in",
    provider: "webrtc_native",
    room_slug: "drivecore-1-abc",
    join_url: "https://drivecore.app/companies/1/dashboard?meeting=1",
    starts_at: "2026-12-01T08:00:00Z",
    ends_at: "2026-12-01T08:30:00Z",
    status: "live",
    invitees: [{ id: 1, name: "Kofi Yeboah" }],
    created_at: "2026-12-01T07:50:00Z",
  });
  expect(meeting.organizer_name).toBe("Ama Osei");
  expect(meeting.agenda).toBe("Daily check-in");
  expect(meeting.participants).toHaveLength(1);

  // 10. Digital Vehicle File History from VehicleHistoryController::__invoke
  const liveHistory = vehicleHistorySchema.parse({
    vehicle_id: 12,
    rentals: [
      {
        id: 41,
        customer_name: "Accra Logistics Ltd",
        status: "active",
        handed_over_at: "2026-11-28T09:00:00Z",
        returned_at: null,
      },
    ],
    fuel: [
      {
        id: 88,
        fuel_date: "2026-11-29T14:15:00Z",
        litres: 54.5,
        amount_minor: 82000,
        odometer: 45210,
        litres_per_100km: 9.8,
        is_abnormal: false,
      },
    ],
    work_orders: [
      {
        id: 19,
        title: "Brake pad replacement",
        status: "completed",
        total_cost_minor: 45000,
        created_at: "2026-11-20T10:00:00Z",
      },
    ],
    incidents: [],
    compliance: [
      {
        id: 7,
        category: "insurance_policy",
        original_name: "comprehensive-insurance-2026.pdf",
        mime_type: "application/pdf",
        size: 245760,
        expires_at: "2027-06-30T00:00:00Z",
        created_at: "2026-07-01T08:00:00Z",
      },
    ],
  });
  expect(liveHistory.rentals[0].started_at).toBe("2026-11-28T09:00:00Z");
  expect(liveHistory.fuel[0].filled_at).toBe("2026-11-29T14:15:00Z");
  expect(liveHistory.fuel[0].odometer_km).toBe(45210);
  expect(liveHistory.compliance_documents).toHaveLength(1);
  expect(liveHistory.compliance_documents[0].original_name).toBe(
    "comprehensive-insurance-2026.pdf",
  );

  // Legacy/demo compliance object shape remains supported
  const demoHistory = vehicleHistorySchema.parse({
    vehicle_id: 12,
    rentals: [],
    fuel: [],
    work_orders: [],
    incidents: [],
    compliance: {
      insurance_provider: "Enterprise Insurance",
      insurance_policy_number: "POL-991",
      insurance_expires_at: "2027-01-01",
      roadworthy_expires_at: "2026-12-31",
      licence_expires_at: "2026-12-31",
    },
  });
  expect(demoHistory.compliance.insurance_provider).toBe("Enterprise Insurance");
  expect(demoHistory.compliance_documents).toHaveLength(0);
});
