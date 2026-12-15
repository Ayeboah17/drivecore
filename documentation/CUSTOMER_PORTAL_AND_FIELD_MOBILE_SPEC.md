# DriveCore Customer Portal & Field Mobile App — System Specification

> **Status**: Design specification produced via `/grill-me` interview. **No repository code has been modified.**

---

## 1. Unified Architecture (Single Backend, Shared Web Assets)

All three client experiences run against the **same Laravel REST API + PostgreSQL backend** (single source of truth):

```mermaid
flowchart TB
  subgraph Monorepo["drivecore-frontend (Monorepo)"]
    Shared["Shared Assets, Contracts, Schemas & PDF/Map Helpers"]
    ERP["Internal ERP Web (apps/web /companies/*)"]
    Portal["Customer Portal (apps/web /portal/*)"]
    Mobile["Field Mobile App (apps/mobile — Expo iOS & Android)"]
    Shared --> ERP
    Shared --> Portal
    Shared --> Mobile
  end

  ERP -->|"Sanctum SPA Session Cookies"| API["Single Laravel API + PostgreSQL"]
  Portal -->|"Isolated Customer Portal Auth Guard"| API
  Mobile -->|"Sanctum Bearer Token (SecureStore + Biometrics)"| API
```

- **Shared Web Assets**: The Customer Portal lives inside `apps/web` under `/portal/*` (optionally routable via `portal.drivecore.innovize-tech.com` in Next.js middleware) so it reuses the exact same brand marks, design tokens, Greater Accra GPS map (`AccraGpsMap`), styled A4 PDF builders, and `/api/backend` BFF proxy.
- **Shared Mobile Contracts**: `apps/mobile` (Expo Router, iOS + Android) shares Zod/TypeScript contracts with `apps/web` and communicates directly with the same Laravel API over HTTPS using Sanctum Bearer tokens.
- **Strict Tenant & Role Isolation**: Backend enforces hard isolation — a Customer Portal user can **never** call internal ERP routes (`/api/v1/vehicles`, `/api/v1/users`, etc.) and can only read/write records belonging to their own `customer_id` and `company_id`.

---

## 2. Authenticated Customer Portal (`/portal/*`)

### 2.1 Access Model & Onboarding (SOP-Aligned)
- **No public storefront or anonymous booking**: Preserves DriveCore's 360° Enterprise Lease SOP (no leaked rate cards, no unvetted bookings bypassing KYC/Credit Control).
- **Invitation-Only Onboarding**:
  1. DriveCore Commercial / Accounts Manager creates a Customer profile in the ERP and clicks **"Invite to Customer Portal"** (for one or more corporate contacts or an individual customer).
  2. Backend sends a signed, time-limited invitation link (`/portal/accept-invite?token=...`).
  3. Customer sets their password (plus optional Email OTP / TOTP 2FA for corporate accounts) and signs into `/portal`.
  4. Multi-contact support for Corporate accounts: e.g., Procurement Manager (quotes & extensions), Fleet Coordinator (active rentals & live GPS), and Finance Officer (invoices & payments).

### 2.2 Company-Editable Portal Feature Configuration
Every Customer Portal module is **editable/toggleable per company** inside DriveCore ERP's **Administration → Company Settings → Customer Portal Settings** (with optional per-customer overrides for sensitive modules like Live GPS):

| Portal Module Key | Default | Company Controls |
| :--- | :--- | :--- |
| `portal_enabled` | `true` | Master switch for the company's Customer Portal |
| `portal_quotes_and_contracts` | `true` | Toggle quote acceptance, digital e-signature, and wet-ink PDF upload |
| `portal_kyc_onboarding` | `true` | Toggle self-service KYC upload + customize required document checklist (reuses existing `required_kyc_checks`) |
| `portal_billing_and_payments` | `true` | Toggle invoice/AR view, deposit settlement view, payment proof upload, and online payment gateway (Paystack / Hubtel MoMo & Card) |
| `portal_rentals_and_support` | `true` | Toggle active/past rental history, inspection photos/certificates, extension requests, new quote requests, and breakdown/support tickets |
| `portal_live_gps` | `false` (opt-in) | Toggle live GPS map & engine-hour visibility for assets currently on active lease to that customer (can be enabled globally or per corporate customer) |
| `portal_branding` | Company default | Custom welcome message, support phone/WhatsApp, and payment instructions shown on portal header & payment modals |

