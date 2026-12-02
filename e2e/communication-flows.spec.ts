import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Customer Support & Legal Policies Suite", () => {
  test("help and support center is publicly discoverable and accessible", async ({ page }) => {
    await page.goto("/help");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/Help|Support|Frequently Asked/i).first()).toBeVisible();
  });

  test("terms of service and privacy policy pages are accessible", async ({ page }) => {
    // Terms & Conditions
    await page.goto("/terms");
    await expect(page).toHaveURL(/\/terms-and-conditions/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // Privacy Policy
    await page.goto("/privacy");
    await expect(page).toHaveURL(/\/privacy-policies/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("cancellation policy page renders cancellation timelines", async ({ page }) => {
    await page.goto("/cancellation-policy");
    await expect(page).toHaveURL(/\/cancellation-policy/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/Cancellation Policy|Refund/i).first()).toBeVisible();
  });

  test("contact support page is accessible", async ({ page }) => {
    await page.goto("/contact");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("@a11y help page has no critical Axe violations", async ({ page }) => {
    await page.goto("/help");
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
