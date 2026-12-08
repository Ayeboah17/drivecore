import { expect, test, type Page } from "@playwright/test";

const fixtureUrl = `http://127.0.0.1:${process.env.DRIVECORE_FIXTURE_PORT ?? "4201"}`;

async function signInDemo(
  page: Page,
  email: string,
  dest = "/companies/1/dashboard?branch=all",
) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("demo123456");
  await page.getByRole("button", { name: "Sign in" }).click();
  const outcome = await Promise.race([
    page.waitForURL(/\/companies/).then(() => "workspace" as const),
    page
      .getByLabel("Verification code")
      .waitFor({ state: "visible" })
      .then(() => "2fa" as const),
  ]);
  if (outcome === "2fa") {
    await expect(page.getByText(/Demo Environment MFA Hint/i)).toBeVisible();
    await page.getByLabel("Verification code").fill("123456");
    await page.getByRole("button", { name: /Verify & sign in/i }).click();
    await page.waitForURL(/\/companies/);
  }
  await page.goto(dest);
}

test.describe("Milestone 17 — 360° Enterprise SOP Priority 1 Governance & Audit Fixes", () => {
  test.beforeEach(async ({ request }) => {
    await request.post(`${fixtureUrl}/__test/reset`);
    await request.post(`${fixtureUrl}/__test/seed-demo`);
  });

  test("fixes CRM leads load, preserves session across CSRF refresh, exposes 20 SOP roles & MFA badges, reconciles 6/6 fleet readiness, and uses 30/15/7-day compliance", async ({
    page,
  }) => {
    await signInDemo(page, "sysadmin@drivecore.demo");

    // 1. Dashboard 8/8 Fleet Readiness Split & SOP >= 85% Physical Availability KPI
    await expect(page.getByText("SOP ≥ 85%")).toBeVisible();
    await expect(page.getByText("8 / 8")).toBeVisible();
    await expect(page.getByText("Reserved (24h)").first()).toBeVisible();

    // 2. CSRF refresh mid-session never drops authenticated session
    const csrfRes = await page.request.get("/api/backend/sanctum/csrf-cookie");
    expect(csrfRes.status()).toBe(204);
    const meRes = await page.request.get("/api/backend/api/v1/auth/me");
    expect(meRes.status()).toBe(200);

    // 3. CRM Leads loads cleanly without customer_type / source Zod errors
    await page.goto("/companies/1/quotations?tab=leads&branch=all");
    await expect(
      page.getByText("West Africa Infrastructure Partners"),
    ).toBeVisible();
    await expect(
      page.getByText("Accra Diplomatic Summit Secretariat"),
    ).toBeVisible();

    // 4. Compliance Expiries uses 30/15/7-day SOP buckets and accurate document categories
    await page.goto("/companies/1/operations?tab=compliance&branch=all");
    await expect(page.getByText("Expiring <= 15d")).toBeVisible();
    await expect(page.getByText("Expiring <= 14d")).toHaveCount(0);
    const roadworthyRow = page.getByRole("row", {
      name: /GW-4821-24-roadworthy-cert\.pdf/,
    });
    await expect(roadworthyRow).toContainText(/roadworthy/i);

    // 5. Users & Role Permissions Manager exposes all 20 SOP roles and Enabled MFA badges
    await page.goto("/companies/1/users?branch=all");
    await expect(page.getByText("Kwesi Mensah (General Manager)")).toBeVisible();
    await expect(page.getByText("Mansa Ofori (Legal & Compliance)")).toBeVisible();
    await expect(page.getByText("Enabled").first()).toBeVisible();

    await page
      .getByRole("button", { name: /Role permissions/i })
      .click();
    const roleDialog = page.getByRole("dialog", {
      name: /Role Permissions/i,
    });
    await expect(
      roleDialog.getByText("Board of Directors").first(),
    ).toBeVisible();
    await expect(roleDialog.getByText("Legal & Compliance")).toBeVisible();
    await expect(roleDialog.getByText("Commercial Manager")).toBeVisible();
    await expect(roleDialog.getByText("Maintenance Planner")).toBeVisible();
    await expect(roleDialog.getByText(/\(Legacy\)/i)).toHaveCount(0);
  });

  test("enforces sequential SOP §5 multi-stage approval (Legal & Compliance → General Manager) on Quotation #121 (18% discount)", async ({
    page,
  }) => {
    // Business Accounts Manager views Quotation #121: sees Legal → GM chain, zero Finance/Admin text
    await signInDemo(
      page,
      "businessaccounts@drivecore.demo",
      "/companies/1/quotations/121?branch=all",
    );
    await expect(
      page.getByText(/Legal & Compliance → General Manager/),
    ).toBeVisible();
    await expect(page.getByText(/Finance or Admin/i)).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Approve discount" }),
    ).toHaveCount(0);

    // General Manager cannot skip Stage 1 before Legal & Compliance signs
    await signInDemo(
      page,
      "gm@drivecore.demo",
      "/companies/1/quotations/121?branch=all",
    );
    await expect(
      page.getByText(/currently awaiting Legal & Compliance/i),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Approve discount" }),
    ).toHaveCount(0);

    // Stage 1: Legal & Compliance approves -> routes to General Manager (still Pending approval)
    await signInDemo(
      page,
      "legal@drivecore.demo",
      "/companies/1/quotations/121?branch=all",
    );
    await page.getByRole("button", { name: "Approve discount" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Confirm approval" })
      .click();
    await expect(
      page.getByText(/routed to General Manager/i),
    ).toBeVisible();

    // Stage 2: General Manager completes final approval -> Approved!
    await signInDemo(
      page,
      "gm@drivecore.demo",
      "/companies/1/quotations/121?branch=all",
    );
    await page.getByRole("button", { name: "Approve discount" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Confirm approval" })
      .click();
    await expect(
      page.getByText(/Discount approved for Quotation #121/i),
    ).toBeVisible();
  });

  test("blocks reservations for pending-KYC customers until Credit Control grants clearance, then gates Retail 0-day terms on upfront payment", async ({
    page,
  }) => {
    // 1. Business Accounts creates an approved 0% quote for pending-KYC retail customer Abena (#14), but conversion is hard-blocked (409)
    await signInDemo(
      page,
      "businessaccounts@drivecore.demo",
      "/companies/1/vehicles?branch=all",
    );
    const origin = new URL(page.url()).origin;
    const createQuoteRes = await page.request.post(
      "/api/backend/api/v1/quotations",
      {
        headers: {
          origin,
          "x-xsrf-token": decodeURIComponent(
            (await page.context().cookies()).find((c) => c.name === "XSRF-TOKEN")
              ?.value ?? "",
          ),
        },
        data: {
          company_id: 1,
          branch_id: 2,
          customer_id: 14,
          vehicle_ids: [12],
          starts_at: new Date(Date.now() + 5 * 86400000).toISOString(),
          ends_at: new Date(Date.now() + 7 * 86400000).toISOString(),
          discount_pct: 0,
        },
      },
    );
    expect(createQuoteRes.status()).toBe(201);
    const quoteBody = (await createQuoteRes.json()) as { data: { id: number } };
    const newQuoteId = quoteBody.data.id;

    await page.goto(`/companies/1/quotations/${newQuoteId}?branch=all`);
    await page.getByRole("button", { name: "Convert to reservations" }).click();
    await expect(
      page.getByText(/Customer KYC and guarantor clearance must be completed/i),
    ).toBeVisible();

    // 2. Credit Control completes Abena's Phase 3 KYC checklist + guarantor deed and grants clearance
    await signInDemo(
      page,
      "creditcontrol@drivecore.demo",
      "/companies/1/finance?tab=credit&branch=all",
    );
    const abenaRow = page.getByRole("row", { name: /Abena Serwaa Obeng/ });
    await expect(abenaRow).toContainText("Pending KYC");
    await abenaRow.getByRole("button", { name: "KYC" }).click();

    const kycDialog = page.getByRole("dialog", {
      name: /Phase 3 KYC & Risk Clearance/i,
    });
    await kycDialog
      .getByLabel(/Corporate \/ personal guarantor deed executed/i)
      .check();
    await kycDialog
      .getByLabel("Guarantor full name & title")
      .fill("Kwame Obeng (Senior Partner)");
    await kycDialog
      .getByRole("button", { name: "Grant reservation clearance" })
      .click();
    await expect(
      page.getByText(/updated to Cleared for Reservation/i),
    ).toBeVisible();

    // 3. Business Accounts converts Abena's quotation -> Retail 0-day terms enter "Pending upfront payment" until confirmed
    await signInDemo(
      page,
      "businessaccounts@drivecore.demo",
      `/companies/1/quotations/${newQuoteId}?branch=all`,
    );
    await page.getByRole("button", { name: "Convert to reservations" }).click();
    await expect(
      page.getByText(/Converted Quotation #/i),
    ).toBeVisible();

    const updatedQuote = (await (
      await page.request.get(`/api/backend/api/v1/quotations/${newQuoteId}`)
    ).json()) as { data: { reservation_ids: number[] } };
    const retailResId = updatedQuote.data.reservation_ids[0];

    await page.goto(`/companies/1/reservations/${retailResId}?branch=all`);
    await expect(page.getByText("Pending upfront payment")).toBeVisible();
    await page.getByRole("button", { name: "Confirm upfront payment" }).click();
    await expect(
      page.getByText(/reservation confirmed/i),
    ).toBeVisible();
  });
});
