import { expect, test } from "@playwright/test";

test.describe("Admin Governance & Operational Control Suite", () => {
  test("unauthenticated access to admin dashboard redirects to login", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login/);
  });

  test("admin subscriptions portfolio is protected by staff permissions", async ({ page }) => {
    await page.goto("/admin/subscriptions");
    await expect(page).toHaveURL(/\/login/);
  });

  test("admin trial governance queue is protected by staff permissions", async ({ page }) => {
    await page.goto("/admin/trials");
    await expect(page).toHaveURL(/\/login/);
  });

  test("admin payouts and commission audit is protected", async ({ page }) => {
    await page.goto("/admin/payouts");
    await expect(page).toHaveURL(/\/login/);
  });
});

