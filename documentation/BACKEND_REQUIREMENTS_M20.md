# Backend Requirements — Milestone 20 (Sales Commissions, Executive Maintenance KPIs, Scheduled Reporting, 4-Stage Asset Disposal, Live GPS/Telematics & QR/Barcode Resolution)

> **Scope note**: Per project scope, `drivecore-backend` has NOT been modified by the frontend workspace. This document specifies the exact Laravel 11 / PostgreSQL contracts, migrations, validation rules, GL postings, and API endpoints required to back the Milestone 20 frontend features already verified against the seeded Demo API server.

---

## 1. Vehicle / Asset Extensions
Add the following columns to `vehicles`:
- `ownership_type`: `enum('company_owned', 'third_party')` default `'company_owned'`
- `owner_partner_name`: `string(160)` nullable
- `replacement_value_minor`: `unsignedBigInteger` nullable (defaults to `acquisition_cost_minor` when null; used as Replacement Asset Value / RAV for Phase 8 KPIs)
- Computed / exposed field on `VehicleResource`: `asset_tag_code` (`"DC-AST-{company_id}-{id}-{registration}"`)

---

## 2. Sales Commission & Quarterly Performance Bonus Engine

### 2.1 Tables
- `sales_targets`: `id`, `company_id`, `user_id`, `quarter_label` (e.g. `2026-Q4`), `target_revenue_minor`, timestamps.
- `commission_runs`: `id`, `company_id`, `period_label`, `quarter_label`, `status` (`draft | pending_approval | approved | rejected | finalized`), `total_eligible_revenue_minor`, `total_commission_minor`, `total_bonus_minor`, `grand_total_minor`, `approval_request_id`, `gl_journal_entry_id`, `finalized_by`, `finalized_at`, timestamps.
- `commission_lines`: `id`, `commission_run_id`, `invoice_id`, `invoice_number`, `vehicle_id`, `vehicle_registration`, `asset_class`, `ownership_type`, `collected_net_minor`, `finder_user_id`, `finder_rate_pct`, `finder_amount_minor`, `manager_user_id`, `manager_rate_pct`, `manager_amount_minor`, `cap_applied_minor`, `capped_total_minor`, `bonus_minor`.

### 2.2 SOP Business Rules (Authoritative on Backend)
1. **Cash-Basis Accrual**: Only collected/paid rental principal (excluding VAT & security deposits, net of voided invoices and posted credit notes) accrues commission.
2. **Ownership Rates**:
   - `third_party`: `10%` Finder + `10%` Management (`80%` Company/Partner net).
   - `company_owned`: `3%` Finder + `3%` Management.
3. **Per-Deal Caps**:
   - `asset_class === 'vehicle'`: capped at **GHS 50,000** (`5,000,000` minor units) total per deal.
   - `asset_class === 'heavy_equipment'`: capped at **GHS 100,000** (`10,000,000` minor units) total per deal.
   - When `finder + manager > cap`, scale both proportionally.
4. **Quarterly Performance Bonus**: When a rep's collected revenue in `quarter_label` is `>= 120%` of their `sales_targets.target_revenue_minor`, add `+5%` bonus on their eligible quarterly commission total.
5. **Approval & GL Posting**:
   - `POST /api/v1/commissions/runs/{id}/submit-approval`: creates `ApprovalRequest` (`type = "commission_payout"`, `entity_type = "commission_run"`, `approver_chain = ["general-manager"]`).
   - `POST /api/v1/commissions/runs/{id}/finalize`: requires `invoices.manage`; hard-blocks with `422` (`errors.commission`) unless `status === "approved"` (GM approved). Posts balanced GL entry (`Dr 5000 Fleet & Operating Expenses / Cr 2000 Supplier & Commission Payables`) and writes `AuditEvent` (`commission_run.finalized`).

### 2.3 Endpoints
- `GET /api/v1/commissions/runs?company_id={id}`
- `POST /api/v1/commissions/runs` (`{ company_id, period_label, quarter_label }`)
- `POST /api/v1/commissions/runs/{id}/submit-approval`
- `POST /api/v1/commissions/runs/{id}/finalize`
- `GET /api/v1/commissions/targets?company_id={id}`
- `PATCH /api/v1/commissions/targets/{id}` (`{ target_revenue_minor }`)

---

## 3. Executive Maintenance KPI Scorecard & Scheduled SOP Reports

