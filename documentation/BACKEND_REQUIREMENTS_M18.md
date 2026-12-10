# Backend Requirements — Milestone 18 (Heavy Equipment Digital Asset File, Roadworthy/Licence Compliance Fixes & 4-Tier Enterprise CMMS)

**Reference Documents:**
- `Drivecore Solutions 360 Enterprise Lease Operations SOP (2).docx` (Section 1.4 Segregation of Duties, Phase 1 Fleet Acquisition & Hybrid Maintenance Register, Phase 6 Active Fleet Maintenance, Section 4 Parts A & B Preventive/Corrective CMMS & 4-Tier SLA, Section 5 Approval Matrix)
- `DriveCore ERP/CMMS – System Specification and Gap Analysis` (7 December 2026)

> **Frontend Backward-Compatibility Note:** `drivecore-frontend` Milestone 18 adds optional/defaulted fields to Zod contracts in `apps/web/src/lib/api/contracts.ts` so the frontend continues operating cleanly against current `drivecore-backend` `main` (`f02f39c`) while unlocking full Heavy Equipment onboarding, compliance editing, Warranty Lock, Yard Preservation, Multi-Meter PM, Daily Operator Checks, LOTO, Brand-New OEM Parts, Return-to-Service Certificates, and 4-Tier SLA / 5-Why RCA once the Laravel changes below are deployed.

---

## 1. Roadworthy, Licence & Insurance Compliance Fixes

### 1.1 Dedicated Non-Destructive Compliance Endpoint (`PATCH /api/v1/vehicles/{id}/compliance`)
- **Problem:** Currently `VehicleController::update` blocks edits on `rented` vehicles (`422`) and `SaveVehicleRequest` rejects non-finance managers (`403`) if financial keys are present. Fleet/Operations/HSE staff must be able to renew **Insurance**, **Roadworthy**, and **Vehicle Licence** expiry dates at any time (even while an asset is on active lease or reserved).
- **Endpoint:** `PATCH /api/v1/vehicles/{id}/compliance`
- **Authorization:** `vehicles.manage` or `documents.manage` (does **not** require `invoices.manage`).
- **Payload:**
  ```json
  {
    "insurance_policy_number": "POL-2026-0091",
    "insurance_provider": "Enterprise Insurance Ghana",
    "insurance_expires_at": "2027-06-30",
    "roadworthy_expires_at": "2027-03-15",
    "licence_expires_at": "2027-03-15"
  }
  ```
- **Rules:**
  - Accepts `null` to clear a date.
  - Allowed regardless of vehicle status (`available`, `reserved`, `rented`, `maintenance`, etc., except `sold`/`decommissioned`).
  - Recomputes `has_expired_compliance` and `operational_readiness` immediately.
  - Writes `AuditEvent` (`action = "vehicle.compliance_updated"`).

### 1.2 Document Category Support (`POST /api/v1/documents`)
- `Document::$fillable` already includes `category`.
- Update `DocumentController::store` validation to accept optional `category` (`in:insurance,roadworthy,vehicle_licence,driver_licence,contract,kyc,other`, default `'other'`) and return `category` in `DocumentResource` / `VehicleHistoryController`.

---

## 2. Unified Heavy Equipment Digital Asset File (`vehicles` Table Expansion)

### 2.1 New Columns on `vehicles`
| Column | Type | Default / Rules |
| :--- | :--- | :--- |
| `asset_class` | `string(32)` | `'vehicle'` (`in:vehicle,heavy_equipment`) |
| `primary_meter` | `string(16)` | `'km'` (`in:km,hours,both`) |
| `engine_hours` | `decimal(10,1)` | `0` (non-negative operating hours) |
| `motor_serial_number` | `string(100)` | nullable |
| `hydraulic_system_spec` | `string(140)` | nullable |
| `electrical_system_voltage` | `string(24)` | nullable (e.g. `'12V'`, `'24V'`) |
| `maintenance_responsibility` | `string(32)` | `'internal_workshop'` (`in:internal_workshop,external_dealer`) |
| `dealer_name` | `string(140)` | nullable (required when `external_dealer`, e.g. *Zonda Triton Motors*, *SCMG*) |
| `dealer_contact` | `string(120)` | nullable |
| `warranty_starts_at` | `date` | nullable |
| `warranty_ends_at` | `date` | nullable (`>= warranty_starts_at`) |

### 2.2 Expanded Asset Categories (`SaveVehicleRequest`)
Accept all 16 categories:
- **Road vehicles:** `sedan`, `suv`, `pickup_4x4`, `van_minibus`, `hatchback`, `luxury`, `commercial`, `other`
- **Heavy equipment (SOP Phase 1):** `excavator`, `bulldozer`, `wheel_loader`, `grader`, `compactor`, `tipper`, `forklift`, `generator`

