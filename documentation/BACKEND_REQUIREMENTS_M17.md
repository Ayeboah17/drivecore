# Backend Requirements — Milestone 17 (360° Enterprise SOP Priority 1)

**Reference Documents:**
- `Drivecore Solutions 360 Enterprise Lease Operations SOP (2).docx` (Sections 1.4, 2 Phases 1–4, 3 RACI, 5 Enterprise Approval Engine, 6.1 Executive Dashboard Pillars)
- `DriveCore ERP/CMMS – System Specification and Gap Analysis` (7 December 2026)

> **Frontend Backward-Compatibility Note:** `drivecore-frontend` Milestone 17 includes defensive Zod normalizers so it operates cleanly against current `drivecore-backend` `main` (`f02f39c`) during rollout while unlocking full server-enforced multi-step approvals, KYC/payment booking gates, 20-role RBAC, 5-bucket readiness, and 30/15/7-day compliance once the endpoints below are deployed.

---

## 1. Expand `RoleCatalog` & `RolePermissionSeeder` to All 20 Active SOP Roles

### 1.1 New Roles (`app/Support/RoleCatalog.php`)
Add the 9 missing SOP roles to `RoleCatalog::SRS` (bringing active assignable roles to **20**, excluding legacy roles `company-admin`, `operations`, `finance`, `viewer` from UI assignment):

| Role Slug | Label | Add to `RoleCatalog::PRIVILEGED`? | Default Key Permissions |
| :--- | :--- | :---: | :--- |
| `board-member` | Board of Directors | **Yes** | `companies.view`, `branches.view`, `vehicles.view`, `reports.view`, `statements.view`, `assets.view`, `audit.view`, `approvals.view`, `approvals.decide`, `messages.view`, `messages.send` |
| `coo` | Chief Operating Officer | **Yes** | `companies.view`, `branches.view`, `vehicles.view`, `reservations.view`, `rentals.view`, `work_orders.access`, `parts.view`, `purchase_orders.view`, `reports.view`, `statements.view`, `assets.view`, `audit.view`, `approvals.view`, `approvals.decide`, `messages.view`, `messages.send` |
| `legal-compliance` | Legal & Compliance | **Yes** | `companies.view`, `branches.view`, `customers.view`, `vehicles.view`, `quotations.view`, `reservations.view`, `rentals.view`, `documents.view`, `documents.manage`, `credit.view`, `audit.view`, `approvals.view`, `approvals.decide`, `messages.view`, `messages.send` |
| `internal-auditor` | Internal Auditor | **Yes** | Read-only across all modules: `companies.view`, `branches.view`, `users.view`, `roles.view`, `customers.view`, `vehicles.view`, `leads.view`, `quotations.view`, `reservations.view`, `rentals.view`, `documents.view`, `invoices.view`, `expenses.view`, `gl.view`, `ap.view`, `banking.view`, `assets.view`, `statements.view`, `credit.view`, `work_orders.access`, `parts.view`, `suppliers.view`, `purchase_orders.view`, `fuel.view`, `reports.view`, `audit.view`, `approvals.view`, `messages.view` *(zero write/manage permissions)* |
| `commercial-manager` | Commercial Manager | No | `companies.view`, `branches.view`, `customers.view`, `customers.manage`, `vehicles.view`, `leads.view`, `leads.manage`, `quotations.view`, `quotations.manage`, `quotations.approve_discount`, `reservations.view`, `reservations.manage`, `documents.view`, `documents.manage`, `approvals.view`, `approvals.request`, `approvals.decide`, `messages.view`, `messages.send` |
| `maintenance-planner` | Maintenance Planner | No | Segregation of duties (SOP §1.4): `companies.view`, `branches.view`, `vehicles.view`, `work_orders.access`, `work_orders.change`, `parts.view`, `fuel.view`, `documents.view`, `documents.manage`, `approvals.view`, `approvals.request`, `messages.view`, `messages.send` *(cannot approve own work orders)* |
| `hse-officer` | HSE Officer | No | `companies.view`, `branches.view`, `vehicles.view`, `rentals.view`, `work_orders.access`, `documents.view`, `documents.manage`, `users.view`, `reports.view`, `messages.view`, `messages.send` |
| `storekeeper` | Storekeeper | No | `companies.view`, `branches.view`, `vehicles.view`, `work_orders.access`, `parts.view`, `parts.manage`, `suppliers.view`, `purchase_orders.view`, `purchase_orders.manage`, `approvals.view`, `approvals.request`, `messages.view`, `messages.send` |
| `external-dealer-engineer` | External Dealer Engineer | No | `companies.view`, `branches.view`, `vehicles.view`, `work_orders.access`, `work_orders.change`, `documents.view`, `messages.view`, `messages.send` |

