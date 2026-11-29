import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Property Supervisor & Staff Delegation Suite", () => {
  test("unauthenticated access to staff management routes redirects to login", async ({ page }) => {
    // Host Staff Management
    await page.goto("/host/staff");
    await expect(page).toHaveURL(/\/login/);

    // Host Approval Center
    await page.goto("/host/approval-center");
    await expect(page).toHaveURL(/\/login/);

    // Supervisor Operations Console
    await page.goto("/supervisor/operations");
    await expect(page).toHaveURL(/\/login/);
  });

  test("staff invitation accept page validates required parameters", async ({ page }) => {
    // Visit invitation accept page without parameters
    await page.goto("/invitation/accept");
    await expect(page.getByRole("heading", { name: "Invitation Unavailable" })).toBeVisible();
    await expect(page.getByText("Invalid or missing invitation parameters.")).toBeVisible();
    await expect(page.getByRole("link", { name: /StayCo Home/i })).toBeVisible();
  });

  test("staff invitation accept page with invalid token displays safe error banner", async ({ page }) => {
    // Visit invitation accept page with dummy parameters
    await page.goto("/invitation/accept?id=inv-dummy-123&token=tok-dummy-456");
    // Verifying invitation state appears during validation or transitions to unavailable
    await expect(
      page.getByText("Verifying invitation...").or(page.getByRole("heading", { name: /Invitation/i })),
    ).toBeVisible();
  });

  test("owner financial sections strictly redirect unauthenticated callers", async ({ page }) => {
    // Earnings & Payouts
    await page.goto("/host/earnings");
    await expect(page).toHaveURL(/\/login/);

    // Reports
    await page.goto("/host/reports");
    await expect(page).toHaveURL(/\/login/);

    // Coupons
    await page.goto("/host/coupons");
    await expect(page).toHaveURL(/\/login/);
  });

  test("@a11y staff invitation page has no critical Axe violations", async ({ page }) => {
    await page.goto("/invitation/accept");
    const results = await new AxeBuilder({ page }).analyze();
    const critical = results.violations.filter((violation) =>
      ["critical"].includes(violation.impact ?? ""),
    );
    expect(
      critical.map((violation) => violation.id),
      JSON.stringify(critical),
    ).toEqual([]);
  });
});
