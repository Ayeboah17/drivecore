# DriveCore Frontend (360° Enterprise Fleet, Lease, CMMS & Finance ERP)

Next.js 16 + React 19 + TypeScript web application for **DriveCore Solutions**, backed by a Laravel 11 Sanctum session API (`drivecore-backend`, maintained in an independent repository). Laravel owns authentication, authorization, validation, organization scope, accounting postings, and business rules; this frontend enforces strict Zod response contracts and a server-side allowlisted proxy (`/api/backend/...`).

---

## Implemented Modules (Milestones 1–20B)

- **Workspace, Auth & Governance**: Multi-company / multi-branch switcher, 20 SOP RBAC roles, mandatory TOTP 2FA for privileged roles, user invitations, password resets, saved views, notifications, internal chat/meetings, and immutable audit trail.
- **Commercial, CRM & Credit Control**: Lead-to-quote CRM pipeline, rate cards, tiered discount & custom-terms approval chains (`≤5%` Commercial Mgr → `>5%–15%` GM → `>15%` or Custom Terms Legal + GM), Phase 3 Customer KYC & Guarantor clearance, Credit Holds, 5-bucket AR ageing, and high-exposure (`> GHS 100k`) CEO credit approval.
- **Rentals, Dispatch & Phase 7 Settlement**:
  - Dual-Path Lease Execution: optional digital Customer + Guarantor e-signatures **OR** uploaded signed contract document (`category: "contract"`).
  - Driver HR / Annual Medical / HSE clearance gate, 11-point technical pre-dispatch & return inspections with 6-slot geotagged photos, and optional handover/return digital signature pads.
  - Automated Phase 7 Return Variance Engine (excess km/hours, fuel shortage, late fees, Maintenance damage estimates) + 4-stage sequential deposit approval (`Operations → Maintenance → Credit Control → GM`) + Finance GL reconciliation.
  - Clean A4 vector PDFs (`jsPDF`) for Quotations, Reservations, Rentals, Invoices, Lease Agreements, Handover/Return Certificates, Return-to-Service Certificates, Job Cards, Commission Schedules, Executive KPI Packs, Asset Disposal Certificates, and QR Sticker Sheets (with crisp wet-ink signature lines when unsigned).
- **Fleet, Heavy Equipment & 4-Tier Enterprise CMMS**:
  - Unified Digital Asset File for road vehicles and 8 heavy-equipment categories (excavators, bulldozers, wheel loaders, graders, compactors, tippers, forklifts, generators), engine-hour meters, and non-destructive Insurance/Roadworthy/Licence compliance renewals (`30 / 15 / 7`-day cadence).
  - External Dealer Warranty Lock + emergency override ratification, Idle Yard Preservation logs, multi-meter PM schedules (`km`, `hours`, `calendar`), Daily Pre-Start / Post-Shift checks with auto-safety holds, LOTO gate, Brand-New OEM Parts policy, Return-to-Service Certificates, and 4-tier Breakdown SLA + 48-hour 5-Why RCA.
- **Inventory, Procurement & Full Accounting**: Spare parts catalogue, Tyres & Batteries register, stock movements, purchase requisitions, purchase orders, supplier invoices (AP), credit notes, bank accounts & reconciliation, fixed assets with **4-stage Asset Disposal Governance** (`GM → COO → CEO → Board`), General Ledger, P&L / Balance Sheet / Cash Flow / VAT Return, and **Sales Commissions & Quarterly Bonus Engine** (cash-basis `10%/10%` third-party vs `3%/3%` company-owned, GHS 50k/100k caps, `+5%` bonus at `≥120%` target, GM approval & GL posting).
- **Executive Analytics, Telematics & QR/Barcode Tagging**:
  - Enterprise Maintenance KPI Scorecard (all 6 SOP targets, `80/20` workload mix, RAV % & Repair-vs-Replacement alerts, Hydraulic/24V Risk Watchlist, External Dealer Scorecards) and all 6 SOP Scheduled Reports with SMTP dispatch & PDF export.
  - Provider-agnostic **Live GPS & Telematics Command Center** (interactive Ghana corridor SVG geofence map, webhook simulator, geofence/fuel/overspeed/ECU alerts, automatic engine-hour PM sync, 1-click alert → CMMS Incident).
  - Scannable **QR & Code-128 Barcode Tags** + printable A4 Sticker Sheet PDFs on Digital Asset Files and OEM Spare Parts, paired with a global topbar **Scan QR** modal (USB/Bluetooth HID scanner, camera `BarcodeDetector`, and manual lookup).

