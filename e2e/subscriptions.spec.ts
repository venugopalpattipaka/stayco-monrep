import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Host Subscription & Pricing End-to-End Suite", () => {
  test("public pricing page renders all 3 tiers with 0% commission and annual toggle", async ({ page }) => {
    await page.goto("/pricing");

    // Verify main headline and commission policy banner
    await expect(page.getByText("0% STAYCO BOOKING COMMISSION FOR ALL HOSTS")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Keep 100% of Your Revenue");

    // Check 60-day trial callout
    await expect(page.getByText("60-Day Free Trial", { exact: false }).first()).toBeVisible();

    // Verify monthly pricing by default
    await expect(page.getByText("₹999")).toBeVisible(); // Starter
    await expect(page.getByText("₹1,499")).toBeVisible(); // Growth
    await expect(page.getByText("₹2,299")).toBeVisible(); // Premium

    // Check maximum units per tier
    await expect(page.getByText("Up to 1 Unit").first()).toBeVisible();
    await expect(page.getByText("Up to 5 Units").first()).toBeVisible();
    await expect(page.getByText(/Up to (10|15) Units/).first()).toBeVisible();

    // Toggle to Annual billing
    const annualBtn = page.getByRole("button", { name: /Annual Billing/i });
    await annualBtn.click();

    // Verify annual prices with ~16% discount
    await expect(page.getByText("₹10,070")).toBeVisible(); // Starter annual
    await expect(page.getByText("₹15,110")).toBeVisible(); // Growth annual
    await expect(page.getByText("₹23,174")).toBeVisible(); // Premium annual
    await expect(page.getByText("Save ~16%")).toBeVisible();

    // Verify GST 18% disclosure
    await expect(page.getByText("GST (18%)", { exact: false }).first()).toBeVisible();

    // Verify Feature Comparison Table
    await expect(page.getByRole("heading", { level: 2, name: /Compare Plan Capabilities/i })).toBeVisible();
    await expect(page.getByText("StayCo Booking Commission").first()).toBeVisible();
  });

  test("unauthenticated host selecting a plan is routed to owner onboarding / signup", async ({ page }) => {
    await page.goto("/pricing");
    const trialButtons = page.getByRole("button", { name: /Start 60-Day Free Trial/i });
    await trialButtons.first().click();

    // Expect navigation to signup with owner role and plan params
    await expect(page).toHaveURL(/\/signup\?role=owner&plan=starter/);
  });

  test("host subscription page requires authentication and redirects guest", async ({ page }) => {
    await page.goto("/host/subscription");
    // Protected owner route redirects unauthenticated user to login
    await expect(page).toHaveURL(/\/login/);
  });

  test("admin subscriptions route requires staff authentication", async ({ page }) => {
    await page.goto("/admin/subscriptions");
    // Admin route redirects unauthenticated user
    await expect(page).toHaveURL(/\/login/);
  });

  test("admin trial queue route requires staff authentication", async ({ page }) => {
    await page.goto("/admin/trials");
    await expect(page).toHaveURL(/\/login/);
  });

  test("@a11y pricing page has no critical or serious accessibility violations", async ({ page }) => {
    await page.goto("/pricing");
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