### 2.3 Query Filters on `GET /api/v1/vehicles`
- Optional `asset_class` (`vehicle | heavy_equipment`)
- Optional `maintenance_responsibility` (`internal_workshop | external_dealer`)

---

## 3. Hybrid Maintenance Responsibility Register (Warranty Lock) & Yard Preservation

### 3.1 Hard Warranty Lock on Work Orders (`WorkOrderController::store` & `start`)
- If `$vehicle->maintenance_responsibility === 'external_dealer'` and `$vehicle->warranty_ends_at >= today()`:
  - Creating or starting a Work Order with `maintenance_route === 'internal_workshop'` MUST return `422` (`errors.maintenance_route`) unless:
    1. Actor holds `maintenance-manager`, `system-administrator`, or `is_platform_admin`, **AND**
    2. `warranty_override_reason` (min 10 chars) is provided.
  - When an override is invoked: set `warranty_override_by = $user->id`, `requires_ratification = true`, write `AuditEvent` (`work_order.warranty_override`), and send a high-priority notification to `general-manager` and `coo` for next-day ratification.
- If `warranty_ends_at < today()` on an `external_dealer` asset: do **not** silently mutate `maintenance_responsibility`; let Maintenance Manager explicitly transition it to `internal_workshop`.

### 3.2 Yard Preservation Logs (`GET/POST /api/v1/yard-preservations`)
- Table `yard_preservations`: `id`, `company_id`, `branch_id`, `vehicle_id`, `inspector_user_id`, `checked_at`, `rust_proofing_ok` (`bool`), `shelter_storage_ok` (`bool`), `engine_turn_ok` (`bool`), `fluid_sampling_ok` (`bool`), `engine_hours` (`decimal(10,1)` nullable), `notes` (`text` nullable), timestamps.
- `GET /api/v1/yard-preservations?company_id={id}&vehicle_id={vid}&page={p}`
- `POST /api/v1/yard-preservations`: updates asset `engine_hours` if higher and writes `AuditEvent` (`yard_preservation.logged`).

---

## 4. Multi-Meter Preventive Maintenance & Daily Operator Checks

### 4.1 Multi-Meter PM Schedules (`maintenance_schedules` Expansion)
- New columns:
  - `pm_tier` (`string(32)`, nullable — `daily | weekly_50h | monthly_250h | quarterly_1000h`)
  - `interval_hours` (`unsignedInteger`, nullable)
  - `last_service_hours` (`decimal(10,1)`, default `0`)
  - `next_due_hours` (`decimal(10,1)`, nullable)
  - `checklist_notes` (`text`, nullable)
- Due status evaluation checks all active meters: `odometer >= next_due_odometer` OR `engine_hours >= next_due_hours` OR `today >= next_due_at` (`due_soon` within 10% of interval or 7 days).
- **New Endpoint:** `POST /api/v1/maintenance-schedules/{id}/generate-work-order`
  - Creates a pre-filled `WorkOrder` routed automatically to `$vehicle->maintenance_responsibility` (using `$vehicle->dealer_name` if external), sets `schedule_id`, and returns the created `WorkOrder`.

### 4.2 Daily Operator Pre-Start & Post-Shift Inspections (`GET/POST /api/v1/daily-inspections`)
- Table `daily_inspections`: `id`, `company_id`, `branch_id`, `vehicle_id`, `recorded_by_user_id`, `shift_type` (`pre_start | post_shift`), `inspected_at`, `odometer` (`unsignedInteger`), `engine_hours` (`decimal(10,1)` nullable), 9 boolean checks (`engine_oil_ok`, `coolant_ok`, `hydraulic_sight_glass_ok`, `hose_leaks_none`, `battery_24v_ok`, `lights_warnings_ok`, `brakes_ok`, `tyres_tracks_ok`, `safety_gear_ok`), `overall_passed` (`bool`), `supervisor_signed_by` (`string(140)`), `supervisor_signed_at` (`timestamp`), `auto_incident_id` (`foreignId` nullable), `notes` (`text` nullable).
- **Automatic Safety Escalation (SOP §4A):**
  - Critical safety items: `brakes_ok`, `hose_leaks_none`, `battery_24v_ok`, `tyres_tracks_ok`, `safety_gear_ok`.
  - If any critical item is `false`:
    1. Automatically create a `VehicleIncident` (`incident_type = 'breakdown'`, `severity = 'major'`, `sla_tier = 'tier_2_major'`, `loto_required = true`).
    2. Set `$vehicle->status = 'awaiting_inspection'` (safety hold blocking new allocations).
    3. Link `auto_incident_id`, write `AuditEvent` (`daily_inspection.safety_hold_triggered`), and notify `maintenance-manager`, `maintenance-planner`, and `hse-officer`.

