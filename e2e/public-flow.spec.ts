import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("guest can navigate from home search to public results", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByLabel("Destination").fill("Udaipur");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/\/search\?/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("homepage serves StayCo favicon without 404 and validates invalid search dates inline", async ({
  page,
}) => {
  const failedSameOriginResponses: string[] = [];
  page.on("response", (response) => {
    const url = response.url();
    if (url.startsWith("http://127.0.0.1:4173") && response.status() >= 400) {
      failedSameOriginResponses.push(`${response.status()} ${url}`);
    }
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const iconHref = await page.locator('link[rel="icon"]').getAttribute("href");
  expect(iconHref).toBe("/brand/StayCo-no-tagline.svg");
  expect(failedSameOriginResponses).toEqual([]);

  const checkIn = page.locator("#stay-check-in");
  const checkOut = page.locator("#stay-check-out");
  await checkIn.fill("2027-10-15");
  await expect(checkOut).toHaveAttribute("min", "2027-10-16");

  await checkOut.fill("2027-10-12");
  await expect(page.getByRole("alert")).toContainText(/after check-in/i);
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).not.toHaveURL(/\/search\?/);
});

test("protected checkout does not reveal a false confirmation", async ({ page }) => {
  await page.goto("/checkout/udaipur-courtyard?checkIn=2027-06-10&checkOut=2027-06-12&guests=2");
  await expect(page.getByText("Sign in to continue")).toBeVisible();
  await expect(page.getByText("confirmed", { exact: false })).not.toBeVisible();
});

test("@a11y home page has no serious Axe violations", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((violation) =>
    ["critical", "serious"].includes(violation.impact ?? ""),
  );
  expect(
    serious.map((violation) => violation.id),
    JSON.stringify(serious),
  ).toEqual([]);
});
