# DriveCore Enterprise Backend Requirements — Milestones 17 to 20 (Consolidated Specification)

**Document Version:** 2.0 (Consolidated M17 + M18 + M19 + M20 + M20B)  
**Target Stack:** Laravel 11 / PHP 8.3 / PostgreSQL (`drivecore-backend`)  
**Reference Documents:**
- `Drivecore Solutions 360 Enterprise Lease Operations SOP (2).docx`
- `DriveCore ERP/CMMS – System Specification and Gap Analysis` (7 December 2026)

> **Frontend Backward-Compatibility & Scope Note:** Per project scope, `drivecore-backend` has **NOT** been modified by the frontend workspace. `drivecore-frontend` includes defensive Zod normalizers so it operates cleanly against `drivecore-backend` `main` (`f02f39c`) during rollout while unlocking every enterprise SOP capability documented below once deployed. All routes are already wired in the frontend Next.js proxy allowlist (`apps/web/src/lib/server/backend-proxy.ts`) and verified end-to-end against the seeded Demo API server.

---

## Table of Contents

1. [Master API Endpoint Index (M17–M20)](#1-master-api-endpoint-index-m17m20)
2. [Milestone 17 — 20-Role RBAC, MFA Governance, Multi-Stage Approval Engine, Phase 3 KYC/Credit Gate, 5-Bucket Readiness & 30/15/7-Day Compliance](#2-milestone-17--governance-approvals-kyc-readiness--compliance)
3. [Milestone 18 — Heavy Equipment Digital Asset File, Non-Destructive Compliance Edits, Warranty Lock, Yard Preservation & 4-Tier Enterprise CMMS](#3-milestone-18--heavy-equipment-compliance-fixes--4-tier-enterprise-cmms)
4. [Milestone 19 & 20B — Dual-Path Lease Execution (Optional Digital E-Signatures OR Uploaded Signed Contract), Driver HSE Gate, 11-Point Inspections & Phase 7 Automated Return Settlement](#4-milestone-19--20b--dual-path-lease-execution-hse-gate-inspections--phase-7-settlement)
5. [Milestone 20 — Sales Commissions & Quarterly Bonus, Executive Maintenance KPIs, 6 Scheduled Reports, 4-Stage Asset Disposal, Live GPS/Telematics & QR/Barcode Tagging](#5-milestone-20--sales-commissions-executive-kpis-disposal-telematics--qr-tagging)
6. [Cross-Cutting Fixes & Contract Notes (Tyres & Batteries)](#6-cross-cutting-fixes--contract-notes)

---

## 1. Master API Endpoint Index (M17–M20)

| Milestone | Method | Endpoint | Auth / Permission | Summary |
| :--- | :---: | :--- | :--- | :--- |
| M17 | `POST` | `/api/v1/customers/{id}/kyc-clearance` | `credit.manage` or `legal-compliance` | Update customer KYC checklist, guarantor details & clearance status |
| M17 | `PATCH` | `/api/v1/customers/{id}/credit` | `credit.manage` | Credit limit update with automatic SOP approval escalation (`> GHS 100k` → CEO) |
| M17 | `POST` | `/api/v1/reservations/{id}/confirm-payment` | `invoices.manage` / `reservations.manage` | Confirm upfront payment & deposit on `pending_payment` retail reservations |
| M17 | `GET` | `/api/v1/compliance/expiries` | `documents.view` | 30 / 15 / 7-day compliance buckets (`expired`, `d7`, `d15`, `d30`, `valid`) |
| M18 | `PATCH` | `/api/v1/vehicles/{id}/compliance` | `vehicles.manage` or `documents.manage` | Non-destructive renewal of Insurance, Roadworthy & Licence dates (even while rented) |
| M18 | `GET/POST` | `/api/v1/yard-preservations` | `work_orders.access` / `work_orders.change` | Log idle-yard preservation checks (rust-proofing, shelter, engine turn, fluid sampling) |
| M18 | `GET/POST` | `/api/v1/daily-inspections` | `work_orders.access` / `rentals.view` | Daily pre-start / post-shift checks with automatic safety hold & incident escalation |
| M18 | `POST` | `/api/v1/maintenance-schedules/{id}/generate-work-order` | `work_orders.change` | Generate warranty-aware Work Order directly from multi-meter PM schedule |
| M18 | `POST` | `/api/v1/incidents/{id}/rca` | `work_orders.change` | Submit mandatory 48-hour 5-Why RCA for Tier 1 Critical incidents |
| M19/20B | `POST` | `/api/v1/rentals/{id}/sign-contract` | `rentals.manage` or `quotations.manage` | Optional digital Customer + Guarantor lease e-signatures |
| M19/20B | `POST` | `/api/v1/rentals/{id}/handover` | `rentals.manage` / assigned driver | Enforces Dual-Path Lease Gate (digital e-sign OR uploaded `contract` doc), Driver HSE, 11-point safety & 6 photos; inspection e-sign optional |
| M19/20B | `POST` | `/api/v1/rentals/{id}/return` | `rentals.manage` / assigned driver | Records return inspection (e-sign optional) & auto-generates `draft` `RentalSettlement` |
| M19 | `GET/PATCH` | `/api/v1/rentals/{id}/settlement` | `rentals.view` / `work_orders.change` | View return variance breakdown & enter Maintenance damage repair estimate |
| M19 | `POST` | `/api/v1/rentals/{id}/settlement/submit-approval` | `rentals.manage` / `work_orders.change` | Initiate 4-stage sequential settlement approval (`Ops → Maint → Credit → GM`) |
| M19 | `POST` | `/api/v1/rentals/{id}/settlement/finalize` | `invoices.manage` | Hard-gated on GM approval (`422` otherwise); posts balanced GL & issues balance-due invoice |
| M20 | `GET/POST` | `/api/v1/commissions/targets` & `PATCH /{id}` | `invoices.view` / `invoices.manage` | Quarterly sales revenue targets (`>=120%` triggers `+5%` bonus) |
| M20 | `GET/POST` | `/api/v1/commissions/runs` | `invoices.view` / `invoices.manage` | Calculate cash-basis commission schedule on PAID rental principal |
| M20 | `POST` | `/api/v1/commissions/runs/{id}/submit-approval` | `invoices.manage` | Submit commission schedule to General Manager (`type = "commission_payout"`) |
| M20 | `POST` | `/api/v1/commissions/runs/{id}/finalize` | `invoices.manage` | Hard-gated on GM approval (`422`); posts balanced GL (`Dr 5000 / Cr 2000`) |
| M20 | `GET` | `/api/v1/reports/maintenance-kpis` | `reports.view` | Live 6 SOP Maintenance KPIs, 80/20 mix, RAV %, Risk Watchlist, Dealer Scorecards |
| M20 | `GET/PATCH` | `/api/v1/reports/schedules` & `PATCH /{id}` | `reports.view` / `settings.manage` | Manage recipients & active toggle for all 6 SOP scheduled reports |
| M20 | `POST` | `/api/v1/reports/schedules/{id}/run` | `reports.view` | Dispatch scheduled report via Company SMTP Mail Settings & audit |
| M20 | `POST` | `/api/v1/fixed-assets/{id}/request-disposal` | `invoices.manage` | Initiate 4-stage sequential disposal (`GM → COO → CEO → Board`) with auction/reserve fields |
| M20 | `POST` | `/api/v1/fixed-assets/{id}/dispose` | `invoices.manage` | Hard-gated on Stage 4 Board approval (`422`); posts Gain/Loss GL & retires asset |
| M20 | `GET` | `/api/v1/telematics/overview` | `vehicles.view` | Live fleet GPS snapshots, geofences & open/acknowledged alerts |
| M20 | `POST/PATCH` | `/api/v1/telematics/geofences` & `PATCH /{id}` | `vehicles.manage` | Create / update operational geofences |
| M20 | `POST` | `/api/v1/telematics/ingest` | Webhook / `vehicles.manage` | Provider-agnostic telemetry ingestion, Haversine geofence/fuel/overspeed/ECU alerts & PM meter sync |
| M20 | `POST` | `/api/v1/telematics/alerts/{id}/acknowledge` | `vehicles.manage` | Acknowledge telematics alert |
| M20 | `POST` | `/api/v1/telematics/alerts/{id}/create-incident` | `vehicles.manage` / `work_orders.change` | Promote telematics/ECU alert to CMMS `VehicleIncident` |
| M20 | `GET` | `/api/v1/scan/resolve` | Authenticated (`company_id` scoped) | Resolve `DC-AST-*`, `DC-PRT-*`, vehicle registration, or OEM part SKU |

---

## 2. Milestone 17 — Governance, Approvals, KYC, Readiness & Compliance

### 2.1 Expand `RoleCatalog` & `RolePermissionSeeder` to All 20 Active SOP Roles
Add the 9 missing SOP roles to `RoleCatalog::SRS` (total **20 active assignable roles**, excluding legacy `company-admin`, `operations`, `finance`, `viewer` from UI assignment):

| Role Slug | Label | Privileged (MFA)? | Key Permissions |
| :--- | :--- | :---: | :--- |
| `board-member` | Board of Directors | **Yes** | `companies.view`, `branches.view`, `vehicles.view`, `reports.view`, `statements.view`, `assets.view`, `audit.view`, `approvals.view`, `approvals.decide`, `messages.view`, `messages.send` |
| `coo` | Chief Operating Officer | **Yes** | `companies.view`, `branches.view`, `vehicles.view`, `reservations.view`, `rentals.view`, `work_orders.access`, `parts.view`, `purchase_orders.view`, `reports.view`, `statements.view`, `assets.view`, `audit.view`, `approvals.view`, `approvals.decide`, `messages.view`, `messages.send` |
| `legal-compliance` | Legal & Compliance | **Yes** | `companies.view`, `branches.view`, `customers.view`, `vehicles.view`, `quotations.view`, `reservations.view`, `rentals.view`, `documents.view`, `documents.manage`, `credit.view`, `audit.view`, `approvals.view`, `approvals.decide`, `messages.view`, `messages.send` |
| `internal-auditor` | Internal Auditor | **Yes** | Read-only across all modules (zero write/manage permissions) |
| `commercial-manager` | Commercial Manager | No | CRM, quotations, `quotations.approve_discount`, reservations, customers, `approvals.decide` |
| `maintenance-planner` | Maintenance Planner | No | `work_orders.access`, `work_orders.change`, `parts.view`, `fuel.view`, `approvals.request` (cannot approve own WOs) |
| `hse-officer` | HSE Officer | No | `vehicles.view`, `rentals.view`, `work_orders.access`, `documents.view`, `documents.manage`, `users.view`, `reports.view` |
| `storekeeper` | Storekeeper | No | `parts.view`, `parts.manage`, `suppliers.view`, `purchase_orders.view`, `purchase_orders.manage`, `approvals.request` |
| `external-dealer-engineer` | External Dealer Engineer | No | `vehicles.view`, `work_orders.access`, `work_orders.change`, `documents.view`, `messages.view`, `messages.send` |

- **Mandatory MFA Default**: Set `companies.require_2fa_for_privileged = true` by default. `RoleCatalog::PRIVILEGED` includes: `['system-administrator', 'board-member', 'ceo', 'coo', 'general-manager', 'finance-manager', 'credit-control-manager', 'legal-compliance', 'internal-auditor', 'company-admin', 'finance']`.
- `EnsureTwoFactorEnrolled` must allow `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`, and `POST /api/v1/auth/two-factor/*` so unenrolled privileged users can enroll TOTP cleanly.

### 2.2 Ordered Multi-Stage Enterprise Approval Engine (SOP §5)
- **`approval_thresholds` expansion**: Drop unique `(company_id, type)`; index `(company_id, type, tier_order)`. Add `tier_order`, `label`, `min_minor`, `max_minor`, `min_pct`, `max_pct`, `requires_custom_terms`, `is_international`, `approver_chain` (JSON ordered array of role slugs).
- **`approval_requests` + `approval_request_steps`**: Add `current_step_order`, `required_role` to `approval_requests`. Create `approval_request_steps` (`id`, `approval_request_id`, `step_order`, `role`, `status` [`pending|approved|rejected|skipped`], `approver_id`, `decided_at`, `notes`).
- **`approval_requests.type` enum**: `discount | credit_limit | vehicle_repair | purchase | refund_writeoff | contract_amendment | vehicle_disposal | commission_payout`.
- **`quotations`**: Add `has_custom_terms` (`boolean`, default `false`) and `custom_terms_notes` (`text`, nullable).

#### Default Seeded SOP §5 Approval Matrix
| `type` | Tier Label | Trigger Condition | Sequential `approver_chain` |
| :--- | :--- | :--- | :--- |
| `discount` | Standard (≤5%) | `0 < discount_pct <= 5` & `!has_custom_terms` | `["commercial-manager"]` |
| `discount` | Executive (>5%–15%) | `5 < discount_pct <= 15` & `!has_custom_terms` | `["general-manager"]` |
| `discount` | High (>15%) / Custom Terms | `discount_pct > 15` OR `has_custom_terms` | `["legal-compliance", "general-manager"]` |
| `credit_limit` | Corporate (≤GHS 100k) | `0 < limit_minor <= 10000000` | `["credit-control-manager", "general-manager"]` |
| `credit_limit` | High Exposure (>GHS 100k) | `limit_minor > 10000000` | `["credit-control-manager", "general-manager", "ceo"]` |
| `vehicle_repair` | Standard (≤GHS 10k) | `amount_minor <= 1000000` (in-budget) | `["maintenance-manager"]` |
| `vehicle_repair` | Major (>GHS 10k / overhaul) | `amount_minor > 1000000` or out-of-budget | `["maintenance-manager", "general-manager", "coo"]` |
| `purchase` | Standard (≤GHS 5k) | `amount_minor <= 500000` & `!is_international` | `["maintenance-manager", "finance-manager"]` |
| `purchase` | High Value (>GHS 5k) | `amount_minor > 500000` & `!is_international` | `["finance-manager", "general-manager"]` |
| `purchase` | International OEM | `is_international == true` | `["general-manager", "ceo", "board-member"]` |
| `refund_writeoff` | Deposit Settlement | Any deposit refund/deduction | `["operations-manager", "maintenance-manager", "credit-control-manager", "general-manager"]` |
| `vehicle_disposal` | Asset Disposal | Any CapEx/end-of-life disposal | `["general-manager", "coo", "ceo", "board-member"]` |
| `commission_payout` | Sales Commission Run | Any commission schedule | `["general-manager"]` |

- **Segregation of Duties (`ApprovalController::decide`)**:
  1. `requester_id !== $user->id` (`403` on self-approval).
  2. Actor must hold active step's `role` (or `is_platform_admin` break-glass with audit flag).
  3. A user who approved an earlier step cannot approve a later step on the same request (`403`).
  4. On final approval, apply target entity side-effect and write `AuditEvent`. On rejection, mark remaining pending steps `skipped` and reject parent & target entity.

### 2.3 Phase 3 Customer KYC Clearance & Phase 4 Payment / Credit Booking Gate
- **`customers` additions**: `kyc_status` (`pending_kyc | under_review | cleared | rejected`), `kyc_checklist` (JSON: `national_id_verified`, `driver_licence_verified`, `incorporation_cert_verified`, `tin_verified`, `bank_reference_verified`, `credit_registry_checked`, `guarantor_executed`), `guarantor_name`, `guarantor_phone`, `guarantor_id_number`, `kyc_cleared_by`, `kyc_cleared_at`, `kyc_notes`.
- `POST /api/v1/customers/{id}/kyc-clearance`: Transition to `cleared` requires all mandatory booleans for customer `type` + `guarantor_name` + `guarantor_executed === true` (`422` otherwise).
- Quotations are allowed before KYC clearance; `POST /api/v1/quotations/{id}/accept` notifies `credit-control-manager` if customer is not yet `cleared`.
- **Hard Booking & Handover Gates (`409`)**:
  - Block if `kyc_status !== 'cleared'` or `is_on_credit_hold === true`.
  - **Retail (`payment_terms_days === 0`)**: Reservation starts as `pending_payment`; moves to `confirmed` only via `POST /api/v1/reservations/{id}/confirm-payment` once upfront invoice balance is `0` and required deposit is `held`.
  - **Corporate (`payment_terms_days > 0`)**: Enforce `outstanding_ar + reservation_value <= credit_limit_minor`.

### 2.4 5-Bucket Fleet Readiness, Compliance Blocks & 30/15/7-Day Cadence
- Block allocation/conversion/handover with `409` if vehicle has expired `insurance_expires_at`, `roadworthy_expires_at`, or `licence_expires_at`, or non-`available` physical status. Overlap checks include both `confirmed` and `pending_payment` reservations.
- **`InsightController::dashboard` `fleet` object** (5 mutually-exclusive buckets summing to `fleet.total`): `on_rental`, `maintenance`, `expired_compliance`, `reserved` (next 24h), `available`, plus `physical_availability_pct` (target `>= 85%`).
- **`Vehicle` resource**: expose `operational_readiness`, `has_expired_compliance`, `next_reservation_starts_at`.
- **`ComplianceController::index`**: Replace `d14` with `d15` (`expired`, `d7` [0–7d], `d15` [8–15d], `d30` [16–30d], `valid` [>30d]; accept `d14` as deprecated alias). Require explicit `category` on `POST /api/v1/documents` when `expires_at` is set.

---

## 3. Milestone 18 — Heavy Equipment, Compliance Fixes & 4-Tier Enterprise CMMS

### 3.1 Non-Destructive Compliance Renewal & Document Categories
- **`PATCH /api/v1/vehicles/{id}/compliance`** (`vehicles.manage` or `documents.manage`; does **not** require `invoices.manage`):
  - Updates `insurance_policy_number`, `insurance_provider`, `insurance_expires_at`, `roadworthy_expires_at`, `licence_expires_at` (accepts `null` to clear).
  - Permitted even while vehicle is `rented` or `reserved` (blocked only for `sold`/`decommissioned`).
  - Recomputes `has_expired_compliance` and `operational_readiness`; writes `AuditEvent` (`vehicle.compliance_updated`).
- **`POST /api/v1/documents`**: Validate optional `category` (`in:insurance,roadworthy,vehicle_licence,driver_licence,contract,kyc,other`, default `'other'`) and expose `category` in `DocumentResource` and `VehicleHistoryController`.

### 3.2 Heavy Equipment Digital Asset File (`vehicles` Expansion)
- Add columns: `asset_class` (`vehicle | heavy_equipment`, default `'vehicle'`), `primary_meter` (`km | hours | both`, default `'km'`), `engine_hours` (`decimal(10,1)`, default `0`), `motor_serial_number`, `hydraulic_system_spec`, `electrical_system_voltage`, `maintenance_responsibility` (`internal_workshop | external_dealer`, default `'internal_workshop'`), `dealer_name`, `dealer_contact`, `warranty_starts_at`, `warranty_ends_at`.
- Expand `category` validation to all 16 categories: 8 road (`sedan`, `suv`, `pickup_4x4`, `van_minibus`, `hatchback`, `luxury`, `commercial`, `other`) + 8 heavy equipment (`excavator`, `bulldozer`, `wheel_loader`, `grader`, `compactor`, `tipper`, `forklift`, `generator`).
- Support `asset_class` and `maintenance_responsibility` filters on `GET /api/v1/vehicles`.

### 3.3 Hard Warranty Lock & Yard Preservation
- **Warranty Lock (`WorkOrderController::store` & `start`)**: On `external_dealer` assets with `warranty_ends_at >= today()`, routing to `internal_workshop` returns `422` unless actor holds `maintenance-manager` / `system-administrator` / `is_platform_admin` AND supplies `warranty_override_reason` (≥10 chars). Sets `warranty_override_by`, `requires_ratification = true`, writes `AuditEvent`, and notifies `general-manager` + `coo`.
- **`yard_preservations` (`GET/POST /api/v1/yard-preservations`)**: `rust_proofing_ok`, `shelter_storage_ok`, `engine_turn_ok`, `fluid_sampling_ok`, `engine_hours`, `notes`; updates `vehicles.engine_hours` if higher.

### 3.4 Multi-Meter PM, Daily Checks, OEM Parts, LOTO, RTS & 4-Tier SLA / 5-Why RCA
- **`maintenance_schedules` expansion**: `pm_tier` (`daily | weekly_50h | monthly_250h | quarterly_1000h`), `interval_hours`, `last_service_hours`, `next_due_hours`, `checklist_notes`. Add `POST /api/v1/maintenance-schedules/{id}/generate-work-order`.
- **`daily_inspections` (`GET/POST /api/v1/daily-inspections`)**: `shift_type` (`pre_start | post_shift`), 9 check booleans, `supervisor_signed_by`, `auto_incident_id`. If any critical item (`brakes_ok`, `hose_leaks_none`, `battery_24v_ok`, `tyres_tracks_ok`, `safety_gear_ok`) is `false`: auto-create `tier_2_major` breakdown incident (`loto_required = true`), set vehicle to `awaiting_inspection`, and notify Maintenance + HSE.
- **`parts` expansion**: `oem_part_number`, `part_condition` (`brand_new_oem | approved_equivalent | used | refurbished`). Hard-reject `used`/`refurbished` with `422` on store/update and work-order consumption.
- **`work_orders` expansion**: `maintenance_route`, `dealer_name`, `warranty_override_reason`, `warranty_override_by`, `requires_ratification`, `sla_tier`, `loto_verified`, `loto_tag_number`, `loto_verified_by`, `loto_verified_at`, `rts_certificate` (JSON), `schedule_id`, `incident_id`.
  - `POST /work-orders/{id}/start`: Requires `loto_verified === true` and non-empty `loto_tag_number` (`422` otherwise).
  - `POST /work-orders/{id}/complete`: Requires `rts_certificate` with all 3 tests passed (`hydraulic_pressure_test_passed`, `electrical_load_test_passed`, `safety_validation_passed`) + `planner_signed_by` + `manager_signed_by` (`422` otherwise). Releases asset to `available`.
- **`vehicle_incidents` expansion**: `sla_tier` (`tier_1_critical | tier_2_major | tier_3_moderate | tier_4_minor`), `loto_required`, `triaged_at`, `diagnosed_at`, `parts_issued_at`, `repaired_at`, `gm_escalated_at`, `rca_due_at` (`occurred_at + 48h` for Tier 1), `rca` (JSON: `why_1..why_5`, `root_cause_summary`, `corrective_action`, `preventive_action`, `completed_by`, `completed_at`).
  - `POST /api/v1/incidents/{id}/rca` saves 5-Why RCA.
  - `PATCH /api/v1/incidents/{id}` blocks closing (`status = 'closed'`) a `tier_1_critical` incident without completed `rca` (`422`).

---

## 4. Milestone 19 & 20B — Dual-Path Lease Execution, HSE Gate, Inspections & Phase 7 Settlement

### 4.1 Dual-Path Lease Execution (`rentals` — Optional Digital E-Signatures OR Uploaded Signed Contract)
- **`rentals` additions**: `contract_signatures` (nullable JSON: `customer_name`, `customer_signature_data_url`, `customer_signed_at`, `guarantor_name`, `guarantor_signature_data_url`, `guarantor_signed_at`, `terms_version`), `handover_engine_hours`, `return_engine_hours`.
- **`POST /api/v1/rentals/{id}/sign-contract`** (`rentals.manage` or `quotations.manage`): Saves Customer + Guarantor digital PNG e-signatures (`^data:image\/png;base64,`) and writes `AuditEvent` (`rental.contract_signed`).
- **Dual-Path Lease Execution Gate on `POST /api/v1/rentals/{id}/handover`** *(Updated in M20B)*:
  - Satisfied if **EITHER**:
    1. **Digital Path**: `$rental->contract_signatures` has both `customer_signature_data_url` and `guarantor_signature_data_url`, **OR**
    2. **Uploaded Signed Contract Path**: At least one `Document` exists with `entity_type = 'rental'`, `entity_id = $rental->id`, and `category = 'contract'`.
  - Returns `422` (`errors.contract_signatures`) **only** when neither path is satisfied.
  - Handover audit event records `execution_method: "digital_esignature" | "uploaded_contract"`.

### 4.2 Driver HR, Annual Medical & HSE Clearance (`users`)
- Add to `users`: `driver_licence_class`, `driver_licence_expires_at`, `medical_clearance_expires_at`, `hse_certification_expires_at`.
- Editable via `PATCH /api/v1/users/{id}` by `users.manage`, `hr-admin-manager`, `hse-officer`, or `system-administrator`.
- `POST /api/v1/rentals/{id}/handover`: When `driver_user_id` is assigned, all 3 expiry dates must be present and `>= today()` (`422`, `errors.driver_compliance`).

### 4.3 11-Point Technical Inspections & 6-Slot Geotagged Photos (`vehicle_inspections`)
- Add columns: `engine_hours`, 6 critical safety booleans (`engine_oil_coolant_ok`, `hydraulics_hoses_ok`, `electrical_24v_ok`, `brakes_ok`, `tyres_tracks_ok`, `safety_gear_ok`), `gps_telemetry_ok`, `tools_spare_ok`, `signature_data_url` (`longText`, **nullable / optional**), `photos` (JSON array for 6 slots: `front`, `rear`, `left_side`, `right_side`, `interior_cab`, `engine_bay` with `captured_at`, `latitude`, `longitude`).
- **Hard Gates on `POST /api/v1/rentals/{id}/handover`**:
  1. Dual-Path Lease Execution (digital e-sign OR uploaded `contract` doc) (`422`).
  2. Driver HR/Medical/HSE clearance (`422`).
  3. All 6 critical safety booleans `=== true` (`422`).
  4. All 6 photo slots when `company_settings.require_inspection_photos === true` (`422`).
  5. **Customer acknowledgement digital signature (`customer_acknowledged_by` + `signature_data_url`) is OPTIONAL** on both Handover and Return *(Updated in M20B)* — operators may sign digitally or retain a wet-ink signed sheet.

### 4.4 Phase 7 Automated Return Variance & 4-Stage Deposit Settlement (`rental_settlements`)
- Table `rental_settlements`: `company_id`, `branch_id`, `rental_id` (unique), `status` (`draft | pending_approval | approved | rejected | finalized`), odometer/engine-hour/fuel/late-return variance fields, `damage_repair_estimate_minor`, `damage_notes`, `work_order_id`, `total_deductions_minor`, `security_deposit_minor`, `net_refund_minor`, `balance_due_minor`, `approval_request_id`, `gl_journal_entry_id`, `final_invoice_id`, `finalized_by`, `finalized_at`.
- Auto-created as `draft` on `POST /api/v1/rentals/{id}/return`.
- `GET/PATCH /api/v1/rentals/{id}/settlement`: Maintenance/Operations updates damage repair estimate and recomputes totals.
- `POST /api/v1/rentals/{id}/settlement/submit-approval`: Creates 4-stage sequential `refund_writeoff` approval (`operations-manager → maintenance-manager → credit-control-manager → general-manager`).
- `POST /api/v1/rentals/{id}/settlement/finalize` (`invoices.manage`): Hard-blocks with `422` unless `status === 'approved'`. Posts balanced GL (`Dr 2200` deposit, `Dr 1100` balance due if `>0`, `Cr 4000` deductions if `>0`, `Cr 1000` net refund if `>0`), updates `rental.deposit_status`, issues Final Settlement Invoice if `balance_due_minor > 0`, and writes `AuditEvent` (`settlement.finalized`).

---

## 5. Milestone 20 — Sales Commissions, Executive KPIs, Disposal, Telematics & QR Tagging

### 5.1 Vehicle / Asset Extensions (`vehicles`)
- `ownership_type`: `enum('company_owned', 'third_party')` default `'company_owned'`
- `owner_partner_name`: `string(160)` nullable
- `replacement_value_minor`: `unsignedBigInteger` nullable (defaults to `acquisition_cost_minor` for RAV KPIs)
- Computed `VehicleResource` field: `asset_tag_code` (`"DC-AST-{company_id}-{id}-{registration}"`)

### 5.2 Sales Commissions & Quarterly Performance Bonus Engine
- Tables: `sales_targets`, `commission_runs`, `commission_lines`.
- **SOP Rules**:
  - **Cash-Basis Accrual**: Only PAID rental principal (excluding VAT & deposits, net of voided invoices & posted credit notes).
  - **Ownership Split**: `third_party` = `10%` Finder + `10%` Mgmt (`80%` company/partner); `company_owned` = `3%` Finder + `3%` Mgmt.
  - **Per-Deal Caps**: `vehicle` capped at **GHS 50,000** (`5,000,000` pesewas); `heavy_equipment` capped at **GHS 100,000** (`10,000,000` pesewas); scale finder/manager proportionally when capped.
  - **Quarterly Bonus**: `+5%` on eligible quarterly commission when rep's collected revenue `>= 120%` of `sales_targets.target_revenue_minor`.
  - **Approval & GL**: `submit-approval` creates `commission_payout` approval for `["general-manager"]`; `finalize` hard-blocks (`422`) until GM approves, then posts balanced GL (`Dr 5000 Fleet & Operating Expenses / Cr 2000 Supplier & Commission Payables`).

### 5.3 Executive Maintenance KPI Scorecard & 6 Scheduled SOP Reports
- **`GET /api/v1/reports/maintenance-kpis`**: Computes all 6 SOP targets (`availability_pct >= 85%`, `pmc_pct >= 95%`, `mtbf_hours >= 150`, `mttr_hours <= 4`, `first_pick_spares_pct >= 95%`, `downtime_reduction_pct >= 40%`), `scheduled_pct / unscheduled_pct` (`80/20`), `category_availability[]`, `asset_economics[]` (RAV %, cost/km, cost/hr, `recommend_replacement` when `>= 50%` RAV), `hydraulic_electrical_watchlist[]`, and `dealer_scorecards[]`.
- **Scheduled Reports (`GET/PATCH /api/v1/reports/schedules`, `POST /{id}/run`)**: Pre-seed all 6 SOP reports (`daily_handover` 4:30 PM daily, `daily_maintenance` daily, `weekly_exec_maintenance` Tue 9:00 AM, `monthly_exec_kpi_pack` 7th business day, `monthly_bank_reconciliation` 10th of month, `quarterly_dealer_strategic` within 15 days of quarter-end). Dispatch via Company SMTP Mail Settings & audit.

### 5.4 4-Stage Asset Disposal Governance (`fixed_assets`)
- Add columns: `disposal_method` (`auction | private_sale | trade_in | scrap_decommission`), `reserve_price_minor`, `buyer_or_auction_house`, `disposal_reason`, `disposal_gl_journal_entry_id`.
- `POST /api/v1/fixed-assets/{id}/request-disposal`: Creates 4-stage `vehicle_disposal` approval (`general-manager → coo → ceo → board-member`); exposes `disposal_approval_steps` on `FixedAssetResource`.
- `POST /api/v1/fixed-assets/{id}/dispose`: Hard-blocks with `422` until Stage 4 (`board-member`) approves; posts balanced Gain/Loss GL (`Dr 1000` proceeds, `Dr 1590` accum. depr., `Dr 5900` loss or `Cr 4900` gain, `Cr 1500` asset cost) and retires linked vehicle.

### 5.5 Provider-Agnostic Live GPS & Telematics Engine
- **GPS Tracker Device Binding (`vehicles` additions)**:
  - `gps_device_id`: `string(100)` nullable (unique per `company_id` — IMEI / Teltonika ID / CAT VisionLink serial)
  - `gps_provider`: `enum('none', 'teltonika', 'traccar', 'cat_visionlink', 'komatsu_komtrax', 'generic_webhook')` default `'none'`
  - `auto_sync_meters`: `boolean` default `true`
  - `last_telemetry_sync_at`: `timestamp` nullable
- `GET /api/v1/telematics/overview`, `POST/PATCH /api/v1/telematics/geofences`, `POST /api/v1/telematics/ingest`, `POST /api/v1/telematics/alerts/{id}/acknowledge`, `POST /api/v1/telematics/alerts/{id}/create-incident`.
- Webhook ingestion (`POST /api/v1/telematics/ingest`) resolves the target asset by `vehicle_id` **or** `gps_device_id` (company-scoped), monotonically syncs `vehicles.odometer` (km) & `vehicles.engine_hours` (work hours) when `auto_sync_meters === true`, updates `last_telemetry_sync_at`, recalculates `maintenance_schedules` due states, evaluates Haversine geofence breaches, fuel loss (`>= 12%` drop), overspeed (`> 100 km/h`), and `ecu_fault_codes`, and allows 1-click alert promotion to CMMS `VehicleIncident`.

### 5.6 QR & Code-128 Barcode Tag Resolution
- `GET /api/v1/scan/resolve?company_id={id}&code={string}`: Strictly company-scoped lookup resolving `DC-AST-{companyId}-{vehicleId}-{reg}`, `DC-PRT-{companyId}-{partId}-{sku}`, exact vehicle registration, or exact OEM part SKU. Returns `{ data: { entity_type, entity_id, tag_code, title, subtitle, status, href, meta } }` or `404`.

---

## 6. Cross-Cutting Fixes & Contract Notes

### 6.1 Tyres & Batteries (`vehicle_components`) Contract Alignment
- Ensure `vehicle_components.position` always uses canonical values (`FL`, `FR`, `RL`, `RR`, `SPARE`, `BATTERY`) — specifically `BATTERY` (not `"Main"`) for `component_type = 'battery'`, matching `FleetControlController` validation.
- Ensure `vehicle_components` responses always include `vehicle_registration` (nullable string), `installed_odometer` (non-negative integer), `serial_number` (string), `brand_model` (string), and `installed_at` (ISO date/datetime string).

### 6.2 Media JSON Payload Cap (Handover, Return, Sign-Contract, Work-Order Completion)
- Endpoints accepting base64 inspection photos and/or PNG e-signatures (`POST /api/v1/rentals/{id}/handover`, `POST /api/v1/rentals/{id}/return`, `POST /api/v1/rentals/{id}/sign-contract`, `POST /api/v1/work-orders/{id}/complete`) must accept JSON bodies up to **4 MB** (`4 * 1024 * 1024` bytes) and return a clean `413 Payload Too Large` JSON response when exceeded (never dropping the socket).

---

## 7. Frontend-Only UX & Navigation Enhancements (M20D, M20E & M21–M21C)
*(No additional backend endpoints required beyond Section 5.5 above.)*

1. **Greater Accra GPS Map & Isolated Vehicle Tracking (M20D / M20E)**:
   - Shared Greater Accra geospatial map (`public/images/accra-gps-map.jpg` via `AccraGpsMap`) rendered across the **Main Dashboard GPS Card**, **Live GPS & Telematics Command Center**, and the **Isolated Vehicle Information GPS Card** (`VehicleGpsCard`).
   - Vehicle Information screen displays only that vehicle's live pin + assigned geofences + GPS tracker code/meters, or a clean empty state linking to edit the vehicle when no tracker is bound.
   - Live GPS Telemetry Simulator (`Send Telemetry Ping`, `Ping Now`, and `Auto-Tick (4s)`) is strictly gated to System Administrators (`system-administrator` / `is_platform_admin`).
2. **Apple-Style Collapsible Left Sidebar & Slim 52px Top Utility Bar (M21 / M21B / M21C)**:
   - Collapsible full-height left sidebar (`256px` expanded ↔ `68px` icon rail, `localStorage` persisted, `⌘B` / `Ctrl+B` shortcut) with all 11 permission-gated modules grouped into 4 sentence-case sections (`Overview`, `Fleet & commercial`, `Maintenance & supply`, `Finance & admin`) and inline spring accordions matching each screen's exact `?tab=` options.
   - Top DriveCore brand button collapses/expands the sidebar with a portaled solid `bg-popover` `"Expand sidebar"` / `"Collapse sidebar"` tooltip; collapsed 68px icons open portaled solid `bg-popover` spring popovers listing module & clickable screen tabs.
   - Bottom expanded footer displays the current company name as a clickable button opening a custom-styled workspace switcher popover (`All workspaces` + accessible companies); topbar Company & Branch selectors size cleanly to text with ellipsis truncation.
   - Instant route-switching loading feedback: `2.5px` animated top progress bar, inline `Loader2` spinner on the clicked sidebar link/tab, and subtle main-content dimming (`aria-busy`) until the new route renders.