### 2.3 Customer Portal Features & Workflows

#### A. Portal Home (`/portal`)
- Calm, Apple-style summary tailored to enabled modules:
  - **Action Required Banner**: Pending KYC documents, quotes awaiting acceptance, lease agreements awaiting signature, or overdue invoices.
  - **KPI Strip**: Active Leased Assets, Open Quotes, Current AR Balance / Credit Limit Available, Open Support Tickets.

#### B. Quotes & Lease Execution (`/portal/quotes` & `/portal/contracts`)
- View all quotations sent by DriveCore (Cars & Heavy Equipment with daily/weekly/monthly or operating-hour rates, mileage/hour limits, deposit, fuel policy).
- **Accept & Lock Pricing**: One-click digital acceptance locks the quotation pricing and automatically notifies DriveCore Credit Control & Operations.
- **Dual-Path Lease Execution** (matches Milestone 20B):
  - **Path 1 (Digital)**: Draw/type customer & guarantor e-signatures on screen → embeds into the styled A4 Lease Agreement PDF and unlocks handover.
  - **Path 2 (Wet-Ink Upload)**: Download clean unsigned A4 Lease Agreement PDF, sign/stamp physically, and upload the signed PDF/scan directly in the portal.

#### C. KYC & Compliance Onboarding (`/portal/kyc`)
- Displays the company's dynamic KYC checklist (Corporate: Certificate of Incorporation, TIN, Director Ghana Cards, Bank Reference, Guarantor ID; Individual: Ghana Card, Driver's Licence, Proof of Address).
- Drag-and-drop upload for each checklist item with live status badges (`Missing`, `Submitted — Under Review`, `Verified`, `Rejected — Re-upload Required` with Credit Control's rejection note).
- Live **Credit Clearance Status** indicator (`Pending Documentation` → `Under Credit Review` → `Cleared for Reservation` / `Credit Hold`).

#### D. Billing, AR Statements & Payments (`/portal/billing`)
- View all issued invoices, credit notes, payment history, 5-bucket AR ageing summary, and **Security Deposit Settlement** breakdowns (showing excess mileage, fuel variance, late fees, and maintenance damage deductions with photos).
- Download styled PDF Invoices, Receipts, and Customer Financial Statements.
- **Pay / Settle**:
  - **Online Payment** (when enabled): Paystack / Hubtel Mobile Money (MTN MoMo, Telecel Cash, AT Money) & Visa/Mastercard → webhook auto-posts payment and clears reservation deposits.
  - **Bank Transfer / Cheque Proof**: Upload transfer receipt + reference number → enters Finance verification queue.

#### E. Active Rentals, Extensions & Support (`/portal/rentals`)
- List of active, upcoming, and completed rentals with assigned driver contact (when chauffeur-driven), handover/return dates, odometer/work-hour readings, and downloadable **Handover & Return Inspection Certificates** (including geotagged photo gallery).
- **Request Extension**: Pick new return date/hours → creates an extension request in DriveCore Operations/Commercial queue (auto-checks vehicle availability for double-booking conflicts).
- **Request New Quote**: Structured form (asset class: Car vs. Heavy Equipment, terrain/job-site requirements, duration, operator needed) → creates a qualified **CRM Lead** in DriveCore ERP.
- **Log Breakdown / Incident**: Report an issue on a currently leased asset with photo + GPS location → creates a **CMMS Incident** with 4-tier SLA tracking.

#### F. Live GPS Fleet View (`/portal/gps` — Company/Customer Toggleable)
- Reuses `AccraGpsMap` (and full Ghana/corridor map) scoped **strictly to assets currently on active lease** to this customer (`rental.status === 'active'`).
- Shows live location pin, ignition status, speed, odometer (km), operating work hours (SMU), fuel %, and geofence status — **read-only** (no simulator, no other customers' vehicles, no access once rental is returned).

---

## 3. Unified Field Mobile App (`apps/mobile` — Expo iOS & Android)

Built with **Expo Router + React Native + Reanimated + SQLite (`expo-sqlite`) + `expo-camera` + `expo-location` + `expo-local-authentication` + `expo-notifications`**.
Automatically renders the user's workspace based on their DriveCore ERP role(s):

### 3.1 Driver & Heavy Equipment Operator Workspace

1. **My Trips & Assignments (Home Tab)**:
   - Displays **HSE / Medical / Licence Clearance Badge** at the top (visually alerts the driver if licence or medical clearance is expiring within 30/15/7 days, and explains if dispatch is blocked).
   - Today's pending handovers, active rentals, and scheduled returns with 1-tap navigation to customer/site coordinates and customer contact call/WhatsApp button.

2. **Daily Pre-Start & Post-Shift Inspections (SOP Phase 6.1)**:
   - Mandatory quick checklist before starting a shift (adapted dynamically by `asset_class`: Car vs. Heavy Equipment — engine oil/coolant, hydraulic hoses/pressure, 24V electrical, tyres/tracks, brakes, safety kit, horn/lights).
   - Captures current **odometer (km)** and/or **operating work hours (SMU)** + optional photo of any defect.
   - **Hard Safety Gate**: Failing a critical safety item automatically flags the asset as unsafe and creates a CMMS defect/work-order alert.

3. **Pre-Dispatch Handover & Return Wizard (SOP Phases 5 & 7)**:
   - **11-Point Critical Safety & HSE Checklist** (hard-blocks dispatch on any critical failure).
   - **6-Slot Guided Camera Capture** (`Front`, `Rear`, `Left`, `Right`, `Interior/Cab`, `Odometer/SMU Gauge`): uses native camera, compresses cleanly to JPEG (< 350 KB/photo), and auto-stamps **GPS latitude/longitude + ISO timestamp** on every photo.
   - **On-Glass Customer Handover / Return Signature**: native touch signature pad captured right on the driver's phone at the job site (or option to mark wet-ink signed contract uploaded).
   - **Return Variance Preview**: compares departure vs. return odometer/hours & fuel gauge on screen so the customer sees variances before signing return.

4. **Fuel Logging (Quick Action)**:
   - Scan asset QR tag (or pick active vehicle), enter litres, cost, station, odometer/work hours, and snap a photo of the fuel receipt + pump meter.
   - Automatically triggers ERP abnormal fuel consumption detection on sync.

5. **Breakdown / Incident & SOS Reporting**:
   - Prominent **Report Breakdown / SOS** button with 1-tap severity selection (`Critical`, `Major`, `Moderate`, `Minor`), auto-captured GPS coordinates, voice-note/text description, and damage photos → immediately triggers the ERP's **4-Tier Breakdown SLA Timer** and notifies Maintenance & Operations.

### 3.2 Workshop Technician & Mechanic Workspace

1. **QR / Barcode Asset & Parts Scanner (Primary Tab)**:
   - Native high-speed camera scanner resolving `DC-AST-*` (vehicles/heavy equipment), `DC-PRT-*` (spare parts/tyres/batteries), registrations, and OEM SKUs via `GET /api/v1/scan/resolve`.
   - Instant action sheet on scan: *View Asset History*, *Start Daily Inspection*, *Open Active Work Order*, *Log Breakdown*, or *Issue/Return Spare Part*.

2. **Assigned Work Orders & 4-Tier Breakdown SLA Queue**:
   - Lists assigned corrective & preventive work orders sorted by **SLA countdown timer** (`Critical 30m/2h/4h/8h`, `Major`, `Moderate`, `Minor`) with push notifications before SLA breach.
   - Displays **Dealer Warranty Lock** banner (`Active Dealer Warranty — External Dealer Required`) so internal mechanics never accidentally void OEM warranty.

3. **LOTO Safety Isolation, Repair Execution & Parts Consumption**:
   - **Mandatory LOTO (Lockout-Tagout) Checklist**: Must verify energy isolation + attach LOTO tag photo before transitioning a work order to `In Progress`.
   - **OEM Spare Parts Request / Issue**: Scan part barcode or pick from inventory (enforcing OEM / approved-equivalent quality restrictions).
   - **Root Cause Analysis (RCA) & Completion**: Record root cause category, labour hours, before/after repair photos, and submit for **Return-to-Service (RTS) Certificate** sign-off.

### 3.3 Offline-First Sync Engine & Native Hardware
- **Local SQLite Cache**: On login and every foreground refresh, caches the user's assigned rentals/trips, work orders, asset specs, and inspection templates locally.
- **Transactional Outbox Queue**: All field writes (daily inspections, handovers, returns, fuel logs, LOTO checks, work-order updates, photos, signatures) are written to a local SQLite outbox with client-generated **idempotency keys** (`X-Idempotency-Key`) and compressed local file URIs.
- **Automatic Background & Reconnect Sync**:
  - Persistent status bar pill: `Online · Synced`, `Offline · 3 items queued`, or `Syncing 2/3…`.
  - Automatically flushes the outbox in FIFO order when connectivity returns, uploading photos first and retrying transient failures with exponential backoff.
  - **Conflict Handling**: If an item returns `409`/`422` (e.g. a work order was reassigned or a rental was cancelled while offline), it moves to a visible **"Needs Attention"** queue with the server error message so the user never silently loses field data or photos.
- **Security**:
  - Sanctum Bearer token stored in `expo-secure-store` (Keychain on iOS, Keystore on Android), never in plain AsyncStorage.
  - Optional FaceID / TouchID / Biometric lock on app resume; remote token revocation from DriveCore ERP immediately logs out a lost/stolen device.

---

## 4. Backend Coordination Requirements (For Backend Owner)

These endpoints are **not yet implemented** in `drivecore-backend` and must be coordinated before live integration:

1. **Customer Portal Auth & Guard**:
   - `customer_portal_users` table (linked to `company_id` + `customer_id`, role: `admin | finance | operations`), invitation endpoints (`POST /api/v1/customers/{id}/portal-invite`, `POST /api/v1/portal/accept-invite`), and isolated `/api/v1/portal/*` middleware enforcing strict `customer_id` scoping.
2. **Company Portal Settings**:
   - Persist `portal_settings` JSON column on `companies` (and optional `portal_gps_enabled` override on `customers`), exposed via existing `GET/PATCH /api/v1/companies/{id}/settings` and `GET /api/v1/portal/config`.
3. **Customer Portal Endpoints (`/api/v1/portal/*`)**:
   - `GET /portal/dashboard`, `GET /portal/quotations`, `POST /portal/quotations/{id}/accept`, `GET/POST /portal/kyc/documents`, `GET /portal/rentals`, `POST /portal/rentals/{id}/sign-contract`, `POST /portal/rentals/{id}/request-extension`, `POST /portal/quote-requests`, `POST /portal/incidents`, `GET /portal/invoices`, `POST /portal/payments/initialize` (Paystack/Hubtel) & `POST /portal/payments/proof`, `GET /portal/gps/overview` (strictly active leased assets only).
4. **Mobile Auth, Push & Idempotency**:
   - `POST /api/v1/mobile/auth/login` (returns Sanctum Bearer token + user permissions + company/branch scope), `POST /api/v1/mobile/auth/logout`, `POST /api/v1/mobile/push-tokens` (Expo Push Token registration).
   - Support `X-Idempotency-Key` header on field mutation endpoints (`handover`, `return`, `daily-inspections`, `fuel-logs`, `incidents`, `work-orders/*`) so offline queue retries never create duplicate records.

---

## 5. Recommended Phased Delivery Roadmap

| Phase | Deliverable | Scope |
| :--- | :--- | :--- |
| **Phase A** | **Company Portal Settings + Customer Portal Core** (`/portal/*`) | Portal auth/invites, Company-editable module toggles, Quotes & Dual-Path Lease Execution, KYC Uploads, Invoices/AR & Payment Proof |
| **Phase B** | **Customer Portal Extensions, Support & Live GPS** | Rental extensions, new quote requests, breakdown reporting, Paystack/Hubtel MoMo checkout, opt-in Live GPS Fleet View |
| **Phase C** | **Field Mobile App — Driver/Operator MVP** (`apps/mobile`) | Expo iOS/Android app, Sanctum + Biometrics, My Trips, Daily Pre-Start/Post-Shift, 11-Point Geotagged Handover/Return + Signature, Fuel & SOS, SQLite Offline Queue |
| **Phase D** | **Field Mobile App — Technician CMMS & Push** | Native QR/Barcode scanner, SLA-ordered Work Orders, LOTO safety gate, OEM Parts issue, RCA & RTS sign-off, Expo Push SLA alerts |
