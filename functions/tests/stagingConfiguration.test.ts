import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

describe("staging secret scopes", () => {
  beforeAll(() => {
    vi.stubEnv("GCLOUD_PROJECT", "stayo-staging");
    vi.stubEnv("APP_BASE_URL", "https://stayo-staging.web.app");
    vi.stubEnv("EMAIL_DELIVERY_DISABLED", "true");
  });
  afterAll(() => vi.unstubAllEnvs());
  it("binds payment secrets only to six payment functions and removes Brevo bindings", async () => {
    const functions = await import("../src/index");
    const payment = new Set([
      "createBooking",
      "decideBookingRequest",
      "verifyBookingPayment",
      "startBookingPayment",
      "razorpayWebhook",
      "individualBooking",
      "processIndividualRefunds",
      "subscriptionCheckout",
      "verifySubscriptionPayment",
      "cancelHostSubscription",
      "razorpaySubscriptionWebhook",
    ]);
    let count = 0;
    for (const [name, fn] of Object.entries(functions)) {
      if (typeof fn !== "function" || !("__endpoint" in fn)) continue;
      count++;
      const endpoint = fn.__endpoint as { secretEnvironmentVariables?: { key: string }[] };
      const keys = (endpoint.secretEnvironmentVariables ?? []).map((s) => s.key).sort();
      const notificationSecrets = ["AISENSY_API_KEY", "BREVO_API_KEY"];
      const expectedSecrets: Record<string, string[]> = {
        requestEmailOtp: ["BREVO_API_KEY"],
        requestMobileOtp: ["AISENSY_API_KEY"],
        mediaUpload: ["R2_ACCESS_KEY_ID", "R2_ACCOUNT_ID", "R2_SECRET_ACCESS_KEY"],
        adminOperation: ["R2_ACCESS_KEY_ID", "R2_ACCOUNT_ID", "R2_SECRET_ACCESS_KEY"],
        deliverNotificationOutboxJob: notificationSecrets,
        deliverNotificationTask: notificationSecrets,
        sendTestWhatsAppNotification: notificationSecrets,
        sendTestEmailNotification: notificationSecrets,
        queueBookingEmails: notificationSecrets,
        invitePropertyStaff: notificationSecrets,
      };
      expect(keys, name).toEqual(
        payment.has(name)
          ? [
              "RAZORPAY_KEY_ID",
              "RAZORPAY_KEY_SECRET",
              ...(name === "razorpayWebhook" || name === "razorpaySubscriptionWebhook"
                ? ["RAZORPAY_WEBHOOK_SECRET"]
                : []),
              ...(name === "individualBooking" ||
              name === "verifyBookingPayment" ||
              name === "razorpayWebhook"
                ? notificationSecrets
                : []),
            ].sort()
          : (expectedSecrets[name] ?? []).sort(),
      );
    }
    for (const name of [
      "assignPropertyRecordId",
      "assignOwnerRecordId",
      "assignBookingReference",
      "assignGuestRecordId",
      "ownerUnitBookingControl",
      "unitDetails",
      "subscriptionCheckout",
      "verifySubscriptionPayment",
      "cancelHostSubscription",
      "subscriptionAdminOperation",
      "razorpaySubscriptionWebhook",
      "subscriptionTrialRemindersJob",
      "resolveAuthorizedSession",
      "createAuthHandoff",
      "exchangeAuthHandoff",
      "signOutSession",
      "deliverNotificationTask",
      "requestMobileOtp",
      "verifyMobileOtp",
    ]) {
      expect(functions).toHaveProperty(name);
    }
    expect(count).toBe(71);
  }, 30000);
});

// This suite is explicitly selected with the isolated, staging-only dotenv copy.
describe.skipIf(!process.env.STAYCO_STAGING_CONFIG_DIR)("staging configuration files", () => {
  const load = (name: string) =>
    Object.fromEntries(
      readFileSync(`${process.env.STAYCO_STAGING_CONFIG_DIR}/${name}`, "utf8")
        .split(/\r?\n/)
        .filter((l) => /^\w+=/.test(l))
        .map((l) => {
          const split = l.indexOf("=");
          return [l.slice(0, split), l.slice(split + 1).replace(/^(["'])(.*)\1$/, "$2")];
        }),
    );
  it("uses staging Storage, Auth and site configuration", () => {
    const env = load("web.env");
    expect(env.VITE_FIREBASE_PROJECT_ID === "stayo-staging").toBe(true);
    expect(env.VITE_FIREBASE_STORAGE_BUCKET === "stayo-staging.firebasestorage.app").toBe(true);
    expect(env.VITE_FIREBASE_AUTH_DOMAIN === "stayo-staging.firebaseapp.com").toBe(true);
    expect(env.VITE_PUBLIC_SITE_URL?.replace(/\/$/, "") === "https://stayo-staging.web.app").toBe(
      true,
    );
    expect(Object.keys(env).some((k) => /SECRET|BREVO|PRIVATE/.test(k))).toBe(false);
  });
  it("uses synthetic identities, disabled email and no dotenv payment credentials", () => {
    const env = load("functions.env");
    expect(env.SUPER_ADMIN_EMAIL === "staging-admin@example.invalid").toBe(true);
    expect(env.BREVO_TEST_RECIPIENT === "staging-mail@example.invalid").toBe(true);
    expect(env.EMAIL_DELIVERY_DISABLED === "true").toBe(true);
    expect(env.APP_BASE_URL === "https://stayo-staging.web.app").toBe(true);
    expect(Object.keys(env).some((k) => k.startsWith("RAZORPAY") || k === "BREVO_API_KEY")).toBe(
      false,
    );
  });
});