See [Consolidated Backend Requirements (M17–M20)](documentation/BACKEND_REQUIREMENTS_M17_TO_M20.md) for the complete Laravel API contract, migrations, approval matrix, and GL postings, and [Design System](documentation/DESIGN_SYSTEM.md) for visual tokens.

---

## Quick Start: Full Seeded Live Demo (`npm run dev:demo`)

Run the entire M1–M20B ERP/CMMS locally with **zero backend or database setup**. This starts both the Next.js dev server (`http://localhost:3000`) and the in-memory seeded loopback Demo API (`http://127.0.0.1:4201`, auto-reloading via `node --watch`):

```powershell
cd apps/web
npm ci
npm run dev:demo
# (or: npm run dev:live-demo)
```

Open **`http://localhost:3000/login`** and sign in with any seeded role below (any password works, e.g. `demo1234`; for privileged roles requiring 2FA, enter TOTP code **`123456`**):

| Role | Email | Notes |
| :--- | :--- | :--- |
| System Administrator | `sysadmin@drivecore.demo` | Full access · 2FA (`123456`) |
| CEO | `ceo@drivecore.demo` | Executive, >GHS 100k credit, Disposal Stage 3 · 2FA |
| General Manager | `gm@drivecore.demo` | Discounts, Commissions, Settlement/Disposal · 2FA |
| COO | `coo@drivecore.demo` | Major repairs, Disposal Stage 2 · 2FA |
| Board Director | `board@drivecore.demo` | Disposal Stage 4 & Intl OEM approvals · 2FA |
| Finance Manager | `financemanager@drivecore.demo` | AR/AP/GL, Commissions, Fixed Assets, Settlements · 2FA |
| Credit Control Manager | `creditcontrol@drivecore.demo` | KYC clearance, credit holds, AR ageing · 2FA |
| Legal & Compliance | `legal@drivecore.demo` | >15% discounts & custom terms · 2FA |
| Internal Auditor | `auditor@drivecore.demo` | Read-only across all modules · 2FA |
| Operations Manager | `opsmanager@drivecore.demo` | Dispatch, Rentals, Inspections, GPS/Telematics |
| Commercial Manager | `commercial@drivecore.demo` | ≤5% discount approvals & quotations |
| Business Accounts Manager | `businessaccounts@drivecore.demo` | CRM Leads & Quotations |
| Maintenance Manager | `maintmanager@drivecore.demo` | CMMS Work Orders, Warranty Lock, LOTO, RTS, RCA |
| Maintenance Planner | `planner@drivecore.demo` | Multi-meter PM schedules & job cards |
| Mechanic / Technician | `mechanic@drivecore.demo` | Workshop execution & parts consumption |
| HSE Officer | `hse@drivecore.demo` | Safety, inspections & driver medical/HSE compliance |
| Storekeeper | `storekeeper@drivecore.demo` | OEM Spare Parts, Tyres & Batteries, stock movements |
| HR / Admin Manager | `hradmin@drivecore.demo` | Users, roles & driver credentials |
| Driver (Cleared) | `activedriver@drivecore.demo` | Assigned handovers & returns |
| Driver (Expired Medical) | `kwaku.driver@drivecore.demo` | Used to verify Phase 5 HSE handover block |

> Optional port overrides: `PORT=3001` (web) and `DRIVECORE_DEMO_API_PORT=4202` (demo API).  
> An isolated browser-only IndexedDB prototype is also available at `/demo/erp` (see [Demo Mode](documentation/DEMO_MODE.md)).

