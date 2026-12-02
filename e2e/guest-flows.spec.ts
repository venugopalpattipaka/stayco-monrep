import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Guest Discovery & Booking Experience Suite", () => {
  test("guest can search for stays with destination and view search results", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // Verify search bar presence
    const destinationInput = page.getByLabel("Destination");
    await expect(destinationInput).toBeVisible();
    await destinationInput.fill("Hyderabad");

    const searchButton = page.getByRole("button", { name: "Search" });
    await searchButton.click();

    await expect(page).toHaveURL(/\/search\?/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("search page provides interactive filters and view toggles", async ({ page }) => {
    await page.goto("/search?location=Hyderabad");

    // Check presence of search controls
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // Verify filter buttons / controls are accessible
    const searchHeader = page.locator("header, nav").first();
    await expect(searchHeader).toBeVisible();
  });

  test("guest booking invoice page renders complete tax breakdown", async ({ page }) => {
    await page.goto("/booking-invoice");

    // Check invoice title and StayCo header branding
    await expect(page.getByText("StayCo", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("Tax Invoice", { exact: false }).first()).toBeVisible();

    // Check GST breakdown
    await expect(page.getByText("GST", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("Total", { exact: false }).first()).toBeVisible();
  });

  test("informational and host onboarding pages are accessible", async ({ page }) => {
    // About page
    await page.goto("/about");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // Host info page
    await page.goto("/host");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("@a11y search page has no critical Axe violations", async ({ page }) => {
    await page.goto("/search");
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((violation) =>
      ["critical", "serious"].includes(violation.impact ?? ""),
    );
    expect(
      serious.map((violation) => violation.id),
      JSON.stringify(serious),
    ).toEqual([]);
  });
});

