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
    await page.getByLabel("Verification code").fill("123456");
    await page.getByRole("button", { name: /Verify & sign in/i }).click();
    await page.waitForURL(/\/companies/);
  }
  await page.goto(dest);
}

test.describe("Milestone 18 — Roadworthy/Licence Compliance Fixes, Heavy Equipment Digital Asset File & 4-Tier Enterprise CMMS", () => {
  test.beforeEach(async ({ request }) => {
    await request.post(`${fixtureUrl}/__test/reset`);
    await request.post(`${fixtureUrl}/__test/seed-demo`);
  });

  test("fixes Roadworthy, Licence & Insurance editing (even on rented assets), calendar Month/Year jump, and categorized certificate upload", async ({
    page,
  }) => {
    // Sign in as Operations Manager (non-finance role) to confirm zero 403 on compliance edits
    await signInDemo(
      page,
      "opsmanager@drivecore.demo",
      "/companies/1/vehicles/11?branch=all",
    );

    // Asset #11 (GE-9104-23) is currently RENTED; inline Compliance & Licensing editing still works
    await expect(
      page.getByText(/Insurance, Roadworthy, and Licence renewals remain editable/i),
    ).toBeVisible();
    await page.getByRole("tab", { name: /Compliance & Licensing/i }).click();
    await page.getByRole("button", { name: /Edit compliance/i }).click();

    const compDialog = page.getByRole("dialog", {
      name: /Edit statutory compliance/i,
    });
    await expect(compDialog.getByText("Roadworthy expiry")).toBeVisible();
    await expect(
      compDialog.getByText("Licence / registration expiry"),
    ).toBeVisible();

    // Open Roadworthy date picker, jump year via dropdown, and select a date
    await compDialog
      .getByRole("button", { name: "Roadworthy expiry", exact: true })
      .click();
    const calDialog = page.getByRole("dialog", { name: "Roadworthy expiry" });
    await calDialog.getByLabel("Calendar year").selectOption("2028");
    await calDialog.getByLabel("Calendar month").selectOption("5"); // June
    await calDialog.getByRole("button", { name: /Jun 15, 2028/i }).click();

    await compDialog
      .getByRole("button", { name: "Save compliance dates" })
      .click();
    await expect(
      page.getByText(/Updated statutory Insurance, Roadworthy, and Licence dates/i),
    ).toBeVisible();
    await expect(page.getByText("2028-06-15").first()).toBeVisible();

    // Upload a categorized Roadworthy Certificate directly from the Compliance tab
    await page.getByRole("button", { name: /Upload certificate/i }).click();
    const uploadDialog = page.getByRole("dialog", { name: /Upload document/i });
    await expect(
      uploadDialog.getByText("Compliance / document category"),
    ).toBeVisible();
    await uploadDialog
      .locator('input[type="file"]')
      .setInputFiles({
        name: "GE-9104-23-roadworthy-2028.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\n%%EOF"),
      });
    await uploadDialog.getByRole("button", { name: "Upload document" }).click();
    await expect(
      page.getByText(/GE-9104-23-roadworthy-2028\.pdf/),
    ).toBeVisible();

    // Also verify Vehicle Edit form shows visible labels on Insurance, Roadworthy & Licence fields
    await page.goto("/companies/1/vehicles/10/edit?branch=all");
    await expect(page.getByText("Insurance expiry (optional)")).toBeVisible();
    await expect(page.getByText("Roadworthy expiry (optional)")).toBeVisible();
    await expect(
      page.getByText("Licence / registration expiry (optional)"),
    ).toBeVisible();
  });

  test("renders Heavy Equipment Digital Asset File, Warranty Lock vs Emergency Override, and Yard Preservation logs", async ({
    page,
  }) => {
    // 1. Inspect seeded Heavy Equipment assets in Fleet directory
    await signInDemo(
      page,
      "maintmanager@drivecore.demo",
      "/companies/1/vehicles?branch=all",
    );
    await expect(page.getByText("HE-CAT320-25")).toBeVisible();
    await expect(page.getByText("1,245 hrs")).toBeVisible();
    await expect(page.getByText("Dealer Warranty").first()).toBeVisible();
    await expect(page.getByText("Warranty Expired").first()).toBeVisible();

    // 2. Open CAT 320D Excavator detail & check technical fields + Active Dealer Warranty Lock
    await page.goto("/companies/1/vehicles/16?branch=all");
    await expect(
      page.getByText("Digital Asset File · Heavy Equipment"),
    ).toBeVisible();
    await expect(page.getByText("CAT-C7.1-88412")).toBeVisible();
    await expect(page.getByText("Active Dealer Warranty Lock")).toBeVisible();
    await expect(page.getByText("Zonda Triton Motors")).toBeVisible();

    // 3. Open Perkins Generator (#17) with Expired Warranty & log Yard Preservation check
    await page.goto("/companies/1/vehicles/17?branch=all");
    await expect(
      page.getByText("Warranty Expired — Review for Internal Transition"),
    ).toBeVisible();
    await page.getByRole("tab", { name: /Yard Preservation/i }).click();
    await page.getByRole("button", { name: /Log yard preservation/i }).click();
    const yardDialog = page.getByRole("dialog", {
      name: /Log yard preservation/i,
    });
    await yardDialog
      .getByLabel(/Preservation notes/i)
      .fill("Quarterly canopy check & 20-min load bank run passed.");
    await yardDialog
      .getByRole("button", { name: "Save preservation log" })
      .click();
    await expect(
      page.getByText(/Yard preservation check logged for HE-GEN150-24/i),
    ).toBeVisible();
    await expect(
      page.getByText(/Quarterly canopy check & 20-min load bank run passed/i),
    ).toBeVisible();

    // 4. Verify Warranty Lock blocks Internal Workshop WO on active-warranty Excavator (#16) without justification,
    //    and succeeds when Maintenance Manager provides Emergency Override justification (flagged GM/COO Ratification)
    const origin = new URL(page.url()).origin;
    const xsrf = decodeURIComponent(
      (await page.context().cookies()).find((c) => c.name === "XSRF-TOKEN")
        ?.value ?? "",
    );
    const blockedRes = await page.request.post("/api/backend/api/v1/work-orders", {
      headers: { origin, "x-xsrf-token": xsrf },
      data: {
        company_id: 1,
        branch_id: 2,
        vehicle_id: 16,
        title: "Internal boom cylinder repair",
        due_at: new Date(Date.now() + 86400000).toISOString(),
        labour_cost_minor: 50000,
        maintenance_route: "internal_workshop",
      },
    });
    expect(blockedRes.status()).toBe(422);
    const blockedJson = await blockedRes.json();
    expect(JSON.stringify(blockedJson)).toContain("SOP Phase 1 Warranty Lock");

    const overrideRes = await page.request.post(
      "/api/backend/api/v1/work-orders",
      {
        headers: { origin, "x-xsrf-token": xsrf },
        data: {
          company_id: 1,
          branch_id: 2,
          vehicle_id: 16,
          title: "Emergency hydraulic hose burst containment",
          due_at: new Date(Date.now() + 86400000).toISOString(),
          labour_cost_minor: 50000,
          maintenance_route: "internal_workshop",
          warranty_override_reason:
            "Emergency environmental spill containment on mining haul road; dealer tech unavailable for 48h.",
        },
      },
    );
    expect(overrideRes.status()).toBe(201);
    const overrideJson = await overrideRes.json();
    expect(overrideJson.data.requires_ratification).toBe(true);
  });

  test("enforces Multi-Meter PM generation, Daily Pre-Start safety hold escalation, LOTO, Brand-New OEM parts, Return-to-Service Certificate & 48h 5-Why RCA", async ({
    page,
  }) => {
    await signInDemo(
      page,
      "maintmanager@drivecore.demo",
      "/companies/1/maintenance?branch=all",
    );
    await page.getByRole("tab", { name: "Preventive schedules" }).click();

    // 1. Multi-Meter PM Schedule (250h Hydraulic PM on Excavator #16) generates External Dealer PM WO
    await expect(
      page.getByText("250-Hour Hydraulic & 24V Electrical PM"),
    ).toBeVisible();
    const excRow = page.getByRole("row", { name: /HE-CAT320-25/ });
    await excRow.getByRole("button", { name: /Generate PM WO/i }).click();
    await expect(
      page.getByText(/routed to External Dealer \(Zonda Triton Motors\)/i),
    ).toBeVisible();

    // 2. Daily Pre-Start Check critical failure auto-opens Breakdown Incident + LOTO + Safety Hold on Generator #17
    await page.goto("/companies/1/vehicles/17?branch=all");
    await page.getByRole("tab", { name: /Daily Checks/i }).click();
    await page.getByRole("button", { name: /Log daily check/i }).click();
    const dailyDialog = page.getByRole("dialog", {
      name: /Log daily operator inspection/i,
    });
    // Fail critical item: Hydraulic / fuel leaks
    await dailyDialog
      .getByLabel(/No active hydraulic \/ fuel leaks/i)
      .uncheck();
    await expect(
      dailyDialog.getByText(/Critical safety defect detected/i),
    ).toBeVisible();
    await dailyDialog
      .getByLabel(/Site Supervisor digital sign-off/i)
      .fill("Ama Yeboah (Operations Mgr)");
    await dailyDialog
      .getByRole("button", { name: /Submit & trigger safety hold/i })
      .click();
    await expect(
      page.getByText(/Auto-opened Breakdown Incident #\d+ \(LOTO Required\)/i),
    ).toBeVisible();

    // 3. Brand-New OEM Parts Gate rejects used/refurbished parts (422)
    const origin = new URL(page.url()).origin;
    const xsrf = decodeURIComponent(
      (await page.context().cookies()).find((c) => c.name === "XSRF-TOKEN")
        ?.value ?? "",
    );
    const usedPartRes = await page.request.post("/api/backend/api/v1/parts", {
      headers: { origin, "x-xsrf-token": xsrf },
      data: {
        company_id: 1,
        branch_id: 2,
        sku: "USED-PUMP-99",
        name: "Refurbished Hydraulic Pump",
        part_condition: "refurbished",
        unit_cost_minor: 150000,
        min_stock: 1,
      },
    });
    expect(usedPartRes.status()).toBe(422);
    expect(JSON.stringify(await usedPartRes.json())).toContain(
      "prohibits used or refurbished",
    );

    // 4. Work Order Step 1 LOTO Gate & Step 7 Return-to-Service Certificate on a new Internal WO (#14 available SUV)
    const woRes = await page.request.post("/api/backend/api/v1/work-orders", {
      headers: { origin, "x-xsrf-token": xsrf },
      data: {
        company_id: 1,
        branch_id: 5,
        vehicle_id: 14,
        title: "Brake caliper & fluid flush",
        due_at: new Date(Date.now() + 86400000).toISOString(),
        labour_cost_minor: 40000,
        maintenance_route: "internal_workshop",
      },
    });
    expect(woRes.status()).toBe(201);
    const woId = (await woRes.json()).data.id;

    await page.goto(`/companies/1/maintenance/${woId}?branch=all`);
    await page.getByRole("button", { name: "Start work", exact: true }).click();
    const lotoDialog = page.getByRole("dialog", {
      name: /LOTO Isolation Verification/i,
    });
    // Attempting to start without LOTO checked / tag fails with 422 message
    await lotoDialog
      .getByRole("button", { name: /Verify LOTO & start work/i })
      .click();
    await expect(
      lotoDialog.getByRole("alert").getByText(/Confirm Lock-Out \/ Tag-Out/i),
    ).toBeVisible();

    await lotoDialog.getByRole("checkbox").check();
    await lotoDialog.getByLabel("LOTO Tag #").fill("LOTO-KUM-0901");
    await lotoDialog
      .getByRole("button", { name: /Verify LOTO & start work/i })
      .click();
    await expect(page.getByText(/LOTO LOTO-KUM-0901 verified/i)).toBeVisible();

    // Complete WO with Return-to-Service Certificate (distinct Planner & Manager sign-offs)
    await page
      .getByRole("button", { name: "Complete work order", exact: true })
      .click();
    const rtsDialog = page.getByRole("dialog", {
      name: /Return-to-Service Certificate/i,
    });
    await rtsDialog
      .getByRole("button", { name: "Confirm completion" })
      .click();
    await expect(
      page.getByText(/Return-to-Service Certificate issued/i),
    ).toBeVisible();
    await expect(page.getByText("Certified & Released")).toBeVisible();

    // 5. Breakdown Desk 4-Tier SLA & 48h 5-Why RCA closure gate on Tier 1 Incident #151
    await page.goto("/companies/1/maintenance?tab=incidents&branch=all");
    const tier1Row = page.getByRole("row", {
      name: /Sudden hydraulic brake pressure loss/i,
    });
    await expect(tier1Row).toContainText("Tier 1 Critical");
    await expect(tier1Row).toContainText("LOTO Required");
    await expect(tier1Row).toContainText("RCA Pending (48h)");

    // Closing Tier 1 incident before 5-Why RCA is blocked (422)
    await tier1Row.getByRole("button", { name: "Close incident" }).click();
    await expect(
      page.getByText(/Complete the mandatory 48-hour 5-Why Root Cause Analysis/i),
    ).toBeVisible();

    // Submit 5-Why RCA, then close incident cleanly
    await tier1Row.getByRole("button", { name: "5-Why RCA" }).click();
    const rcaDialog = page.getByRole("dialog", {
      name: /5-Why Root Cause Analysis/i,
    });
    await rcaDialog
      .getByLabel(/Why #1/i)
      .fill("Hydraulic brake pressure dropped suddenly on haul road.");
    await rcaDialog
      .getByLabel(/Why #2/i)
      .fill("High-pressure braided brake hose ruptured near front axle.");
    await rcaDialog
      .getByLabel(/Why #3/i)
      .fill("Abrasion chafing wore through outer steel braiding.");
    await rcaDialog
      .getByLabel(/Why #4/i)
      .fill("Securing P-clamp loosened during mining corrugation operation.");
    await rcaDialog
      .getByLabel(/Why #5/i)
      .fill("Hose routing clamp torque check was missing from 250h PM template.");
    await rcaDialog
      .getByLabel(/Corrective action taken/i)
      .fill("Installed Brand-New OEM brake hose kit and passed 200-bar test.");
    await rcaDialog
      .getByLabel(/Preventive action/i)
      .fill("Added hydraulic clamp torque & chafe-guard check to all 250h PMs.");
    await rcaDialog.getByRole("button", { name: "Save 5-Why RCA" }).click();
    await expect(
      page.getByText(/5-Why Root Cause Analysis completed for Incident #151/i),
    ).toBeVisible();

    await tier1Row.getByRole("button", { name: "Close incident" }).click();
    await expect(page.getByText(/Incident #151 closed/i)).toBeVisible();
  });
});
