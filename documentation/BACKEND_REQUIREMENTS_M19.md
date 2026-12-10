# Backend Requirements — Milestone 19 (Pre-Dispatch 11-Point Technical & HSE Gate, Customer & Guarantor E-Signatures, Printable SOP Certificates & Automated Phase 7 Return Settlement)

**Reference Documents:**
- `Drivecore Solutions 360 Enterprise Lease Operations SOP (2).docx` (Phases 4, 5 & 7, Section 5 Enterprise Approval Engine)
- `DriveCore ERP/CMMS – System Specification and Gap Analysis` (7 December 2026)

> **Frontend Backward-Compatibility Note:** `drivecore-frontend` Milestone 19 adds optional/defaulted fields to Zod contracts in `apps/web/src/lib/api/contracts.ts` so the frontend continues operating cleanly against current `drivecore-backend` `main` (`f02f39c`) while unlocking full Phase 4 Customer + Guarantor e-signatures, Phase 5 Driver HR/Medical/HSE clearance, 11-point technical inspections + geotagged 4-quadrant photos, and Phase 7 Automated Return Variance & 4-Stage Deposit Reconciliation once the Laravel changes below are deployed.
>
> **Note:** QR/Barcode tagging & scanning is intentionally deferred to Milestone 20.

---

## 1. Phase 4 Verified Customer & Guarantor E-Signatures (`rentals`)

### 1.1 Schema Additions on `rentals`
- `contract_signatures` (`json`, nullable):
  ```json
  {
    "customer_name": "Daniel Obeng",
    "customer_signature_data_url": "data:image/png;base64,...",
    "customer_signed_at": "2026-12-10T09:15:00Z",
    "guarantor_name": "Kwame Mensah (Director)",
    "guarantor_signature_data_url": "data:image/png;base64,...",
    "guarantor_signed_at": "2026-12-10T09:16:00Z",
    "terms_version": "SOP-360-v2"
  }
  ```
- `handover_engine_hours` (`decimal(10,1)`, nullable)
- `return_engine_hours` (`decimal(10,1)`, nullable)

### 1.2 Endpoint: `POST /api/v1/rentals/{id}/sign-contract`
- **Authorization:** `rentals.manage` or `quotations.manage`.
- **Validation:**
  - `customer_name` (required, string, max 140)
  - `customer_signature_data_url` (required, valid PNG data URL `^data:image\/png;base64,`)
  - `guarantor_name` (required, string, max 140)
  - `guarantor_signature_data_url` (required, valid PNG data URL `^data:image\/png;base64,`)
- **Side Effects:** Saves `contract_signatures` with UTC timestamps and writes `AuditEvent` (`rental.contract_signed`).

---

## 2. Phase 5 Driver HR, Annual Medical & HSE Clearance (`users`)

### 2.1 Schema Additions on `users`
- `driver_licence_class` (`string(32)`, nullable — e.g., `Class D / Heavy Commercial`, `Heavy Machinery Cat C`)
- `driver_licence_expires_at` (`date`, nullable)
- `medical_clearance_expires_at` (`date`, nullable — annual fitness-for-duty medical exam)
- `hse_certification_expires_at` (`date`, nullable — HSE safety induction & defensive driving)

### 2.2 Authorization & Handover Gate
- Editable via `PATCH /api/v1/users/{id}` by `users.manage`, `hr-admin-manager`, `hse-officer`, or `system-administrator`.
- On `POST /api/v1/rentals/{id}/handover`:
  - If `$rental->driver_user_id` is assigned, validate that `driver_licence_expires_at`, `medical_clearance_expires_at`, and `hse_certification_expires_at` are all present and `>= today()`. Otherwise return `422` (`errors.driver_compliance`).
  - If self-drive (`driver_user_id === null`), validate Customer's `driver_licence_expires_at >= today()` when present.

---

## 3. Phase 5 & 7 11-Point Technical Inspection & 6-Slot Geotagged Photos (`vehicle_inspections`)

### 3.1 Schema Additions on `vehicle_inspections`
- `engine_hours` (`decimal(10,1)`, nullable)
- 6 Critical Safety & Mechanical booleans:
  - `engine_oil_coolant_ok`
  - `hydraulics_hoses_ok`
  - `electrical_24v_ok`
  - `brakes_ok`
  - `tyres_tracks_ok`
  - `safety_gear_ok`
- Additional operational booleans: `gps_telemetry_ok`, `tools_spare_ok` (alongside existing `exterior_ok`, `interior_ok`, `documents_ok`)
- `signature_data_url` (`longText`, nullable — validated PNG data URL)
- `photos` (`json`, default `[]`): array of `{ slot, file_name, mime_type, data_url | document_id, captured_at, latitude, longitude }` for slots `front`, `rear`, `left_side`, `right_side`, `interior_cab`, `engine_bay`.

