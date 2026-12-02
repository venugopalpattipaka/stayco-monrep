import { expect, test } from "@playwright/test";

test.describe("Host Calendar & Bookings Workflow Suite", () => {
  test("host calendar and bookings routes are strictly protected by authentication", async ({ page }) => {
    // Host Bookings
    await page.goto("/host/bookings");
    await expect(page).toHaveURL(/\/login/);

    // Host Calendar
    await page.goto("/host/calendar");
    await expect(page).toHaveURL(/\/login/);

    // Host Properties List
    await page.goto("/host/properties");
    await expect(page).toHaveURL(/\/login/);
  });

  test("new property creation wizard route is protected", async ({ page }) => {
    await page.goto("/host/properties/new");
    await expect(page).toHaveURL(/\/login/);
  });

  test("guest booking details and account history routes are protected", async ({ page }) => {
    // Guest Bookings
    await page.goto("/account/bookings");
    await expect(page).toHaveURL(/\/login/);

    // Guest Profile
    await page.goto("/account/profile");
    await expect(page).toHaveURL(/\/login/);

    // Guest Wishlist
    await page.goto("/account/wishlist");
    await expect(page).toHaveURL(/\/login/);
  });

  test("property editor route for specific property is protected", async ({ page }) => {
    await page.goto("/host/properties/sample-property-id/edit");
    await expect(page).toHaveURL(/\/login/);
  });
});
