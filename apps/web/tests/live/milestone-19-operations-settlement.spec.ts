import { expect, test, type Locator, type Page } from "@playwright/test";

const fixtureUrl = `http://127.0.0.1:${process.env.DRIVECORE_FIXTURE_PORT ?? "4201"}`;

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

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

async function drawSignature(page: Page, canvas: Locator) {
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Signature canvas has no bounding box");
  await page.mouse.move(box.x + 24, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 24, box.y + box.height / 2, {
    steps: 6,
  });
  await page.mouse.up();
}

async function uploadSixPhotos(dialog: Locator) {
  const slots = [
    "Upload Front photo",
    "Upload Rear photo",
    "Upload Left side photo",
    "Upload Right side photo",
    "Upload Interior / Cab photo",
    "Upload Engine bay photo",
  ];
  for (const label of slots) {
    await dialog.getByLabel(label).setInputFiles({
      name: `${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`,
      mimeType: "image/png",
      buffer: TINY_PNG,
    });
  }
}

test.describe("Milestone 19 — Phase 4/5 E-Signatures, Driver HSE Gate, 11-Point Geotagged Inspections, Phase 7 Return Settlement & Printable SOP Certificates", () => {
  test.beforeEach(async ({ request }) => {
    await request.post(`${fixtureUrl}/__test/reset`);
    await request.post(`${fixtureUrl}/__test/seed-demo`);
  });

  test("enforces Lease Agreement e-signatures, Driver HR/Medical/HSE clearance, 11-point critical safety & 6-slot photo gates, and renders Lease + Handover Certificates", async ({
    page,
  }) => {
    // 1. Open draft Rental #601 (unsigned contract) as Operations Manager
    await signInDemo(
      page,
      "opsmanager@drivecore.demo",
      "/companies/1/rentals/601?branch=all",
    );
    await expect(page.getByText("Awaiting Signatures")).toBeVisible();

    // Attempt handover while contract is unsigned -> server returns 422 block
    await page.getByRole("button", { name: "Complete handover" }).click();
    const handoverDialog = page.getByRole("dialog", {
      name: /Pre-dispatch 11-point handover inspection/i,
    });
    const confirmOutside = handoverDialog.getByLabel(
      /I confirm completing this handover outside/i,
    );
    if (await confirmOutside.isVisible()) {
      await confirmOutside.check();
    }
    await handoverDialog
      .getByLabel("Handover odometer (km)")
      .fill("28500");
    await handoverDialog
      .getByLabel("Condition notes")
      .fill("Attempting handover before lease signatures.");
    await handoverDialog
      .getByRole("button", { name: "Confirm handover" })
      .click();
    await expect(handoverDialog.getByRole("alert")).toContainText(
      /Both Customer and Guarantor e-signatures are required/i,
    );
    await handoverDialog.getByRole("button", { name: "Cancel" }).click();

    // 2. Sign Lease Agreement (Customer + Guarantor digital signatures)
    await page.getByRole("button", { name: "Sign Lease Agreement" }).click();
    const signDialog = page.getByRole("dialog", {
      name: /Sign Lease Agreement/i,
    });
    await signDialog
      .getByLabel("Customer signatory full name")
      .fill("Daniel Obeng (GoldFields)");
    await drawSignature(
      page,
      signDialog.getByLabel("Customer lease digital signature"),
    );
    await signDialog
      .getByLabel("Guarantor full name")
      .fill("Kwame Boateng (Executive Guarantor)");
    await drawSignature(
      page,
      signDialog.getByLabel("Guarantor lease digital signature"),
    );
    await signDialog
      .getByRole("button", { name: "Save lease signatures" })
      .click();
    await expect(page.getByText("Customer & Guarantor Signed")).toBeVisible();

    // 3. Assign Driver #20 (Kwaku Mensah — Expired Medical Clearance) and verify 422 Driver HSE block
    const origin = new URL(page.url()).origin;
    const xsrf = decodeURIComponent(
      (await page.context().cookies()).find((c) => c.name === "XSRF-TOKEN")
        ?.value ?? "",
    );
    const assignRes = await page.request.post(
      "/api/backend/api/v1/rentals/601/assign-driver",
      {
        headers: { origin, "x-xsrf-token": xsrf },
        data: { driver_user_id: 20 },
      },
    );
    expect(assignRes.status()).toBe(200);
    await page.reload();
    await expect(page.getByText("Dispatch Blocked")).toBeVisible();
    await expect(
      page.getByText(/Driver medical clearance expired/i),
    ).toBeVisible();

    // Verify handover is hard-blocked (422) while driver medical clearance is expired
    await page.getByRole("button", { name: "Complete handover" }).click();
    const blockedDriverDialog = page.getByRole("dialog", {
      name: /Pre-dispatch 11-point handover inspection/i,
    });
    if (
      await blockedDriverDialog
        .getByLabel(/I confirm completing this handover outside/i)
        .isVisible()
    ) {
      await blockedDriverDialog
        .getByLabel(/I confirm completing this handover outside/i)
        .check();
    }
    await blockedDriverDialog.getByLabel("Handover odometer (km)").fill("28500");
    await blockedDriverDialog
      .getByLabel("Condition notes")
      .fill("Blocked driver test");
    await blockedDriverDialog
      .getByRole("button", { name: "Confirm handover" })
      .click();
    await expect(blockedDriverDialog.getByRole("alert")).toContainText(
      /medical clearance expired/i,
    );
    await blockedDriverDialog.getByRole("button", { name: "Cancel" }).click();

    // 4. Sign in as HSE Officer and renew Kwaku Mensah's annual medical clearance
    await signInDemo(
      page,
      "hse@drivecore.demo",
      "/companies/1/users?branch=all",
    );
    const kwakuRow = page.getByRole("row", { name: /Kwaku Mensah/i });
    await expect(kwakuRow.getByText("HSE Expired")).toBeVisible();
    await kwakuRow.getByRole("button", { name: "HSE clearance" }).click();
    const hseDialog = page.getByRole("dialog", {
      name: /Driver HSE clearance/i,
    });
    await hseDialog.getByLabel("Medical clearance expiry").fill("2028-06-30");
    await hseDialog.getByRole("button", { name: "Save HSE clearance" }).click();
    await expect(kwakuRow.getByText("HSE Cleared")).toBeVisible();

    // 5. Return as Operations Manager -> verify Critical Safety 422 block, 6-Photo 422 block, then complete valid handover
    await signInDemo(
      page,
      "opsmanager@drivecore.demo",
      "/companies/1/rentals/601?branch=all",
    );
    await expect(page.getByText("HSE Cleared")).toBeVisible();

    await page.getByRole("button", { name: "Complete handover" }).click();
    const dialog = page.getByRole("dialog", {
      name: /Pre-dispatch 11-point handover inspection/i,
    });
    if (
      await dialog
        .getByLabel(/I confirm completing this handover outside/i)
        .isVisible()
    ) {
      await dialog
        .getByLabel(/I confirm completing this handover outside/i)
        .check();
    }
    await dialog.getByLabel("Handover odometer (km)").fill("28500");
    await dialog.getByLabel("Condition notes").fill("Full 11-point pre-dispatch check.");

    // Uncheck critical safety item (Brakes) -> 422 block
    await dialog.getByLabel(/Service & parking brakes/i).uncheck();
    await dialog.getByRole("button", { name: "Confirm handover" }).click();
    await expect(dialog.getByRole("alert")).toContainText(
      /critical pre-dispatch safety checks failed: Service & parking brakes/i,
    );

    // Re-check brakes -> submit without 6 photos -> 422 photos block
    await dialog.getByLabel(/Service & parking brakes/i).check();
    await dialog.getByRole("button", { name: "Confirm handover" }).click();
    await expect(dialog.getByRole("alert")).toContainText(
      /All 6 timestamped inspection photo slots are required/i,
    );

    // Upload all 6 geotagged photos + Customer handover signature -> succeeds!
    await uploadSixPhotos(dialog);
    await expect(dialog.getByText(/Photo Evidence \(6\/6\)/i)).toBeVisible();
    await dialog
      .getByLabel("Customer signatory name (required)")
      .fill("Daniel Obeng");
    await drawSignature(
      page,
      dialog.getByLabel("Customer handover digital signature (required)"),
    );
    await dialog.getByRole("button", { name: "Confirm handover" }).click();

    await expect(page.getByText("Rental #601 handed over.")).toBeVisible();
    await expect(page.getByText("Active", { exact: true }).first()).toBeVisible();

    // 5b. Verify Dispatch Context displays clickable Vehicle shortcut & saved e-signature thumbnails
    const dispatchContext = page.getByRole("region", {
      name: "Dispatch context",
    });
    await expect(
      dispatchContext.getByRole("link", { name: /Open asset file/i }),
    ).toHaveAttribute("href", /\/companies\/1\/vehicles\/10\?/);
    await expect(
      dispatchContext.getByAltText("Saved customer lease signature"),
    ).toBeVisible();
    await expect(
      dispatchContext.getByAltText("Saved guarantor lease signature"),
    ).toBeVisible();
    await expect(
      dispatchContext.getByAltText("Saved handover customer signature"),
    ).toBeVisible();

    // 5c. Verify standard Export PDF modal shows Executed Digital Signatures and downloads styled vector PDF
    await page.getByRole("button", { name: "Export PDF" }).click();
    const exportPdfModal = page.getByRole("dialog", {
      name: /Rental agreement #601/i,
    });
    await expect(
      exportPdfModal.getByText("Executed Digital Signatures"),
    ).toBeVisible();
    await expect(
      exportPdfModal.getByAltText(/Lessee \/ Customer Lease Signature/i),
    ).toBeVisible();
    const [stdDownload] = await Promise.all([
      page.waitForEvent("download"),
      exportPdfModal.getByRole("button", { name: "Download PDF" }).click(),
    ]);
    expect(stdDownload.suggestedFilename()).toBe("drivecore-rental-601.pdf");
    await exportPdfModal.getByRole("button", { name: "Close" }).click();

    // 6. Verify printable Lease Agreement & Handover Certificate templates + styled PDF download
    await page.getByRole("button", { name: "Lease Agreement" }).click();
    const leaseModal = page.getByRole("dialog", {
      name: /Equipment Lease Agreement — Rental #601/i,
    });
    await expect(leaseModal.getByText("Daniel Obeng (GoldFields)")).toBeVisible();
    await expect(
      leaseModal.getByText("Kwame Boateng (Executive Guarantor)"),
    ).toBeVisible();
    const [leaseDownload] = await Promise.all([
      page.waitForEvent("download"),
      leaseModal.getByRole("button", { name: "Download PDF" }).click(),
    ]);
    expect(leaseDownload.suggestedFilename()).toBe(
      "drivecore-lease_agreement-rental-601.pdf",
    );
    await leaseModal.getByRole("button", { name: "Close" }).click();

    await page.getByRole("button", { name: "Handover Certificate" }).click();
    const handoverCertModal = page.getByRole("dialog", {
      name: /Asset Handover Certificate — Rental #601/i,
    });
    await expect(
      handoverCertModal.getByText(/11-Point SOP Technical Checklist/i),
    ).toBeVisible();
    await expect(
      handoverCertModal.getByText(/Geotagged & Timestamped Photo Manifest \(6\/6\)/i),
    ).toBeVisible();
    const [handoverDownload] = await Promise.all([
      page.waitForEvent("download"),
      handoverCertModal.getByRole("button", { name: "Download PDF" }).click(),
    ]);
    expect(handoverDownload.suggestedFilename()).toBe(
      "drivecore-handover_certificate-rental-601.pdf",
    );
  });

  test("automates Phase 7 Return Variance Engine, enforces 4-stage multi-departmental deposit approval before Finance GL posting, and prints Return/RTS/Job-Card templates", async ({
    page,
  }) => {
    // 1. Return active Rental #600 with excess mileage + 50% fuel shortage + 6 photos + Customer return e-signature
    await signInDemo(
      page,
      "opsmanager@drivecore.demo",
      "/companies/1/rentals/600?branch=all",
    );
    await page.getByRole("button", { name: "Record return" }).click();
    const retDialog = page.getByRole("dialog", {
      name: /Return 11-point technical inspection/i,
    });
    if (
      await retDialog
        .getByLabel(/I confirm completing this return outside/i)
        .isVisible()
    ) {
      await retDialog
        .getByLabel(/I confirm completing this return outside/i)
        .check();
    }
    await retDialog.getByLabel("Return odometer (km)").fill("66000");
    await retDialog.getByLabel("Fuel level").click();
    await page.getByRole("option", { name: "Fuel: 50% (1/2)" }).click();
    await uploadSixPhotos(retDialog);
    await retDialog
      .getByLabel("Customer signatory name (required)")
      .fill("Grace Yeboah");
    await drawSignature(
      page,
      retDialog.getByLabel("Customer return digital signature (required)"),
    );
    await retDialog
      .getByLabel("Condition notes")
      .fill("Returned at half tank with rear bumper scuff.");
    await retDialog.getByRole("button", { name: "Confirm return" }).click();

    await expect(page.getByText("Rental #600 returned.")).toBeVisible();
    const settlementSection = page.getByRole("region", {
      name: /Phase 7 Return Variance and Deposit Settlement/i,
    });
    await expect(settlementSection).toBeVisible();
    await expect(settlementSection.getByText(/50% shortage/i)).toBeVisible();
    await expect(settlementSection.getByText(/excess 950 km/i)).toBeVisible();

    // 2. Maintenance Manager enters damage repair estimate (GHS 500.00)
    await signInDemo(
      page,
      "maintmanager@drivecore.demo",
      "/companies/1/rentals/600?branch=all",
    );
    const maintSettlement = page.getByRole("region", {
      name: /Phase 7 Return Variance and Deposit Settlement/i,
    });
    await maintSettlement.getByLabel(/Repair estimate/i).fill("500.00");
    await maintSettlement
      .getByLabel(/Workshop assessment notes/i)
      .fill("Rear bumper respray and bracket replacement");
    await maintSettlement
      .getByRole("button", { name: "Save repair estimate" })
      .click();
    await expect(
      page.getByText("Return damage repair estimate updated."),
    ).toBeVisible();

    // 3. Finance Manager submits for 4-stage approval and confirms premature finalization is hard-blocked (422)
    await signInDemo(
      page,
      "financemanager@drivecore.demo",
      "/companies/1/rentals/600?branch=all",
    );
    const finSettlement = page.getByRole("region", {
      name: /Phase 7 Return Variance and Deposit Settlement/i,
    });
    await finSettlement
      .getByRole("button", { name: "Submit for 4-Stage Approval" })
      .click();
    await expect(
      finSettlement.getByText("Pending 4-Stage Approval"),
    ).toBeVisible();

    await finSettlement
      .getByRole("button", { name: "Finalize Settlement & Post GL" })
      .click();
    await expect(finSettlement.getByRole("alert")).toContainText(
      /until all 4 departmental approvals/i,
    );

    // 4. Sequential 4-Stage Departmental Approvals (4 distinct roles)
    const stages = [
      ["opsmanager@drivecore.demo", "Approve Stage 1"],
      ["maintmanager@drivecore.demo", "Approve Stage 2"],
      ["creditcontrol@drivecore.demo", "Approve Stage 3"],
      ["gm@drivecore.demo", "Approve Stage 4"],
    ] as const;
    for (const [email, buttonLabel] of stages) {
      await signInDemo(page, email, "/companies/1/rentals/600?branch=all");
      const panel = page.getByRole("region", {
        name: /Phase 7 Return Variance and Deposit Settlement/i,
      });
      await panel.getByRole("button", { name: buttonLabel }).click();
      await expect(page.getByRole("status").first()).toContainText(
        /Approved stage/i,
      );
    }

    // 5. Finance Manager finalizes approved settlement & posts balanced GL entry
    await signInDemo(
      page,
      "financemanager@drivecore.demo",
      "/companies/1/rentals/600?branch=all",
    );
    const readySettlement = page.getByRole("region", {
      name: /Phase 7 Return Variance and Deposit Settlement/i,
    });
    await expect(
      readySettlement.getByText("GM Approved — Ready for Finance"),
    ).toBeVisible();
    await readySettlement
      .getByRole("button", { name: "Finalize Settlement & Post GL" })
      .click();
    await expect(
      readySettlement.getByText("Finalized & GL Posted"),
    ).toBeVisible();
    await expect(
      readySettlement.getByText(/Dr 2200 \/ Dr 1100 \/ Cr 4000 \/ Cr 1000/i),
    ).toBeVisible();

    // 6. Verify printable Return Certificate on Rental #600
    await page.getByRole("button", { name: "Return Certificate" }).click();
    await expect(
      page.getByRole("dialog", {
        name: /Asset Return Certificate — Rental #600/i,
      }),
    ).toBeVisible();
    await page
      .getByRole("dialog", { name: /Asset Return Certificate — Rental #600/i })
      .getByRole("button", { name: "Close" })
      .click();

    // 7. Verify printable Workshop Job Card & Return-to-Service Certificate + Asset shortcut on completed Work Order #141
    await signInDemo(
      page,
      "maintmanager@drivecore.demo",
      "/companies/1/maintenance/141?branch=all",
    );
    await expect(
      page.getByRole("link", { name: /Open asset file/i }),
    ).toHaveAttribute("href", /\/companies\/1\/vehicles\/10\?/);
    await page.getByRole("button", { name: "Workshop Job Card" }).click();
    const jobCardModal = page.getByRole("dialog", {
      name: /Workshop Maintenance Job Card — WO #141/i,
    });
    await expect(jobCardModal.getByText(/LOTO-ACC-0141/i)).toBeVisible();
    await jobCardModal.getByRole("button", { name: "Close" }).click();

    await page.getByRole("button", { name: "RTS Certificate" }).click();
    const rtsModal = page.getByRole("dialog", {
      name: /Return-to-Service Certificate — WO #141/i,
    });
    await expect(
      rtsModal.getByText(/Hydraulic Pressure Test/i),
    ).toBeVisible();
    await expect(
      rtsModal.getByText(/Sena Agyeman \(Maintenance Planner\)/i),
    ).toBeVisible();
    await expect(
      rtsModal.getByText(/Kwabena Yeboah \(Maintenance Mgr\)/i),
    ).toBeVisible();
  });
});
