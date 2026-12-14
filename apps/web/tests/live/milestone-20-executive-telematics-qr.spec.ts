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

test.describe("Milestone 20 — Sales Commissions, Maintenance KPIs & Scheduled Reports, 4-Stage Asset Disposal, Live GPS Telematics & QR/Barcode Tagging", () => {
  test.beforeEach(async ({ request }) => {
    const reset = await request.post(`${fixtureUrl}/__test/reset`);
    expect(reset.ok()).toBe(true);
    const seed = await request.post(`${fixtureUrl}/__test/seed-demo`);
    expect(seed.ok()).toBe(true);
  });

  test("Sales Commissions: cash-basis 10%/10% third-party + 5% quarterly bonus, GM approval gate, GL posting & Certified Schedule PDF", async ({
    page,
  }) => {
    test.setTimeout(90_000);

    // 1. Finance opens Sales Commissions tab
    await signInDemo(
      page,
      "financemanager@drivecore.demo",
      "/companies/1/finance?tab=commissions&branch=all",
    );
    await expect(
      page.getByRole("heading", { name: /Sales Commissions & Quarterly Bonus/i }),
    ).toBeVisible();
    await expect(page.getByText("Abena Yeboah").first()).toBeVisible();

    // 2. Calculate Q4 commission run
    await page
      .getByRole("button", { name: /Calculate Commission Run/i })
      .click();
    await expect(page.getByText(/INV-00241/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/third.?party/i).first()).toBeVisible();
    await expect(page.getByText(/\+5%|Bonus/i).first()).toBeVisible();

    // 3. Submit for GM approval
    await page
      .getByRole("button", { name: /Submit for GM Approval/i })
      .click();
    await expect(page.getByText(/Pending GM Approval|pending approval/i).first()).toBeVisible({
      timeout: 10_000,
    });

    // 4. Verify premature GL finalization is blocked with 422 before GM approval
    const prematureStatus = await page.evaluate(async () => {
      const xsrf = document.cookie
        .split("; ")
        .find((c) => c.startsWith("XSRF-TOKEN="))
        ?.split("=")[1];
      const runsRes = await fetch("/api/backend/api/v1/commissions/runs?company_id=1");
      const runsJson = (await runsRes.json()) as { data: Array<{ id: number }> };
      const runId = runsJson.data[0]?.id;
      const res = await fetch(
        `/api/backend/api/v1/commissions/runs/${runId}/finalize`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-xsrf-token": decodeURIComponent(xsrf ?? ""),
          },
          body: JSON.stringify({}),
        },
      );
      return res.status;
    });
    expect(prematureStatus).toBe(422);

    // 5. GM approves the commission run directly from Sales Commissions (or Approvals)
    await signInDemo(
      page,
      "gm@drivecore.demo",
      "/companies/1/finance?tab=commissions&branch=all",
    );
    await page.getByRole("button", { name: /GM Approve Schedule/i }).click();
    await expect(page.getByText(/GM Approved/i).first()).toBeVisible({
      timeout: 10_000,
    });

    // 6. Finance finalizes & posts GL journal (Dr 5000 / Cr 2000) and downloads Certified Schedule PDF
    await signInDemo(
      page,
      "financemanager@drivecore.demo",
      "/companies/1/finance?tab=commissions&branch=all",
    );
    await page.getByRole("button", { name: /Finalize & Post GL/i }).click();
    await expect(page.getByText(/Finalized & GL Posted/i).first()).toBeVisible({
      timeout: 10_000,
    });

    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: /Certified Schedule PDF/i })
      .first()
      .click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/commission-schedule.*\.pdf$/i);
  });

  test("Maintenance KPI Scorecard, 6 Scheduled SOP Reports & 4-Stage Asset Disposal Governance (GM -> COO -> CEO -> Board)", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    // 1. Reports -> Maintenance KPIs
    await signInDemo(
      page,
      "financemanager@drivecore.demo",
      "/companies/1/reports?tab=maintenance_kpis&branch=all",
    );
    await expect(
      page.getByRole("heading", { name: /Enterprise Maintenance KPI Scorecard/i }),
    ).toBeVisible();
    await expect(page.getByText(/Fleet Physical Availability/i)).toBeVisible();
    await expect(page.getByText(/Preventive Maint Compliance/i)).toBeVisible();
    await expect(page.getByText(/Mean Time Between Failures/i)).toBeVisible();
    await expect(page.getByText(/Average Mean Time to Repair/i)).toBeVisible();
    await expect(page.getByText(/First-Pick Spares Availability/i)).toBeVisible();
    await expect(page.getByText(/90-Day Downtime Reduction/i)).toBeVisible();
    await expect(page.getByText(/GT-7742-22/i).first()).toBeVisible();

    const kpiPdfPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: /Download Executive KPI PDF/i })
      .click();
    const kpiPdf = await kpiPdfPromise;
    expect(kpiPdf.suggestedFilename()).toMatch(/maintenance-kpi-scorecard.*\.pdf$/i);

    // 2. Reports -> Scheduled Reports (all 6 SOP schedules)
    await page.getByRole("tab", { name: /Scheduled reports/i }).click();
    await expect(page.getByText(/Daily Handover Report/i)).toBeVisible();
    await expect(page.getByText(/Monthly Executive KPI Pack/i)).toBeVisible();
    await expect(page.getByText(/Quarterly Dealer & Strategic Review/i)).toBeVisible();

    await page
      .getByRole("button", { name: /Send Now/i })
      .first()
      .click();
    await expect(page.getByText(/dispatched|sent/i).first()).toBeVisible({
      timeout: 10_000,
    });

    // 3. Finance -> Fixed Assets: 4-Stage Asset Disposal Governance on FA-VEH-010 (#290, available vehicle)
    await page.goto("/companies/1/finance?tab=assets&branch=all");
    const assetRow = page.locator("tr").filter({ hasText: "FA-VEH-010" });
    await expect(assetRow).toBeVisible({ timeout: 10_000 });
    await assetRow.getByRole("button", { name: /Request disposal/i }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const reserveInput = dialog.getByLabel(/Reserve price/i);
    if (await reserveInput.isVisible()) {
      await reserveInput.fill("380000");
    }
    const buyerInput = dialog.getByLabel(/Buyer|Auction house/i);
    if (await buyerInput.isVisible()) {
      await buyerInput.fill("Accra Auto Auction House");
    }
    const reasonInput = dialog.getByLabel(/Reason|Justification/i);
    if (await reasonInput.isVisible()) {
      await reasonInput.fill("End of 3-year mining lease lifecycle");
    }
    await dialog
      .getByRole("button", { name: /Submit disposal request/i })
      .click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    // Verify premature disposal before Board approval returns 422
    const prematureDisposeStatus = await page.evaluate(async () => {
      const xsrf = document.cookie
        .split("; ")
        .find((c) => c.startsWith("XSRF-TOKEN="))
        ?.split("=")[1];
      const res = await fetch("/api/backend/api/v1/fixed-assets/290/dispose", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-xsrf-token": decodeURIComponent(xsrf ?? ""),
        },
        body: JSON.stringify({
          disposal_type: "sold",
          disposal_date: "2026-12-10",
          disposal_proceeds_minor: 41000000,
        }),
      });
      return res.status;
    });
    expect(prematureDisposeStatus).toBe(422);

    // Approve all 4 sequential stages: GM -> COO -> CEO -> Board Director
    for (const email of [
      "gm@drivecore.demo",
      "coo@drivecore.demo",
      "ceo@drivecore.demo",
      "board@drivecore.demo",
    ]) {
      await signInDemo(
        page,
        email,
        "/companies/1/operations?tab=approvals&branch=all",
      );
      const stageApprove = page
        .locator("article, li, tr")
        .filter({ hasText: /FA-VEH-010|disposal/i })
        .getByRole("button", { name: /^Approve$/i })
        .first();
      await expect(stageApprove).toBeVisible({ timeout: 10_000 });
      await stageApprove.click();
      const confirmDialog = page.getByRole("dialog");
      await expect(confirmDialog).toBeVisible();
      await confirmDialog
        .getByRole("button", { name: /Confirm approval/i })
        .click();
      await expect(confirmDialog).toBeHidden({ timeout: 10_000 });
    }

    // Finance executes final disposal & downloads Disposal Certificate PDF
    await signInDemo(
      page,
      "financemanager@drivecore.demo",
      "/companies/1/finance?tab=assets&branch=all",
    );
    const readyRow = page.locator("tr").filter({ hasText: "FA-VEH-010" });
    await readyRow.getByRole("button", { name: /Complete disposal|Finalize disposal|Record disposal/i }).click();
    const disposeDialog = page.getByRole("dialog");
    if (await disposeDialog.isVisible()) {
      await disposeDialog.getByLabel(/Proceeds/i).fill("720000");
      await disposeDialog
        .getByRole("button", { name: /Complete disposal|Confirm disposal|Record disposal/i })
        .click();
      await expect(disposeDialog).toBeHidden({ timeout: 10_000 });
    }
    await expect(readyRow.getByText(/disposed|sold/i).first()).toBeVisible({
      timeout: 10_000,
    });

    const certPdfPromise = page.waitForEvent("download");
    await readyRow.getByRole("button", { name: /Certificate/i }).click();
    const certPdf = await certPdfPromise;
    expect(certPdf.suggestedFilename()).toMatch(/disposal.*\.pdf$/i);
  });

  test("GPS & Telematics Command Center (Geofence, Simulator, ECU Alert -> CMMS Incident, Engine-Hour Sync) & QR/Barcode Quick Scan", async ({
    page,
  }) => {
    test.setTimeout(90_000);

    // 0. Ops Manager sees Live Fleet GPS Map on Main Dashboard (without SysAdmin Auto-Tick)
    await signInDemo(
      page,
      "opsmanager@drivecore.demo",
      "/companies/1/dashboard?branch=all",
    );
    await expect(
      page.getByRole("heading", { name: /Live Fleet GPS & Geofence Map/i }),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/TLT-352093081144010|CAT-VL-320D-016/i).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Auto-Tick GPS/i })).toHaveCount(0);

    // 1. Ops Manager clicks "Open GPS Command Center →" from Dashboard, creates geofence, and does NOT see SysAdmin Simulator
    await page.getByRole("link", { name: /Open GPS Command Center/i }).click();
    await expect(
      page.getByRole("heading", { name: /Live GPS & Telematics Command Center/i }),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("HE-CAT320-25").first()).toBeVisible();
    await expect(
      page.getByRole("region", { name: /SysAdmin Telemetry Simulator/i }),
    ).toHaveCount(0);

    await page.getByLabel(/Site \/ Corridor Name/i).fill("Obuasi Mining Zone");
    await page.getByLabel(/Radius \(km\)/i).fill("18");
    await page.getByRole("button", { name: /Save geofence/i }).click();
    await expect(page.getByText("Obuasi Mining Zone").first()).toBeVisible({
      timeout: 10_000,
    });

    // 2. SysAdmin signs in, verifies Dashboard Auto-Tick button, and runs Telemetry Simulator by GPS Device Code
    await signInDemo(
      page,
      "sysadmin@drivecore.demo",
      "/companies/1/dashboard?branch=all",
    );
    await expect(
      page.getByRole("button", { name: /Auto-Tick GPS/i }),
    ).toBeVisible({ timeout: 10_000 });

    await page.goto("/companies/1/operations?tab=telematics&branch=all");
    await expect(
      page.getByRole("region", { name: /SysAdmin Telemetry Simulator/i }),
    ).toBeVisible();

    // Verify large (>150 KB) handover JSON payload is accepted cleanly (regression for 70 KB demo-api socket drop)
    const largeHandoverStatus = await page.evaluate(async () => {
      const xsrf = document.cookie
        .split("; ")
        .find((c) => c.startsWith("XSRF-TOKEN="))
        ?.split("=")[1];
      const fakePhoto = `data:image/jpeg;base64,${"A".repeat(160_000)}`;
      const res = await fetch("/api/backend/api/v1/rentals/99999/handover", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-xsrf-token": decodeURIComponent(xsrf ?? ""),
        },
        body: JSON.stringify({
          odometer: 1000,
          photos: [{ slot: "front", data_url: fakePhoto }],
        }),
      });
      return res.status;
    });
    // 404 (rental not found) proves the 160 KB body was parsed cleanly instead of 503/413!
    expect(largeHandoverStatus).toBe(404);

    // Send Telemetry Ping by GPS Tracker Code CAT-VL-320D-016 (Asset #16 HE-CAT320-25) -> engine_hours=1265 & ECU fault
    await page.getByLabel(/GPS Tracker Code \/ IMEI/i).fill("CAT-VL-320D-016");
    await page.getByLabel(/Work Hours \(SMU\)/i).fill("1265");
    await page
      .getByRole("button", { name: /Send Telemetry Ping & Sync Meters/i })
      .click();
    await expect(page.getByText(/SPN 110/i).first()).toBeVisible({
      timeout: 10_000,
    });

    // Also sync Car #10 (GR-4421-24) odometer by GPS Device Code TLT-352093081144010
    await page.getByLabel(/GPS Tracker Code \/ IMEI/i).fill("TLT-352093081144010");
    await page.getByLabel(/Odometer \(km\)/i).fill("45500");
    await page.getByLabel(/ECU Fault Code/i).fill("");
    await page.getByLabel(/Simulate geofence exit breach/i).uncheck();
    await page
      .getByRole("button", { name: /Send Telemetry Ping & Sync Meters/i })
      .click();
    await expect(page.getByText(/45,500 km/i).first()).toBeVisible({
      timeout: 10_000,
    });

    // 3. Promote telemetry alert to CMMS Incident
    await page
      .getByRole("button", { name: /Create Incident/i })
      .first()
      .click();
    await expect(page.getByText(/Incident #/i).first()).toBeVisible({
      timeout: 10_000,
    });

    // 4. Open Vehicle #16 Digital Asset File -> verify isolated Accra GPS map, SysAdmin Ping Now, synced work hours, GPS device code & QR / Barcode Tag modal
    await page.goto("/companies/1/vehicles/16?branch=all");
    await expect(page.getByText("HE-CAT320-25").first()).toBeVisible();
    await expect(page.getByText("CAT-VL-320D-016").first()).toBeVisible();
    await expect(page.getByText(/1,265\s*hrs/i).first()).toBeVisible();
    const isolatedMapRegion = page.getByRole("region", {
      name: /Isolated Asset GPS and Telemetry/i,
    });
    await expect(isolatedMapRegion).toBeVisible();
    await expect(
      isolatedMapRegion.locator('image[href="/images/accra-gps-map.jpg"]'),
    ).toHaveCount(1);
    await isolatedMapRegion.getByRole("button", { name: /Ping Now/i }).click();
    await expect(
      isolatedMapRegion.getByText("1266.5 hrs", { exact: true }),
    ).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: /QR \/ Barcode Tag/i }).click();
    const tagDialog = page.getByRole("dialog");
    await expect(tagDialog).toBeVisible();
    await expect(tagDialog.getByText("DC-AST-1-16-HE-CAT320-25").first()).toBeVisible();

    const stickerPromise = page.waitForEvent("download");
    await tagDialog.getByRole("button", { name: /Download Sticker PDF/i }).click();
    const sticker = await stickerPromise;
    expect(sticker.suggestedFilename()).toMatch(/drivecore-tag.*\.pdf$/i);
    await page.keyboard.press("Escape");

    // 5. Use Topbar Quick Scan modal to resolve OEM Part SKU
    await page.getByRole("button", { name: /Scan QR or barcode/i }).click();
    const scanDialog = page.getByRole("dialog");
    await scanDialog.getByRole("textbox").fill("HYD-FLT-320D");
    await scanDialog.getByRole("button", { name: /^Resolve$/i }).click();
    await expect(scanDialog.getByText(/CAT 320D/i)).toBeVisible({
      timeout: 10_000,
    });
    await scanDialog.getByRole("button", { name: /Open Spare Part Record/i }).click();
    await expect(page).toHaveURL(/\/companies\/1\/inventory/);

    // 6. Verify Inventory -> Tyres & Batteries loads cleanly with zero contract errors (as Maintenance Mgr)
    await signInDemo(
      page,
      "maintmanager@drivecore.demo",
      "/companies/1/inventory?tab=components&branch=all",
    );
    await expect(page.getByText("VRT-HD-2025-1102")).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText("MCH-AT-2024-8841")).toBeVisible();
  });

  test("Dual-Path Lease Execution: uploading signed contract unlocks handover without digital e-signatures", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const tinyPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    );

    await signInDemo(
      page,
      "opsmanager@drivecore.demo",
      "/companies/1/rentals/601?branch=all",
    );
    await expect(page.getByText("Signature or Upload Required")).toBeVisible();

    // Upload a signed contract file instead of drawing digital e-signatures
    await page.getByLabel("Upload signed contract").setInputFiles({
      name: "signed-lease-601.png",
      mimeType: "image/png",
      buffer: tinyPng,
    });
    await expect(page.getByText("Signed Contract Uploaded")).toBeVisible({
      timeout: 10_000,
    });

    // Complete handover WITHOUT drawing a digital signature on the handover pad
    await page.getByRole("button", { name: "Complete handover" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Signed Contract Document Uploaded")).toBeVisible();
    const confirmOutside = dialog.getByLabel(
      /I confirm completing this handover outside/i,
    );
    if (await confirmOutside.isVisible()) {
      await confirmOutside.check();
    }
    await dialog.getByLabel("Handover odometer (km)").fill("28500");
    await dialog.getByLabel("Condition notes").fill("Handed over with wet-ink signed contract on file.");
    for (const label of [
      "Upload Front photo",
      "Upload Rear photo",
      "Upload Left side photo",
      "Upload Right side photo",
      "Upload Interior / Cab photo",
      "Upload Engine bay photo",
    ]) {
      await dialog.getByLabel(label).setInputFiles({
        name: `${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`,
        mimeType: "image/png",
        buffer: tinyPng,
      });
    }
    await dialog.getByRole("button", { name: "Confirm handover" }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });
    await expect(page.getByText(/Rental #601 handed over/i)).toBeVisible();
  });

  test("PR #16 Company Policy Settings: save Discount Approval Bands, Return Settlement Defaults & Operational Targets", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await signInDemo(
      page,
      "sysadmin@drivecore.demo",
      "/companies/1/users?tab=settings&section=policies&branch=all",
    );
    await expect(
      page.getByRole("heading", { name: /Discount Approval Bands/i }),
    ).toBeVisible();

    // Save Discount Approval Bands
    await page.getByRole("button", { name: /Save discount bands/i }).click();
    await expect(
      page.getByText(/Discount approval bands updated/i),
    ).toBeVisible({ timeout: 10_000 });

    // Update Return Settlement Defaults
    await page.getByLabel(/Daily km allowance/i).fill("300");
    await page
      .getByRole("button", { name: /Save settlement defaults/i })
      .click();
    await expect(
      page.getByText(/Return settlement default rates updated/i),
    ).toBeVisible({ timeout: 10_000 });

    // Update Operational Target
    await page.getByLabel(/Fleet availability/i).fill("88");
    await page
      .getByRole("button", { name: /Save operational targets/i })
      .click();
    await expect(
      page.getByText(/Operational & SLA targets updated/i),
    ).toBeVisible({ timeout: 10_000 });
  });
});