---

## Run Locally Against a Real Laravel Backend

Requires Node.js `>= 20.9.0` (verified on Node `24.x`).

```powershell
cd apps/web
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Configure `.env.local` (server-only — never prefix with `NEXT_PUBLIC_`):

| Variable | Required | Meaning |
| :--- | :---: | :--- |
| `DRIVECORE_API_ORIGIN` | Live mode | Fixed Laravel origin (no `/api` suffix). HTTPS except loopback dev. |
| `DRIVECORE_APP_ORIGIN` | Live mode | Exact browser-facing origin(s), comma-separated for multi-origin dev. |
| `DRIVECORE_SESSION_COOKIE_NAME` | Live mode | Exact Laravel `SESSION_COOKIE` name. |
| `DRIVECORE_API_TIMEOUT_MS` | Optional | `100`–`30000` ms (default `15000`). |
| `DRIVECORE_MODE` | Optional | Defaults to `live`. `demo` is honored only when `DRIVECORE_API_ORIGIN` is unset. |

The server proxy at `/api/backend/[...path]` enforces strict method/path/query allowlists, forwards only Laravel session & XSRF cookies, strips cookie `Domain`, sets `Path=/`, `SameSite=Lax`, and `HttpOnly`, and fails closed (`503`) if configuration is missing or invalid.

---

## Verification & Test Suites

From `apps/web`:

```powershell
npm run typecheck
npm run lint
npm run test:unit
npm run build
```

Run live Playwright E2E suites against the production build + seeded loopback fixture:

```powershell
$env:DRIVECORE_FIXTURE_PORT = "4202"
npx playwright test -c playwright.live.config.ts tests/live/milestone-20-executive-telematics-qr.spec.ts tests/live/milestone-19-operations-settlement.spec.ts tests/live/milestone-18-cmms.spec.ts tests/live/milestone-17-sop.spec.ts tests/live/live-demo-all-pages.spec.ts
```

Install Playwright browsers once if needed: `npx playwright install chromium`.

---

## Code Map

- `apps/web/src/app`: Next.js App Router pages & allowlisted `/api/backend/[...path]` Route Handler.
- `apps/web/src/features/auth`, `live`, `setup`: Session lifecycle, 2FA, company/branch shell, workspace topbar (including global Quick Scan).
- `apps/web/src/features/records`, `rentals`, `quotations`, `crm`, `documents`: Fleet/Heavy Equipment Digital Asset Files, Customers (KYC & Credit), Quotations, Dual-Path Rentals, Inspections, Phase 7 Settlements, Documents.
- `apps/web/src/features/maintenance`, `operations-srs`, `inventory`, `procurement`: 4-Tier CMMS, Multi-Meter PM, Daily Checks, Yard Preservation, OEM Parts, Tyres & Batteries, Requisitions & POs.
- `apps/web/src/features/finance`, `accounting`, `commissions`, `reports`: Invoices, AR/AP, GL, Banking, 4-Stage Fixed Asset Disposal, Sales Commissions & Quarterly Bonus, Executive Maintenance KPIs & Scheduled Reports.
- `apps/web/src/features/telematics`, `qr`, `pdf`: Live GPS & Geofence Command Center, QR/Barcode Tagging & Quick Scan, Styled A4 Vector PDF Builders.
- `apps/web/src/lib/api`, `src/lib/server`: Zod contracts (`contracts.ts`), safe error formatting, strict proxy (`backend-proxy.ts`), and seeded Demo API (`demo-api-core.mjs`).
- `apps/web/tests/unit`, `tests/live`: Unit contract/proxy/PDF tests and end-to-end Playwright suites.
- `documentation/`: Consolidated backend spec ([BACKEND_REQUIREMENTS_M17_TO_M20.md](documentation/BACKEND_REQUIREMENTS_M17_TO_M20.md)), design system, security, and demo docs.