### 1.2 Mandatory MFA Governance Default
- Set default `companies.require_2fa_for_privileged` to `true` on new and existing companies (migration default `true`).
- `RoleCatalog::PRIVILEGED` must contain all 9 governance/executive/financial roles:
  `['system-administrator', 'board-member', 'ceo', 'coo', 'general-manager', 'finance-manager', 'credit-control-manager', 'legal-compliance', 'internal-auditor', 'company-admin', 'finance']`.
- Ensure `EnsureTwoFactorEnrolled` allows `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`, and `POST /api/v1/auth/two-factor/*` so unenrolled privileged users can complete TOTP setup at `/account?enroll2fa=1` without deadlock.

---

## 2. Ordered Multi-Stage Enterprise Approval Engine (SOP §5)

### 2.1 Database Schema Changes
1. **`approval_thresholds` table expansion** (support multiple tiers per `type` per company):
   - Drop any unique constraint on `(company_id, type)` and index `(company_id, type, tier_order)` instead.
   - Add columns:
     - `tier_order` (`unsignedSmallInteger`, default `1`)
     - `label` (`string`, 140)
     - `min_minor` (`unsignedBigInteger`, nullable)
     - `max_minor` (`unsignedBigInteger`, nullable — `null` = unbounded above `min_minor`)
     - `min_pct` (`decimal(5,2)`, nullable)
     - `max_pct` (`decimal(5,2)`, nullable)
     - `requires_custom_terms` (`boolean`, default `false`)
     - `is_international` (`boolean`, default `false`)
     - `approver_chain` (`json` — ordered non-empty array of role slugs, e.g. `["legal-compliance", "general-manager"]`)
   - Keep `approver_role` populated with `approver_chain[0]` for backward compatibility.

2. **`approval_requests` + `approval_request_steps`**:
   - Add to `approval_requests`:
     - `current_step_order` (`unsignedSmallInteger`, default `1`)
     - `required_role` (`string`, 64, nullable — role required for the currently active pending step)
   - Create `approval_request_steps`:
     - `id`, `approval_request_id` (FK cascade), `step_order` (`unsignedSmallInteger`), `role` (`string`, 64), `status` (`pending | approved | rejected | skipped`), `approver_id` (`foreignId` nullable), `decided_at` (`timestamp` nullable), `notes` (`text` nullable), timestamps.

3. **`quotations` Custom Contractual Terms**:
   - Add `has_custom_terms` (`boolean`, default `false`) and `custom_terms_notes` (`text`, nullable) to `quotations`.

### 2.2 Default Seeded SOP §5 Approval Tiers (per Company)

| `type` | Tier Label | Trigger Condition | `approver_chain` (Sequential) |
| :--- | :--- | :--- | :--- |
| `discount` | Standard discount (up to 5%) | `0 < discount_pct <= 5` & `!has_custom_terms` | `["commercial-manager"]` |
| `discount` | Executive discount (over 5% to 15%) | `5 < discount_pct <= 15` & `!has_custom_terms` | `["general-manager"]` |
| `discount` | High discount (>15%) or Custom Terms | `discount_pct > 15` **OR** `has_custom_terms == true` | `["legal-compliance", "general-manager"]` |
| `credit_limit` | Corporate credit limit (up to GHS 100,000) | `0 < limit_minor <= 10000000` | `["credit-control-manager", "general-manager"]` |
| `credit_limit` | High-exposure credit limit (> GHS 100,000) | `limit_minor > 10000000` | `["credit-control-manager", "general-manager", "ceo"]` |
| `vehicle_repair` | Standard workshop repair (up to GHS 10,000) | `amount_minor <= 1000000` (in-budget) | `["maintenance-manager"]` |
| `vehicle_repair` | Major repair / overhaul (> GHS 10,000 or >24h) | `amount_minor > 1000000` or overhaul/out-of-budget | `["maintenance-manager", "general-manager", "coo"]` |
| `purchase` | Standard requisition / PO (up to GHS 5,000) | `amount_minor <= 500000` & `!is_international` | `["maintenance-manager", "finance-manager"]` |
| `purchase` | High-value procurement (> GHS 5,000) | `amount_minor > 500000` & `!is_international` | `["finance-manager", "general-manager"]` |
| `purchase` | International OEM sourcing / travel | `is_international == true` | `["general-manager", "ceo", "board-member"]` |
| `refund_writeoff` | Security deposit refund / deduction | Any deposit settlement / write-off | `["operations-manager", "maintenance-manager", "credit-control-manager", "general-manager"]` |
| `vehicle_disposal` | Fixed asset CapEx / end-of-life disposal | Any asset disposal (`>= 0`) | `["general-manager", "coo", "ceo", "board-member"]` |