---

## 5. 8-Step Corrective Maintenance, 4-Tier SLA Engine, LOTO, Brand-New OEM Parts, RTS Certificate & 5-Why RCA

### 5.1 Brand-New OEM Parts Policy (`parts` Expansion)
- New columns on `parts`:
  - `oem_part_number` (`string(100)`, nullable)
  - `part_condition` (`string(32)`, default `'brand_new_oem'` — `brand_new_oem | approved_equivalent | used | refurbished`)
- **Hard Gate (`422`):** `PartController::store/update` and `WorkOrderController::consumeParts` MUST reject `used` or `refurbished` parts (`"SOP §4B prohibits used or refurbished spare parts. Only Brand-New OEM or Approved Equivalent parts are permitted."`).

### 5.2 Work Order LOTO Gate & Return-to-Service Certificate (`work_orders` Expansion)
- New columns on `work_orders`:
  - `maintenance_route` (`string(32)`, default `'internal_workshop'` — `internal_workshop | external_dealer`)
  - `dealer_name` (`string(140)`, nullable)
  - `warranty_override_reason` (`text`, nullable)
  - `warranty_override_by` (`string(140)`, nullable)
  - `requires_ratification` (`boolean`, default `false`)
  - `sla_tier` (`string(32)`, nullable — `tier_1_critical | tier_2_major | tier_3_moderate | tier_4_minor`)
  - `loto_verified` (`boolean`, default `false`)
  - `loto_tag_number` (`string(80)`, nullable)
  - `loto_verified_by` (`string(140)`, nullable)
  - `loto_verified_at` (`timestamp`, nullable)
  - `rts_certificate` (`json`, nullable): `{ hydraulic_pressure_test_passed, electrical_load_test_passed, safety_validation_passed, planner_signed_by, manager_signed_by, signed_at, notes }`
  - `schedule_id` (`foreignId` nullable), `incident_id` (`foreignId` nullable)
- **Step 1 LOTO Gate (`POST /api/v1/work-orders/{id}/start`):** Require `loto_verified === true` and non-empty `loto_tag_number`; otherwise return `422` (`errors.loto_tag_number`). Writes `AuditEvent` (`work_order.loto_verified`).
- **Step 7 Return-to-Service Gate (`POST /api/v1/work-orders/{id}/complete`):** Require `rts_certificate` with `hydraulic_pressure_test_passed === true`, `electrical_load_test_passed === true`, `safety_validation_passed === true`, `planner_signed_by` (non-empty), and `manager_signed_by` (non-empty, distinct from planner where possible); otherwise return `422` (`errors.rts_certificate`). Immediately releases asset to `available` and writes `AuditEvent` (`work_order.rts_certified`).

### 5.3 4-Tier Breakdown SLA Engine & 48-Hour 5-Why RCA (`vehicle_incidents` Expansion)
- New columns on `vehicle_incidents`:
  - `sla_tier` (`string(32)`, default `'tier_3_moderate'` — `tier_1_critical | tier_2_major | tier_3_moderate | tier_4_minor`)
  - `loto_required` (`boolean`, default `false`)
  - `triaged_at`, `diagnosed_at`, `parts_issued_at`, `repaired_at`, `gm_escalated_at` (`timestamp` nullable)
  - `rca_due_at` (`timestamp` nullable — auto-set to `occurred_at + 48 hours` when `sla_tier === 'tier_1_critical'`)
  - `rca` (`json` nullable): `{ why_1, why_2, why_3, why_4, why_5, root_cause_summary, corrective_action, preventive_action, completed_by, completed_at }`
- **New Endpoint:** `POST /api/v1/incidents/{id}/rca`
  - Validates all 5 `why_1..why_5` strings, `corrective_action`, and `preventive_action` (all required, min 5 chars).
  - Records `completed_by` & `completed_at` and writes `AuditEvent` (`incident.rca_completed`).
- **Step 8 Closure Gate (`PATCH /api/v1/incidents/{id}`):**
  - Transitioning a `tier_1_critical` incident to `status = 'closed'` without a completed `rca` (`why_1..why_5` + `preventive_action`) MUST return `422` (`errors.rca`: `"SOP §4B requires a completed 5-Why Root Cause Analysis before closing a Tier 1 Critical incident."`).
  - Note: Asset Return-to-Service (Step 7) is NOT blocked by pending RCA — only final Incident closure is blocked.
