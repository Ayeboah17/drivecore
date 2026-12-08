import { expect, test } from "@playwright/test";

const fixtureUrl = `http://127.0.0.1:${process.env.DRIVECORE_FIXTURE_PORT ?? "4201"}`;

test("live-demo loads every module and tab with zero contract mismatches or 404/502 errors", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  await request.post(`${fixtureUrl}/__test/reset`);
  await request.post(`${fixtureUrl}/__test/seed-demo`);

  await page.goto("/login");
  await expect(page.locator('a[href="/demo/erp"]')).toHaveCount(0);
  await page.getByLabel("Email").fill("sysadmin@drivecore.demo");
  await page.getByLabel("Password").fill("demo123456");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Verification code").fill("123456");
  await page.getByRole("button", { name: /Verify & sign in/i }).click();
  await page.waitForURL(/\/companies/);

  const badResponses: string[] = [];
  page.on("response", (res) => {
    if (res.url().includes("/api/backend/") && res.status() >= 400) {
      badResponses.push(`${res.status()} ${res.url()}`);
    }
  });

  const routes = [
    "/companies/1/dashboard?branch=all",
    "/companies/1/operations?branch=all",
    "/companies/1/operations?tab=compliance&branch=all",
    "/companies/1/operations?tab=approvals&branch=all",
    "/companies/1/operations?tab=incidents&branch=all",
    "/companies/1/vehicles?branch=all",
    "/companies/1/customers?branch=all",
    "/companies/1/rentals?branch=all",
    "/companies/1/quotations?branch=all",
    "/companies/1/quotations?tab=leads&branch=all",
    "/companies/1/maintenance?branch=all",
    "/companies/1/inventory?branch=all",
    "/companies/1/finance?tab=invoices&branch=all",
    "/companies/1/finance?tab=payments&branch=all",
    "/companies/1/finance?tab=credit&branch=all",
    "/companies/1/finance?tab=ap&branch=all",
    "/companies/1/finance?tab=banking&branch=all",
    "/companies/1/finance?tab=assets&branch=all",
    "/companies/1/finance?tab=gl&branch=all",
    "/companies/1/procurement?branch=all",
    "/companies/1/reports?tab=financial&branch=all",
    "/companies/1/reports?tab=fleet&branch=all",
    "/companies/1/reports?tab=audit&branch=all",
    "/companies/1/users?branch=all",
    "/companies/1/users?tab=invitations&branch=all",
    "/companies/1/users?tab=settings&branch=all",
  ];

  const contractFailures: string[] = [];
  for (const route of routes) {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.waitForTimeout(250);
    const bodyText = await page.locator("main").innerText().catch(() => "");
    if (
      /does not match the supported contract|(Approvals|Inventory|Work orders|Trial balance|Fleet report|Audit trail|Invitations|Compliance|Purchase orders|Suppliers|Invoices|Payments|Expenses|Credit|Rentals|Quotations|Vehicles|Customers) unavailable/i.test(
        bodyText,
      )
    ) {
      const snippet = bodyText
        .split("\n")
        .filter((l) => /does not match|unavailable/i.test(l))
        .slice(0, 3)
        .join(" | ");
      contractFailures.push(`${route} => ${snippet}`);
    }
  }

  expect(badResponses, `HTTP >=400 responses:\n${badResponses.join("\n")}`).toEqual([]);
  expect(
    contractFailures,
    `Contract/unavailable banners:\n${contractFailures.join("\n")}`,
  ).toEqual([]);
});