### 2.3 Step Execution & Segregation-of-Duties Rules (`ApprovalController::decide`)
1. `requester_id !== $r->user()->id` (`403` if requester attempts to approve or reject any step).
2. Active step is the lowest `step_order` with `status === 'pending'`.
3. Decision actor must hold `$activeStep->role` (or `is_platform_admin` break-glass, which records an explicit audit flag).
4. **Multi-step distinct signer rule**: A user who already approved an earlier step on the same `ApprovalRequest` cannot approve a subsequent step (`403 "Segregation of duties requires a different approver for each stage."`), unless `is_platform_admin`.
5. **On `approve`**:
   - Mark current step `approved` (`approver_id`, `decided_at`, `notes`).
   - If a next `pending` step exists: increment `current_step_order`, update `required_role` to the next step's role, notify users in the company with that role, keep parent `ApprovalRequest.status = 'pending'`, and write `RecordAudit::write($user, 'approval.step_approved', $a)`.
   - If final step is approved: mark `ApprovalRequest.status = 'approved'`, apply target entity side-effect (e.g., approve `Quotation`, approve `PurchaseOrder`, update `Customer.credit_limit_minor`), and write `RecordAudit::write($user, 'approval.approved', $a)`.
6. **On `reject`**:
   - Mark current step `rejected`, mark remaining pending steps `skipped`, mark `ApprovalRequest.status = 'rejected'`, apply rejection side-effect on target entity, and write `RecordAudit::write($user, 'approval.rejected', $a)`.

---

## 3. Phase 3 Customer KYC Clearance & Phase 4 Payment / Credit Booking Gate

### 3.1 `customers` Schema Additions
- `kyc_status` (`string`, default `'pending_kyc'` — enum: `'pending_kyc' | 'under_review' | 'cleared' | 'rejected'`)
- `kyc_checklist` (`json`, default `{}`):
  - `national_id_verified` (`bool`) — Ghana Card / Passport (Mandatory: Individual & Corporate signatory)
  - `driver_licence_verified` (`bool`) — Active Driver Licence or Chauffeur-only flag (Mandatory: Individual self-drive)
  - `incorporation_cert_verified` (`bool`) — Certificate of Incorporation (Mandatory: Corporate)
  - `tin_verified` (`bool`) — Tax Identification Number (Mandatory: Corporate)
  - `bank_reference_verified` (`bool`) — Bank reference letter (Mandatory: Corporate credit)
  - `credit_registry_checked` (`bool`) — External credit bureau check (Mandatory: Corporate credit)
  - `guarantor_executed` (`bool`) — Signed corporate/personal guarantor execution (Mandatory: All)
- `guarantor_name` (`string`, 140, nullable)
- `guarantor_phone` (`string`, 40, nullable)
- `guarantor_id_number` (`string`, 80, nullable)
- `kyc_cleared_by` (`foreignId` nullable)
- `kyc_cleared_at` (`timestamp` nullable)
- `kyc_notes` (`text`, nullable)

### 3.2 Endpoints & Business Rules
1. **`POST /api/v1/customers/{id}/kyc-clearance`** (requires `credit.manage` or `legal-compliance` role):
   - Validates `kyc_status` (`under_review | cleared | rejected`), `kyc_checklist`, `guarantor_name`, `guarantor_phone`, `guarantor_id_number`, `kyc_notes`.
   - Transitioning to `'cleared'` requires all mandatory checklist booleans for the customer's `type` (`individual` vs `corporate`) plus `guarantor_name` and `guarantor_executed === true`; otherwise returns `422`.
   - Records `kyc_cleared_by`, `kyc_cleared_at`, and `RecordAudit::write($user, 'customer.kyc_'.$status, $customer)`.
2. **Phase 2 Quotations Allowed Before KYC Clearance**:
   - `QuotationController::store` permits customers in `pending_kyc` or `under_review`.
   - `ContractController::accept` (`POST /api/v1/quotations/{id}/accept`): locks quotation pricing and, if `$customer->kyc_status !== 'cleared'`, dispatches a notification to `credit-control-manager` users (`"Quotation #{$q->id} accepted — complete Phase 3 KYC & risk clearance for {$customer->name}"`).
