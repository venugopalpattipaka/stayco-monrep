import test from "node:test";
import assert from "node:assert/strict";

process.env.GCLOUD_PROJECT ||= "stayo-staging";
process.env.APP_BASE_URL ||= "https://stayo-staging.web.app";
import { defaults, emailActionUrl, renderTemplate, templateSchema } from "../lib/mailTemplates.js";

test("email CTAs sign in then open the right Guest or Host destination", () => {
  const destination = (...args) => new URL(emailActionUrl(...args)).searchParams.get("redirect");
  assert.equal(destination("welcome_guest"), "/account/profile");
  assert.equal(destination("welcome_host"), "/host/dashboard");
  assert.equal(destination("booking_request"), "/host/bookings");
  assert.equal(destination("payment_success"), "/account/bookings");
  assert.equal(destination("booking_confirmed", "booking123"), "/booking/booking123");
  assert.equal(destination("booking_confirmed", "booking123", true), "/host/bookings");
  for (const type of Object.keys(defaults))
    assert.equal(new URL(emailActionUrl(type)).pathname, "/login");
});
import { bookingEmailTypes } from "../lib/workflowEmails.js";

test("all seventeen templates validate and render without executable guest content", () => {
  assert.equal(Object.keys(defaults).length, 17);
  for (const template of Object.values(defaults)) {
    assert.equal(templateSchema.safeParse(template).success, true);
    const rendered = renderTemplate(
      template,
      { name: "<script>alert(1)</script>", property: "<img src=x onerror=alert(1)>" },
      "https://stayo-staging.web.app/booking/example",
    );
    assert.ok(!rendered.htmlContent.includes("<script>"));
    assert.ok(!rendered.htmlContent.includes("<img src=x"));
    assert.ok(rendered.htmlContent.includes("#1b2e4b"));
  }
});
test("templates reject unknown variables, subject headers and unsafe links", () => {
  assert.equal(
    templateSchema.safeParse({ ...defaults.welcome_guest, body: "Hello {{password}}" }).success,
    false,
  );
  assert.equal(
    templateSchema.safeParse({ ...defaults.welcome_guest, subject: "Hi\r\nBcc: other@example.com" })
      .success,
    false,
  );
  assert.throws(() => renderTemplate(defaults.welcome_guest, {}, "https://evil.example/"));
});
test("booking transitions select intended notices and no duplicate on unrelated writes", () => {
  assert.deepEqual(bookingEmailTypes(undefined, "requested"), [
    "booking_request",
    "booking_pending",
  ]);
  assert.deepEqual(bookingEmailTypes("requested", "payment_processing"), [
    "booking_pending",
    "payment_pending",
  ]);
  assert.deepEqual(bookingEmailTypes("payment_processing", "confirmed"), ["booking_confirmed"]);
  assert.deepEqual(bookingEmailTypes("confirmed", "confirmed"), []);
  assert.deepEqual(bookingEmailTypes("confirmed", "cancelled"), ["booking_cancelled"]);
  assert.deepEqual(bookingEmailTypes("confirmed", "completed"), []);
});
