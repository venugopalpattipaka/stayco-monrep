import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  allowedAppOrigins,
  appSite,
  assertEmailDeliveryAllowed,
  emailDeliveryBlocked,
  emailSite,
  isAllowedAppOrigin,
} from "../src/environmentSafety";
import { defaults, emailActionUrl, renderTemplate } from "../src/mailTemplates";

afterEach(() => vi.unstubAllEnvs());
beforeEach(() => vi.stubEnv("APP_BASE_URL", "https://stayo-staging.web.app"));
describe("staging delivery isolation", () => {
  it("blocks staging even if a switch incorrectly requests delivery", () => {
    vi.stubEnv("GCLOUD_PROJECT", "stayo-staging");
    vi.stubEnv("EMAIL_DELIVERY_DISABLED", "false");
    expect(emailDeliveryBlocked()).toBe(true);
    expect(() => assertEmailDeliveryAllowed()).toThrow("disabled");
    expect(emailSite()).toBe("https://stayo-staging.web.app");
    expect(emailActionUrl("welcome_guest")).toContain("https://stayo-staging.web.app/login?");
    expect(
      renderTemplate(defaults.welcome_guest, {}, emailActionUrl("welcome_guest")).htmlContent,
    ).not.toContain("stayoweb");
  });
  it("honors an explicit kill switch in any environment", () => {
    vi.stubEnv("GCLOUD_PROJECT", "demo-test");
    vi.stubEnv("EMAIL_DELIVERY_DISABLED", "true");
    expect(() => assertEmailDeliveryAllowed()).toThrow("disabled");
  });
  it.each([
    "",
    "https://wrong.example",
    "https://stayo-staging.web.app.evil.example",
    "http://stayo-staging.web.app",
  ])("rejects a mismatched staging origin: %s", (url) => {
    vi.stubEnv("GCLOUD_PROJECT", "stayo-staging");
    vi.stubEnv("APP_BASE_URL", url);
    expect(() => emailSite()).toThrow("Staging APP_BASE_URL");
  });
  it("blocks delivery with missing or malformed project identity", () => {
    vi.stubEnv("GCLOUD_PROJECT", "");
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "");
    vi.stubEnv("FIREBASE_CONFIG", "bad-json");
    vi.stubEnv("EMAIL_DELIVERY_DISABLED", "false");
    expect(() => assertEmailDeliveryAllowed()).toThrow("disabled");
  });
  it("allows live delivery when explicit override or configured Brevo key with disabled=false is set", () => {
    vi.stubEnv("GCLOUD_PROJECT", "stayo-staging");
    vi.stubEnv("EMAIL_DELIVERY_DISABLED", "false");
    vi.stubEnv("ALLOW_LIVE_EMAIL_DELIVERY", "true");
    expect(emailDeliveryBlocked()).toBe(false);
    expect(() => assertEmailDeliveryAllowed()).not.toThrow();

    vi.stubEnv("ALLOW_LIVE_EMAIL_DELIVERY", "");
    vi.stubEnv("BREVO_API_KEY", "xkeysib-test");
    expect(emailDeliveryBlocked()).toBe(false);
    expect(() => assertEmailDeliveryAllowed()).not.toThrow();
  });
  it("blocks admin tests before authentication or provider access", async () => {
    vi.stubEnv("GCLOUD_PROJECT", "stayo-staging");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    try {
      const { sendAdminTestEmail } = await import("../src/email");
      await expect(sendAdminTestEmail.run({ data: {} })).rejects.toThrow(
        "Email delivery is disabled",
      );
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });
  it("routes multi-domain email actions to configured app origins and rejects untrusted origins", () => {
    vi.stubEnv("GCLOUD_PROJECT", "stayco-37344");
    vi.stubEnv("APP_BASE_URL", "https://stayco.app");
    vi.stubEnv("GUEST_APP_URL", "https://stayco.app");
    vi.stubEnv("HOST_APP_URL", "https://host.stayco.app");
    vi.stubEnv("ADMIN_APP_URL", "https://admin.stayco.app");
    vi.stubEnv("SUPPORT_APP_URL", "https://support.stayco.app");

    expect(appSite("guest")).toBe("https://stayco.app");
    expect(appSite("host")).toBe("https://host.stayco.app");
    expect(appSite("admin")).toBe("https://admin.stayco.app");
    expect(appSite("support")).toBe("https://support.stayco.app");
    expect(isAllowedAppOrigin("https://host.stayco.app")).toBe(true);
    expect(isAllowedAppOrigin("https://evil.stayco.app")).toBe(false);
    expect(allowedAppOrigins().has("https://www.stayco.app")).toBe(true);

    const hostUrl = emailActionUrl("booking_request", "b1", true);
    const adminUrl = emailActionUrl("admin_property_submission", "p1");
    const supportUrl = emailActionUrl("admin_support_query", "t1");
    const guestUrl = emailActionUrl("booking_confirmed", "b1", false);

    expect(hostUrl).toMatch(/^https:\/\/host\.stayco\.app\/login\?/);
    expect(adminUrl).toMatch(/^https:\/\/admin\.stayco\.app\/login\?/);
    expect(supportUrl).toMatch(/^https:\/\/support\.stayco\.app\/login\?/);
    expect(guestUrl).toMatch(/^https:\/\/stayco\.app\/login\?/);

    expect(() => renderTemplate(defaults.booking_request, {}, hostUrl)).not.toThrow();
    expect(() => renderTemplate(defaults.admin_support_query, {}, supportUrl)).not.toThrow();
    expect(() =>
      renderTemplate(defaults.booking_confirmed, {}, "https://evil.example/login"),
    ).toThrow("Invalid email destination");
  });
});