### 3.2 Hard Dispatch Gates on `POST /api/v1/rentals/{id}/handover`
All checks return `422` with explicit field errors:
1. **Contract E-Signatures (`errors.contract_signatures`):** Require both Customer and Guarantor signatures on `$rental->contract_signatures`.
2. **Driver HR/Medical/HSE Clearance (`errors.driver_compliance`):** All 3 credentials valid and unexpired.
3. **6 Critical Safety Items (`errors.inspection`):** `engine_oil_coolant_ok`, `hydraulics_hoses_ok`, `electrical_24v_ok`, `brakes_ok`, `tyres_tracks_ok`, and `safety_gear_ok` must all be `true`.
4. **Geotagged 6-Slot Photos (`errors.photos`):** When `company_settings.require_inspection_photos === true`, all 6 photo slots (`front`, `rear`, `left_side`, `right_side`, `interior_cab`, `engine_bay`) must be supplied with timestamps (`image/jpeg`, `image/png`, `image/webp` only).
5. **Mandatory Customer Handover E-Signature (`errors.signature_data_url`):** Require non-empty `customer_acknowledged_by` and valid PNG `signature_data_url`.

---

## 4. Phase 7 Automated Return Variance Engine & 4-Stage Multi-Departmental Deposit Reconciliation

### 4.1 New Table: `rental_settlements`
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `bigIncrements` | PK |
| `company_id`, `branch_id`, `rental_id` | `foreignId` | Scoped & unique per rental |
| `status` | `string(32)` | `draft \| pending_approval \| approved \| rejected \| finalized` |
| `handover_odometer`, `return_odometer`, `actual_km`, `allowed_km`, `excess_km` | `unsignedInteger` | Auto-computed from handover vs return |
| `excess_km_rate_minor`, `excess_km_fee_minor` | `unsignedBigInteger` | From matched Rate Card or company default |
| `handover_engine_hours`, `return_engine_hours`, `excess_hours` | `decimal(10,1)` | For heavy equipment / dual-meter assets |
| `excess_hours_fee_minor` | `unsignedBigInteger` | Excess operating hours fee |
| `handover_fuel_pct`, `return_fuel_pct`, `fuel_shortage_pct` | `unsignedTinyInteger` | `0..100` |
| `fuel_shortage_fee_minor` | `unsignedBigInteger` | Auto-calculated fuel refill surcharge |
| `late_hours`, `late_return_hourly_minor`, `late_return_fee_minor` | `unsignedBigInteger` | `max(0, ceil((returned_at - ends_at) / 1h))` |
| `damage_repair_estimate_minor` | `unsignedBigInteger` | Entered by Maintenance Manager / linked WO |
| `damage_notes` | `text` nullable | Itemized damage assessment |
| `work_order_id` | `foreignId` nullable | Linked corrective Work Order |
| `total_deductions_minor`, `security_deposit_minor`, `net_refund_minor`, `balance_due_minor` | `unsignedBigInteger` | Authoritative server totals |
| `approval_request_id` | `foreignId` nullable | Linked 4-stage `refund_writeoff` approval |
| `final_invoice_id` | `foreignId` nullable | Generated if `balance_due_minor > 0` |
| `finalized_by`, `finalized_at` | `foreignId`, `timestamp` nullable | Finance Manager final settlement |

### 4.2 Endpoints & Rules
1. **Auto-Creation on `POST /api/v1/rentals/{id}/return`:**
   - Requires mandatory Customer Return E-Signature (`customer_acknowledged_by` + `signature_data_url`) and 6 photos when `require_inspection_photos === true`.
   - Automatically calculates and persists the `draft` `RentalSettlement` record.
   - If any inspection item failed on return or `vehicle_status !== 'available'`, notifies `maintenance-manager` to enter the damage repair estimate.
2. **`GET /api/v1/rentals/{id}/settlement`**: Returns the `RentalSettlement` along with the linked `ApprovalRequest` (including all 4 ordered steps).
3. **`PATCH /api/v1/rentals/{id}/settlement`**: Allows `maintenance-manager` / `operations-manager` to update `damage_repair_estimate_minor`, `damage_notes`, `work_order_id` while status is `draft` or `rejected`, recomputing `total_deductions_minor`, `net_refund_minor`, and `balance_due_minor`.
4. **`POST /api/v1/rentals/{id}/settlement/submit-approval`**:
   - Creates a 4-stage sequential `ApprovalRequest` (`type = 'refund_writeoff'`, `entity_type = 'rental_settlement'`, `entity_id = $settlement->id`):
     1. `operations-manager`
     2. `maintenance-manager`
     3. `credit-control-manager`
     4. `general-manager`
   - Transitions settlement status to `pending_approval` and writes `AuditEvent` (`settlement.submitted_for_approval`).
   - When the final GM step is approved, `ApprovalController::decide` marks `$settlement->status = 'approved'` and notifies `finance-manager`. If any stage rejects, marks `$settlement->status = 'rejected'`.
5. **`POST /api/v1/rentals/{id}/settlement/finalize`** (requires `invoices.manage` / `finance-manager`):
   - **Hard Gate (`422`):** Rejects unless `$settlement->status === 'approved'`.
   - Posts balanced double-entry GL journal:
     - Debit `2200` (Security Deposit Liability) for `security_deposit_minor`
     - Debit `1100` (AR) for `balance_due_minor` (if `> 0`)
     - Credit `4000` (Rental / Variance / Repair Revenue) for `total_deductions_minor` (if `> 0`)
     - Credit `1000` (Cash & Bank) for `net_refund_minor` (if `> 0`)
   - Updates `$rental->deposit_status` (`refunded` if `net_refund_minor > 0`, `retained` if `total_deductions_minor >= security_deposit_minor`).
   - If `balance_due_minor > 0`, creates an issued Final Settlement `Invoice` and links `final_invoice_id`.
   - Writes `AuditEvent` (`settlement.finalized`).
