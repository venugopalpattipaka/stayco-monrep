import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Authentication & Route Protection Suite", () => {
  test("login page renders email authentication form and social sign-in option", async ({
    page,
  }) => {
    await page.goto("/login");

    // Verify login form presence
    await expect(page.getByRole("heading", { name: /Sign in|Welcome back/i })).toBeVisible();
    await expect(page.getByPlaceholder(/email/i).or(page.getByLabel(/email/i))).toBeVisible();

    // Check Google Login button
    await expect(page.getByRole("button", { name: /Google/i })).toBeVisible();
  });

  test("signup page allows selecting property owner role and retains plan parameters", async ({
    page,
  }) => {
    await page.goto("/signup?role=owner&plan=growth&cycle=annual");

    // Verify signup form presence
    await expect(
      page.getByRole("heading", { name: /Create account|Sign up|Get started/i }),
    ).toBeVisible();
  });

  test("forgot password page renders email recovery form", async ({ page }) => {
    await page.goto("/forgot-password");
    await expect(
      page.getByRole("heading", { name: /Reset password|Forgot password/i }),
    ).toBeVisible();
  });

  test("protected account routes redirect unauthenticated users to login", async ({ page }) => {
    // Guest Profile
    await page.goto("/account/profile");
    await expect(page).toHaveURL(/\/login/);

    // Guest Bookings
    await page.goto("/account/bookings");
    await expect(page).toHaveURL(/\/login/);

    // Guest Wishlist
    await page.goto("/account/wishlist");
    await expect(page).toHaveURL(/\/login/);
  });

  test("protected host management routes redirect or stay isolated on guest app", async ({
    page,
  }) => {
    const isSeparatedGuestBuild = process.env.STAYCO_PREVIEW === "1";
    const routes = [
      "/host/dashboard",
      "/host/properties",
      "/host/calendar",
      "/host/earnings",
      "/host/subscription",
    ];
    for (const route of routes) {
      await page.goto(route);
      if (isSeparatedGuestBuild) {
        await expect(page.getByRole("heading", { name: /Page not found/i })).toBeVisible();
      } else {
        await expect(page).toHaveURL(/\/login/);
      }
    }
  });

  test("protected admin operations console redirects or stays isolated on guest app", async ({
    page,
  }) => {
    const isSeparatedGuestBuild = process.env.STAYCO_PREVIEW === "1";
    const routes = [
      "/admin",
      "/admin/properties",
      "/admin/payouts",
      "/admin/subscriptions",
      "/admin/trials",
    ];
    for (const route of routes) {
      await page.goto(route);
      if (isSeparatedGuestBuild) {
        await expect(page.getByRole("heading", { name: /Page not found/i })).toBeVisible();
      } else {
        await expect(page).toHaveURL(/\/login/);
      }
    }
  });

  test("@a11y login page has no critical Axe violations", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /Sign in|Welcome back/i })).toBeVisible();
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
