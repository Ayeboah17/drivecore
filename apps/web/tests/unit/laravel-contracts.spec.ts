import { expect, test } from "@playwright/test";
import {
  apAgeingSchema,
  approvalRequestSchema,
  assignableRoleNames,
  auditEventSchema,
  balanceSheetSchema,
  calculateSopCommissionDeal,
  canDecideApprovalRequest,
  cashFlowStatementSchema,
  commissionRunSchema,
  companyMailSettingsSchema,
  companySettingsSchema,
  complianceExpiryRowSchema,
  complianceSummarySchema,
  contractSignaturesSchema,
  dailyInspectionSchema,
  evaluateDriverCompliance,
  evaluateIncidentSla,
  formatAssetTagCode,
  formatPartTagCode,
  getVehicleWarrantyState,
  heavyEquipmentCategories,
  isHeavyEquipmentCategory,
  isPrivilegedRole,
  maintenanceKpiScorecardSchema,
  maintenanceScheduleSchema,
  meetingSchema,
  normalizePage,
  pageSchema,
  partSchema,
  pnlStatementSchema,
  rentalSchema,
  rentalSettlementSchema,
  resolveQuotationApprovalChain,
  resolveVehicleReadiness,
  scanResolveResultSchema,
  scheduledReportSchema,
  telematicsOverviewSchema,
  vatReturnSchema,
  vehicleComponentSchema,
  vehicleHistorySchema,
  vehicleIncidentSchema,
  vehicleInspectionSchema,
  vehicleSchema,
  workOrderSchema,
  yardPreservationSchema,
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

  // 11. M17 20-Role SOP Catalog, Multi-Step Approval Segregation, d15 Compliance & Vehicle Readiness
  expect(assignableRoleNames).toHaveLength(20);
  expect(isPrivilegedRole("legal-compliance")).toBe(true);
  expect(isPrivilegedRole("coo")).toBe(true);
  expect(isPrivilegedRole("board-member")).toBe(true);
  expect(isPrivilegedRole("internal-auditor")).toBe(true);
  expect(isPrivilegedRole("commercial-manager")).toBe(false);

  expect(resolveQuotationApprovalChain(0, false)).toEqual([]);
  expect(resolveQuotationApprovalChain(5, false)).toEqual(["commercial-manager"]);
  expect(resolveQuotationApprovalChain(12, false)).toEqual(["general-manager"]);
  expect(resolveQuotationApprovalChain(18, false)).toEqual([
    "legal-compliance",
    "general-manager",
  ]);
  expect(resolveQuotationApprovalChain(0, true)).toEqual([
    "legal-compliance",
    "general-manager",
  ]);

  const multiStepApr = approvalRequestSchema.parse({
    id: 320,
    company_id: 1,
    branch_id: 2,
    type: "discount",
    entity_type: "quotation",
    entity_id: 121,
    title: "Quotation #121 — 18% discount",
    requester_id: 7,
    requested_value: "18",
    reason: "Mining contract",
    status: "pending",
    current_step_order: 1,
    required_role: "legal-compliance",
    steps: [
      { step_order: 1, role: "legal-compliance", status: "pending" },
      { step_order: 2, role: "general-manager", status: "pending" },
    ],
  });

  const makeActor = (id: number, role: string) => ({
    id,
    name: "Actor",
    email: "actor@drivecore.demo",
    is_platform_admin: false,
    must_change_password: false,
    two_factor_enabled: true,
    two_factor_enrollment_required: false,
    roles: [role],
    permissions: ["approvals.decide", "quotations.approve_discount"],
    companies: [{ id: 1, name: "Co", branch_id: null }],
  });

  // Legal can decide Step 1; GM cannot skip Step 1; Requester #7 cannot self-approve
  expect(canDecideApprovalRequest(makeActor(14, "legal-compliance"), multiStepApr)).toBe(true);
  expect(canDecideApprovalRequest(makeActor(11, "general-manager"), multiStepApr)).toBe(false);
  expect(canDecideApprovalRequest(makeActor(7, "legal-compliance"), multiStepApr)).toBe(false);

  // Legacy d14 compliance payloads normalize cleanly to SOP d15
  const legacyCompRow = complianceExpiryRowSchema.parse({
    id: 700,
    company_id: 1,
    branch_id: 2,
    original_name: "roadworthy.pdf",
    category: "roadworthy",
    expires_at: "2026-12-18T00:00:00Z",
    bucket: "d14",
  });
  expect(legacyCompRow.bucket).toBe("d15");
  const legacyCompSum = complianceSummarySchema.parse({
    expired: 1,
    d7: 1,
    d14: 2,
    d30: 1,
    valid: 4,
  });
  expect(legacyCompSum.d15).toBe(2);

  // Vehicle operational readiness distinguishes expired compliance and 24h reservations
  expect(
    resolveVehicleReadiness(
      {
        status: "available",
        insurance_expires_at: "2026-11-01",
        roadworthy_expires_at: "2027-05-01",
        licence_expires_at: "2027-05-01",
      },
      "2026-12-07",
    ),
  ).toBe("expired_compliance");

  // 12. M18 Heavy Equipment, Warranty State, Multi-Meter PM, Daily Check, Yard Preservation, LOTO/RTS & 4-Tier SLA
  expect(heavyEquipmentCategories).toHaveLength(8);
  expect(isHeavyEquipmentCategory("excavator")).toBe(true);
  expect(isHeavyEquipmentCategory("generator")).toBe(true);
  expect(isHeavyEquipmentCategory("suv")).toBe(false);

  const excavator = vehicleSchema.parse({
    id: 16,
    company_id: 1,
    branch_id: 2,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-08T00:00:00Z",
    registration: "HE-CAT320-25",
    make: "Caterpillar",
    model: "320D",
    year: 2025,
    category: "excavator",
    odometer: 0,
    status: "available",
    asset_class: "heavy_equipment",
    primary_meter: "hours",
    engine_hours: "1245.5",
    motor_serial_number: "CAT-C7.1-88412",
    maintenance_responsibility: "external_dealer",
    dealer_name: "Zonda Triton Motors",
    warranty_starts_at: "2026-01-01",
    warranty_ends_at: "2027-06-01",
  });
  expect(excavator.engine_hours).toBe(1245.5);
  expect(getVehicleWarrantyState(excavator, "2026-12-08")).toBe(
    "active_dealer_warranty",
  );
  expect(getVehicleWarrantyState(excavator, "2027-08-01")).toBe(
    "expired_dealer_warranty",
  );
  expect(
    getVehicleWarrantyState(
      { maintenance_responsibility: "internal_workshop" },
      "2026-12-08",
    ),
  ).toBe("internal");

  const pmHours = maintenanceScheduleSchema.parse({
    id: 162,
    company_id: 1,
    branch_id: 2,
    vehicle_id: 16,
    service_name: "250h Hydraulic PM",
    pm_tier: "monthly_250h",
    interval_hours: 250,
    last_service_hours: 1000,
    next_due_hours: 1250,
    current_engine_hours: 1245,
    status: "due_soon",
  });
  expect(pmHours.pm_tier).toBe("monthly_250h");
  expect(pmHours.next_due_hours).toBe(1250);

  const yardLog = yardPreservationSchema.parse({
    id: 185,
    company_id: 1,
    branch_id: 2,
    vehicle_id: 17,
    checked_at: "2026-12-05",
    rust_proofing_ok: true,
    shelter_storage_ok: true,
    engine_turn_ok: true,
    fluid_sampling_ok: true,
    engine_hours: 980,
  });
  expect(yardLog.fluid_sampling_ok).toBe(true);

  const dailyCheck = dailyInspectionSchema.parse({
    id: 188,
    company_id: 1,
    branch_id: 2,
    vehicle_id: 16,
    shift_type: "pre_start",
    inspected_at: "2026-12-08",
    odometer: 0,
    engine_hours: 1245,
    engine_oil_ok: true,
    coolant_ok: true,
    hydraulic_sight_glass_ok: true,
    hose_leaks_none: false,
    battery_24v_ok: true,
    lights_warnings_ok: true,
    brakes_ok: true,
    tyres_tracks_ok: true,
    safety_gear_ok: true,
    overall_passed: false,
    supervisor_signed_by: "Ama Yeboah",
    auto_incident_id: 155,
  });
  expect(dailyCheck.auto_incident_id).toBe(155);

  const oemPart = partSchema.parse({
    id: 203,
    company_id: 1,
    branch_id: 2,
    sku: "HYD-FLT-320D",
    oem_part_number: "CAT-1R-0777",
    part_condition: "brand_new_oem",
    name: "CAT Hydraulic Filter",
    unit_cost_minor: 85000,
    min_stock: 3,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  });
  expect(oemPart.part_condition).toBe("brand_new_oem");

  const wo = workOrderSchema.parse({
    id: 141,
    company_id: 1,
    branch_id: 2,
    vehicle_id: 10,
    created_by: 9,
    title: "Major Overhaul",
    status: "completed",
    due_at: "2026-12-10",
    labour_cost_minor: 100000,
    parts_cost_minor: 50000,
    maintenance_route: "internal_workshop",
    loto_verified: true,
    loto_tag_number: "LOTO-0141",
    rts_certificate: {
      hydraulic_pressure_test_passed: true,
      electrical_load_test_passed: true,
      safety_validation_passed: true,
      planner_signed_by: "Sena Agyeman",
      manager_signed_by: "Kwabena Yeboah",
    },
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-02T00:00:00Z",
  });
  expect(wo.rts_certificate?.safety_validation_passed).toBe(true);

  const tier1Inc = vehicleIncidentSchema.parse({
    id: 151,
    company_id: 1,
    branch_id: 2,
    vehicle_id: 15,
    incident_type: "breakdown",
    severity: "major",
    sla_tier: "tier_1_critical",
    loto_required: true,
    occurred_at: "2026-12-07T00:00:00Z",
    description: "Hydraulic failure",
    status: "reported",
  });
  const slaEval = evaluateIncidentSla(
    tier1Inc,
    Date.parse("2026-12-08T02:00:00Z"),
  );
  expect(slaEval.slaStatus).toBe("breached");
  expect(slaEval.gmEscalationRequired).toBe(true);
  expect(slaEval.rcaRequired).toBe(true);
  expect(slaEval.rcaCompleted).toBe(false);

  // 13. M19 Lease E-Signatures, Driver HR/Medical/HSE Clearance, 11-Point Inspection & Phase 7 Settlement
  const clearedDriver = evaluateDriverCompliance(
    {
      driver_licence_expires_at: "2027-06-01",
      medical_clearance_expires_at: "2027-03-01",
      hse_certification_expires_at: "2027-04-01",
    },
    "2026-12-10",
  );
  expect(clearedDriver.cleared).toBe(true);
  expect(clearedDriver.issues).toHaveLength(0);

  const expiredDriver = evaluateDriverCompliance(
    {
      driver_licence_expires_at: "2027-06-01",
      medical_clearance_expires_at: "2026-11-30",
      hse_certification_expires_at: null,
    },
    "2026-12-10",
  );
  expect(expiredDriver.cleared).toBe(false);
  expect(expiredDriver.issues).toHaveLength(2);

  const sigs = contractSignaturesSchema.parse({
    customer_name: "Daniel Obeng",
    customer_signature_data_url: "data:image/png;base64,abc",
    customer_signed_at: "2026-12-10T09:00:00Z",
    guarantor_name: "Kwame Boateng",
    guarantor_signature_data_url: "data:image/png;base64,def",
    guarantor_signed_at: "2026-12-10T09:01:00Z",
  });
  expect(sigs.guarantor_name).toBe("Kwame Boateng");

  const m19Rental = rentalSchema.parse({
    id: 601,
    company_id: 1,
    branch_id: 2,
    reservation_id: 500,
    vehicle_id: 10,
    status: "returned",
    handed_over_at: "2026-12-01T08:00:00Z",
    returned_at: "2026-12-10T08:00:00Z",
    handover_odometer: 10000,
    return_odometer: 12000,
    handover_notes: "Clean handover",
    return_notes: "Returned clean",
    deposit_status: "partially_refunded",
    handover_engine_hours: 1200,
    return_engine_hours: 1240,
    contract_signatures: sigs,
    driver_compliance_status: "cleared",
    driver_compliance_issues: [],
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-10T00:00:00Z",
  });
  expect(m19Rental.deposit_status).toBe("partially_refunded");
  expect(m19Rental.return_engine_hours).toBe(1240);

  const m19Insp = vehicleInspectionSchema.parse({
    id: 130,
    company_id: 1,
    branch_id: 2,
    rental_id: 600,
    vehicle_id: 11,
    type: "handover",
    odometer: 63800,
    engine_hours: 0,
    fuel_level_pct: 100,
    engine_oil_coolant_ok: true,
    hydraulics_hoses_ok: true,
    electrical_24v_ok: true,
    brakes_ok: true,
    tyres_tracks_ok: true,
    safety_gear_ok: true,
    gps_tracker_ok: true,
    driver_licence_verified: true,
    driver_medical_hse_verified: true,
    photos: [
      {
        slot: "front",
        data_url: "data:image/png;base64,abc",
        captured_at: "2026-12-10T09:00:00Z",
        latitude: 5.6052,
        longitude: -0.1668,
      },
    ],
  });
  expect(m19Insp.photos).toHaveLength(1);
  expect(m19Insp.brakes_ok).toBe(true);

  const m19Settlement = rentalSettlementSchema.parse({
    id: 650,
    company_id: 1,
    branch_id: 2,
    rental_id: 600,
    status: "pending_approval",
    security_deposit_minor: 500000,
    excess_km: 400,
    excess_km_fee_minor: 180000,
    fuel_shortage_pct: 25,
    fuel_shortage_fee_minor: 37500,
    damage_repair_estimate_minor: 50000,
    total_deductions_minor: 267500,
    net_refund_minor: 232500,
    balance_due_minor: 0,
    approval_request_id: 1020,
    approval_steps: [
      { step_order: 1, role: "operations-manager", status: "approved" },
      { step_order: 2, role: "maintenance-manager", status: "pending" },
      { step_order: 3, role: "credit-control-manager", status: "pending" },
      { step_order: 4, role: "general-manager", status: "pending" },
    ],
  });
  expect(m19Settlement.net_refund_minor).toBe(232500);
  expect(m19Settlement.approval_steps).toHaveLength(4);

  // 14. M20 Sales Commissions, Maintenance KPI Scorecard, Scheduled Reports, Telematics & QR Tagging
  // Third-party asset: 10% finder + 10% management (80% company)
  const thirdPartyDeal = calculateSopCommissionDeal({
    collectedNetMinor: 780000,
    ownershipType: "third_party",
    assetClass: "vehicle",
  });
  expect(thirdPartyDeal.finderRatePct).toBe(10);
  expect(thirdPartyDeal.managerRatePct).toBe(10);
  expect(thirdPartyDeal.finderAmountMinor).toBe(78000);
  expect(thirdPartyDeal.managerAmountMinor).toBe(78000);
  expect(thirdPartyDeal.capApplied).toBe(false);

  // Company-owned asset: 3% finder + 3% management
  const ownedDeal = calculateSopCommissionDeal({
    collectedNetMinor: 1000000,
    ownershipType: "company_owned",
    assetClass: "vehicle",
  });
  expect(ownedDeal.finderAmountMinor).toBe(30000);
  expect(ownedDeal.managerAmountMinor).toBe(30000);
  expect(ownedDeal.capApplied).toBe(false);

  // Vehicle cap: GHS 50,000 (5,000,000 pesewas) combined finder + management
  const cappedVehicle = calculateSopCommissionDeal({
    collectedNetMinor: 40000000,
    ownershipType: "third_party",
    assetClass: "vehicle",
  });
  expect(cappedVehicle.capApplied).toBe(true);
  expect(cappedVehicle.cappedTotalMinor).toBe(5000000);

  // Excavator/heavy equipment cap: GHS 100,000 (10,000,000 pesewas)
  const cappedExcavator = calculateSopCommissionDeal({
    collectedNetMinor: 80000000,
    ownershipType: "third_party",
    assetClass: "heavy_equipment",
  });
  expect(cappedExcavator.capApplied).toBe(true);
  expect(cappedExcavator.cappedTotalMinor).toBe(10000000);

  expect(formatAssetTagCode(1, 16, "HE-CAT320-25")).toBe(
    "DC-AST-1-16-HE-CAT320-25",
  );
  expect(formatPartTagCode(1, 203, "HYD-FLT-320D")).toBe(
    "DC-PRT-1-203-HYD-FLT-320D",
  );

  const parsedRun = commissionRunSchema.parse({
    id: 700,
    company_id: 1,
    period_label: "2026-Q4",
    quarter_label: "2026-Q4",
    status: "draft",
    total_eligible_revenue_minor: 780000,
    total_commission_minor: 156000,
    total_bonus_minor: 39000,
    grand_total_minor: 195000,
    lines: [],
  });
  expect(parsedRun.grand_total_minor).toBe(195000);

  const parsedKpi = maintenanceKpiScorecardSchema.parse({
    availability_pct: 86.7,
    pmc_pct: 96.0,
    mtbf_hours: 168.5,
    mttr_hours: 3.4,
    first_pick_spares_pct: 95.8,
    downtime_reduction_pct: 42.1,
    scheduled_pct: 81.5,
    unscheduled_pct: 18.5,
    category_availability: [],
    asset_economics: [],
    hydraulic_electrical_watchlist: [],
    dealer_scorecards: [],
  });
  expect(parsedKpi.availability_pct).toBe(86.7);

  const parsedSched = scheduledReportSchema.parse({
    id: 1,
    company_id: 1,
    report_key: "daily_handover",
    title: "Daily Handover Report",
    sop_deadline: "4:30 PM daily",
    cadence: "daily",
    recipients: ["ops@drivecore.demo"],
    is_active: true,
    last_run_at: null,
    last_status: "never_run",
  });
  expect(parsedSched.report_key).toBe("daily_handover");

  const parsedTelematics = telematicsOverviewSchema.parse({
    geofences: [],
    snapshots: [],
    alerts: [],
  });
  expect(parsedTelematics.snapshots).toHaveLength(0);

  const parsedScan = scanResolveResultSchema.parse({
    entity_type: "vehicle",
    entity_id: 16,
    tag_code: "DC-AST-1-16-HE-CAT320-25",
    title: "HE-CAT320-25",
    subtitle: "Caterpillar 320D",
    status: "available",
    href: "/companies/1/vehicles/16",
  });
  expect(parsedScan.entity_id).toBe(16);

  // 15. M20B VehicleComponent normalizes legacy battery positions (e.g. "Main" -> "BATTERY")
  const legacyBattery = vehicleComponentSchema.parse({
    id: 171,
    company_id: 1,
    branch_id: 2,
    vehicle_id: 11,
    component_type: "battery",
    serial_number: "VRT-HD-2025-1102",
    brand_model: "Varta Silver Dynamic 95Ah",
    position: "Main",
    installed_at: "2026-09-01",
    installed_odometer: null,
    status: "active",
  });
  expect(legacyBattery.position).toBe("BATTERY");
  expect(legacyBattery.installed_odometer).toBe(0);

  // 16. M20C PR #16 Company Policy Settings (discount bands, return settlement defaults, operational targets)
  const pr16Settings = companySettingsSchema.parse({
    company_id: 1,
    currency: "GHC",
    vat_rate_pct: 15,
    discount_approval_threshold_pct: 10,
    discount_approval_bands: [
      { up_to_pct: 5, approver_role: "commercial-manager" },
      { up_to_pct: 15, approver_role: "general-manager" },
      { up_to_pct: 100, approver_role: "legal-compliance" },
    ],
    return_settlement_defaults: {
      daily_km_limit: 250,
      daily_hours_limit: 10,
      excess_km_rate_minor: 450,
      excess_hours_rate_minor: 25000,
      fuel_shortage_pct_rate_minor: 1500,
      late_return_hourly_minor: 15000,
    },
    operational_targets: {
      fleet_availability_pct: 85,
      tier_1_triage_minutes: 30,
    },
    operational_target_definitions: {
      fleet_availability_pct: {
        label: "Fleet availability",
        unit: "percent",
        min: 0,
        max: 100,
      },
      tier_1_triage_minutes: {
        label: "Tier 1 triage deadline",
        unit: "minutes",
        min: 1,
        max: 525600,
        integer: true,
      },
    },
  });
  expect(pr16Settings.discount_approval_bands).toHaveLength(3);
  expect(pr16Settings.return_settlement_defaults.daily_km_limit).toBe(250);
  expect(pr16Settings.operational_targets.fleet_availability_pct).toBe(85);
});