3. **Phase 4 Hard Reservation & Payment Gate (`CreditControl::assertCanBook`, `QuotationController::convert`, `ReservationController::store`, `RentalController::transition('handover')`)**:
   - Reject with `409` if `$customer->kyc_status !== 'cleared'` (`"Customer KYC and guarantor clearance must be completed by Credit Control before booking."`).
   - Reject with `409` if `$customer->is_on_credit_hold` (`"Customer account is on Credit Hold."`).
   - **Payment Terms Split**:
     - **Retail / Upfront (`payment_terms_days === 0`)**: New reservations initialize with `status = 'pending_payment'`. Transition to `'confirmed'` (and allow `RentalController::transition('handover')`) only when linked upfront invoice balance is `0` and required security deposit is `held` (`409` if handover attempted while `pending_payment`).
     - **Approved Net-Terms Corporate (`payment_terms_days > 0`)**: Verify `outstanding_ar + reservation_value <= credit_limit_minor` (`409` if exceeded); create reservation as `'confirmed'` (handover checks deposit requirement unless corporate rate card / terms waive deposit).
4. **Credit Limit Approval Escalation (`PATCH /api/v1/customers/{id}/credit`)**:
   - Increasing `credit_limit_minor` above current approved limit creates a multi-step `ApprovalRequest` (`type = 'credit_limit'`):
     - `<= GHS 100,000` (`10,000,000` pesewas): `credit-control-manager` → `general-manager`.
     - `> GHS 100,000`: `credit-control-manager` → `general-manager` → `ceo`.

---

## 4. Fleet Physical vs. Schedule Readiness & Hard Compliance Blocks

### 4.1 Hard Allocation & Handover Blocks (`QuotationController::store/convert`, `ReservationController::store`, `RentalController::transition('handover')`)
- A vehicle has **expired compliance** if any of `insurance_expires_at`, `roadworthy_expires_at`, or `licence_expires_at` is `< today` (in company timezone), OR if an attached `Document` with category in `['insurance', 'roadworthy', 'vehicle_licence']` has `expires_at < today` without a newer valid document in that category.
- Reject allocation, quotation conversion, reservation creation, and physical handover with `409` (`"Vehicle {registration} cannot be allocated or dispatched due to expired statutory compliance or safety hold."`) whenever:
  - Vehicle has expired compliance, OR
  - `vehicle.status !== 'available'` (for new bookings/conversions) or `vehicle.status` is in `['maintenance', 'damaged', 'accident', 'awaiting_inspection', 'awaiting_repair']` at handover.
- Overlap checks on `reservations` must include both `status IN ('confirmed', 'pending_payment')` for the requested `[starts_at, ends_at)` window so future-reserved vehicles remain bookable for non-overlapping windows today.

### 4.2 SOP §6.1 5-Bucket Fleet Readiness (`InsightController::dashboard` & `RecordResource` on `Vehicle`)
Update `InsightController::dashboard` `fleet` object so the 5 mutually-exclusive buckets **always sum to `fleet.total`**:
1. `on_rental`: `status === 'rented'` (or active rental)
2. `maintenance`: `status IN ('maintenance', 'awaiting_inspection', 'awaiting_repair', 'damaged', 'accident')`
3. `expired_compliance`: physically `'available'` vehicles with any expired statutory compliance date
4. `reserved`: physically `'available'`, compliant vehicles with a `confirmed` or `pending_payment` reservation overlapping `[now(), now()->addHours(24)]`
5. `available`: physically `'available'`, compliant vehicles with no reservation in the next 24 hours

Also include:
- `physical_availability_pct`: `round((($available + $reserved + $on_rental) / max(1, $total)) * 100, 2)` (SOP target `>= 85.0`)
- Keep legacy `rented` (= `on_rental`) and `damaged` keys populated for backward compatibility.
- On `Vehicle` `RecordResource`, expose `operational_readiness` (`available | reserved | on_rental | maintenance | expired_compliance`), `has_expired_compliance` (`bool`), and `next_reservation_starts_at` (`ISO string | null`).

---

## 5. 30 / 15 / 7-Day Compliance Cadence (`ComplianceController::index`)

In `app/Http/Controllers/Api/V1/ComplianceController.php`:
- Replace bucket `'d14'` with `'d15'` (`Rule::in(['expired', 'd7', 'd15', 'd30', 'valid'])`; accept `'d14'` as deprecated alias mapped to `'d15'`).
- Bucket boundary:
  - `days < 0` → `'expired'`
  - `0 <= days <= 7` → `'d7'`
  - `8 <= days <= 15` → `'d15'`
  - `16 <= days <= 30` → `'d30'`
  - `days > 30` or `expires_at === null` → `'valid'`
- Require explicit `category` (`Rule::in(['insurance', 'roadworthy', 'vehicle_licence', 'driver_licence', 'contract', 'kyc', 'other'])`) on `POST /api/v1/documents` when `expires_at` is provided so statutory documents are never miscategorized.