### 3.1 `GET /api/v1/reports/maintenance-kpis?company_id={id}&branch_id={id?}`
Returns live SOP Phase 8 calculations:
- `availability_pct` (target `>= 85%`)
- `pmc_pct` (Preventive Maintenance Compliance, target `>= 95%`)
- `mtbf_hours` (target `>= 150 hrs`)
- `mttr_hours` (target `<= 4 hrs`)
- `first_pick_spares_pct` (OEM parts in stock above `min_stock` ÷ active SKUs, target `>= 95%`)
- `downtime_reduction_pct` (target `40%`)
- `scheduled_pct`, `unscheduled_pct` (target `80% / 20%`)
- `rav_threshold_pct` (default `50%`)
- `category_availability[]`: `{ category, total, available, availability_pct }`
- `asset_economics[]`: `{ vehicle_id, registration, make_model, asset_class, replacement_value_minor, cumulative_maintenance_minor, maint_pct_of_rav, cost_per_km_minor, cost_per_hour_minor, recommend_replacement }`
- `hydraulic_electrical_watchlist[]`: `{ vehicle_id, registration, make_model, risk_system, risk_level, open_issues_count, reason }`
- `dealer_scorecards[]`: `{ dealer_name, total_work_orders, completed_work_orders, open_work_orders, avg_turnaround_hours, sla_compliance_pct, total_spend_minor }`
- `replacement_recommendations[]`: assets where `maint_pct_of_rav >= rav_threshold_pct`

### 3.2 Scheduled Executive Reports
Pre-seeded 6 SOP report keys: `daily_handover` (4:30 PM daily), `daily_maintenance` (Daily), `weekly_exec_maintenance` (Tuesday 9:00 AM), `monthly_exec_kpi_pack` (7th business day), `monthly_bank_reconciliation` (10th day of month), `quarterly_dealer_strategic` (Within 15 days of quarter-end).
- `GET /api/v1/reports/schedules?company_id={id}`
- `PATCH /api/v1/reports/schedules/{id}` (`{ recipients: string[], is_active: boolean }`)
- `POST /api/v1/reports/schedules/{id}/run` (dispatches report via Company SMTP Mail Settings, updates `last_run_at` / `last_status`, writes `AuditEvent` `report_schedule.dispatched`)

---

## 4. 4-Stage Asset Disposal Governance Upgrade
- Upgrade `POST /api/v1/fixed-assets/{id}/request-disposal`:
  - Accepts `disposal_method` (`auction | private_sale | trade_in | scrap_decommission`), `reserve_price_minor`, `buyer_or_auction_house`, `reason`.
  - Creates 4-stage `ApprovalRequest` (`type = "vehicle_disposal"`, `entity_type = "fixed_asset"`, `approver_chain = ["general-manager", "coo", "ceo", "board-member"]`).
  - Exposes `disposal_approval_request_id`, `disposal_approval_steps`, `disposal_method`, `reserve_price_minor`, `buyer_or_auction_house` on `FixedAssetResource`.
- Upgrade `POST /api/v1/fixed-assets/{id}/dispose`:
  - Hard-blocks with `422` (`errors.disposal`) unless `disposal_approval_status === "approved"` (Stage 4 Board Director signed off).
  - Posts balanced Gain/Loss GL journal (`Dr 1000` proceeds, `Dr 1590` accum. depr., `Dr 5900` loss or `Cr 4900` gain, `Cr 1500` asset cost) and retires linked vehicle.

---

## 5. Provider-Agnostic Live GPS & Telematics Engine
- `GET /api/v1/telematics/overview?company_id={id}&branch_id={id?}` → `{ snapshots[], geofences[], alerts[] }`
- `POST /api/v1/telematics/geofences` (`{ company_id, branch_id, name, center_lat, center_lng, radius_km, assigned_vehicle_ids, alert_on_exit }`)
- `PATCH /api/v1/telematics/geofences/{id}`
- `POST /api/v1/telematics/ingest` (provider-agnostic webhook payload `{ company_id, vehicle_id, latitude, longitude, speed_kmh, heading_deg, ignition_on, odometer_km, engine_hours, fuel_level_pct, battery_voltage, ecu_fault_codes[], provider }`):
  - Syncs `odometer` & `engine_hours` onto `vehicles` and recalculates linked `maintenance_schedules` (`due_soon` / `overdue`).
  - Evaluates assigned geofences (Haversine distance > `radius_km` → creates `geofence_breach` alert), sudden fuel drops (`>= 12%` → `fuel_loss`), `speed_kmh > 100` (`overspeed`), and non-empty `ecu_fault_codes` (`ecu_fault`).
- `POST /api/v1/telematics/alerts/{id}/acknowledge`
- `POST /api/v1/telematics/alerts/{id}/create-incident` (promotes a telematics/ECU alert into a CMMS `VehicleIncident` and links `incident_id`).

---

## 6. QR & Code-128 Barcode Tag Resolution
- `GET /api/v1/scan/resolve?company_id={id}&code={string}`:
  - Resolves `DC-AST-{companyId}-{vehicleId}-{reg}`, `DC-PRT-{companyId}-{partId}-{sku}`, exact vehicle registration, or exact spare part SKU strictly within `company_id`.
  - Returns `{ data: { entity_type: "vehicle" | "part", entity_id, tag_code, title, subtitle, status, href, vehicle?, part? } }` or `404` if not found / cross-company.
