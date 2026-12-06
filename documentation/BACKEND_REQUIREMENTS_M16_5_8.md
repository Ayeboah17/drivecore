# DriveCore ERP — Backend Requirements (Milestone 16.5.8 — Follow-Up Fixes)

> **Scope:** Incremental fixes for `drivecore-backend` following PR #14 (`f02f39c`). Do not modify previously implemented M6–M16.5.6 contracts except as specified below.

---

## 1. Fix Invitation & Password-Reset Frontend URL (`APP_FRONTEND_URL`)

### Observed Bug
Emailed user invitations currently contain a link pointing to the backend VPS IP address:
```text
https://158.180.34.27/accept-invitation?token=...
```
Clicking this link hits the API server instead of the Next.js frontend and returns **`404 Not Found`**.

### Required Fix
1. In the production backend `.env`, set `APP_FRONTEND_URL` to the public Next.js frontend domain:
   ```dotenv
   APP_FRONTEND_URL=https://drivecore.innovize-tech.com
   ```
   *(Or the active Vercel frontend URL if different.)*
2. Run `php artisan config:clear` / `php artisan config:cache` and restart queue workers (`php artisan queue:restart`) so `AccountInvitation` and `CompanyPasswordReset` jobs pick up the updated `config('app.frontend_url')`.
3. **Frontend compatibility:** The frontend now supports **both** `/accept-invitation?token=...` and `/accept-invite?token=...`.

---

## 2. Allow Re-Inviting & Re-Adding Soft-Deleted Users (Resolve `409` on Deleted Emails)

### Observed Bug
After an administrator deletes a user via `DELETE /api/v1/users/{id}?company_id={companyId}`:
- Re-inviting the same email via `POST /api/v1/invitations` returns **`409 Conflict`**: *"This email belongs to a removed account. Contact a platform administrator."* (`InvitationController::store` line 68).
- Re-creating the user directly via `POST /api/v1/users` fails `unique:users,email` (`422`) because the soft-deleted row still occupies the unique email index.

### Required Behaviour (Preserving Audit Integrity)
Historical foreign-key references (`audit_events`, `invoices`, `rentals`, `work_orders`, `meetings`, `messages`) must remain intact while allowing an authorized admin to re-onboard a previously removed email:

1. **`POST /api/v1/invitations` (`InvitationController::store`):**
   - Remove the `409` hard-block for soft-deleted (`$user?->trashed()`) accounts when the caller holds whole-company `users.manage` (still enforce `RoleCatalog::canAssign($r, $d['role'])` so an HR/Admin Manager cannot invite a privileged role).
   - Still reject `422` if the user is **actively** a member of `company_id` or already has a pending unexpired invitation for `company_id`.
2. **`GET /api/v1/invitations/preview` (`InvitationController::preview`):**
   - Return `account_exists: false` when the matching user row is soft-deleted (`trashed()`), so the invitee sets a fresh name and password on acceptance.
3. **`POST /api/v1/invitations/accept` (`InvitationController::accept`):**
   - When the matching `User::withTrashed()` row is soft-deleted (`$user->trashed()`):
     - Validate `name` and new `password` (`confirmed`, `Password::min(10)->letters()->numbers()`).
     - Inside the DB transaction, call `$user->restore()`, update `name`, `password`, set `is_active = true`, `must_change_password = false`, clear any stale 2FA state (`two_factor_secret = null`, `two_factor_confirmed_at = null`, `two_factor_recovery_codes = null`), attach `company_id` / `branch_id`, and sync role to `$i->role`.
     - Write audit event `user.restored` alongside `invitation.accepted`.
4. **`POST /api/v1/users` (`UserController::store`):**
   - If `User::withTrashed()->where('email', $email)->first()` exists and is **soft-deleted** (`trashed()`):
     - Restore the user inside the DB transaction (`$user->restore()`), update `name`, `password`, set `is_active = true`, `must_change_password = true`, clear stale 2FA columns, attach `company_id` / `branch_id`, sync `$data['role']`, and log `user.restored`.
   - If an **active (non-trashed)** user already has that email, continue rejecting with `422` (`unique:users,email`).

---

## 3. Company Currency in `UserResource` & `PATCH /api/v1/companies/{id}/settings`

### Observed Bug
1. `UserResource` currently omits `currency` from `user.companies[]`, so newly added non-admin users receive an empty currency string and fall back to a default instead of the company's actual currency.
2. `CompanySettingsController::update` (`PATCH /api/v1/companies/{id}/settings`) does not accept `currency`, so administrators cannot switch the company's currency (`GHC`, `USD`, `EUR`) in Settings.

### Required Fix
1. **`app/Http/Resources/UserResource.php`:**
   - Include `'currency' => $c->currency` in each object returned under `companies[]`.
2. **`app/Http/Controllers/Api/V1/CompanySettingsController.php` (`update`):**
   - Add `'currency' => ['sometimes', Rule::in(['GHC', 'USD', 'EUR'])]` to the validation rules and persist it to `companies.currency` (audit-logged via existing `company.settings_updated`).
3. **Default Currency:** Use `GHC` as the default currency for newly seeded/created Ghana companies when not explicitly provided.

---

## 4. Required Feature Tests (`tests/Feature/MilestoneSixteenFiveEightTest.php`)
1. `AccountInvitation` notification generates a link starting with `config('app.frontend_url') . '/accept-invitation?token='` (never an IP/API host).
2. Deleting a user via `DELETE /api/v1/users/{id}?company_id=...` and then re-inviting that email via `POST /api/v1/invitations` succeeds (`201`), `preview` returns `account_exists: false`, and `accept` restores the user cleanly while keeping prior `audit_events` linked to the same `user_id`.
3. Deleting a user and re-creating them directly via `POST /api/v1/users` restores & reactivates the account cleanly (`201`) while still rejecting active duplicate emails (`422`).
4. `GET /api/v1/auth/me` includes `currency` on every item in `data.companies[]`, and `PATCH /api/v1/companies/{id}/settings` updates `currency` for `GHC | USD | EUR` (`422` for unsupported codes).
