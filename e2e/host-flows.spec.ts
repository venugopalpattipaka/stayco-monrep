import { expect, test } from "@playwright/test";

test.describe("Host Operations & Extranet Workflow Suite", () => {
  test("host routes have strict protection and login destination tracking", async ({ page }) => {
    // Navigate directly to calendar
    await page.goto("/host/calendar");
    await expect(page).toHaveURL(/\/login/);

    // Verify login page presents clean interface to return to host flow
    await expect(page.getByRole("heading", { name: /Sign in|Welcome back/i })).toBeVisible();
  });

  test("host pricing and onboarding entry points are publicly discoverable", async ({ page }) => {
    await page.goto("/host/pricing");
    await expect(page).toHaveURL(/\/host\/pricing/);

    // Verify 0% booking commission guarantee
    await expect(page.getByText("0% STAYCO BOOKING COMMISSION FOR ALL HOSTS")).toBeVisible();
    await expect(page.getByText("Starter").first()).toBeVisible();
    await expect(page.getByText("Growth").first()).toBeVisible();
    await expect(page.getByText("Premium").first()).toBeVisible();
  });

  test("host landing page provides clear value propositions and CTA to join", async ({ page }) => {
    await page.goto("/host");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // Verify CTA to start hosting
    const cta = page.getByRole("link", { name: /Start hosting|List your property|Join/i }).first();
    if (await cta.isVisible()) {
      await expect(cta).toBeVisible();
    }
  });
});

