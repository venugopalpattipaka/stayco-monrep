import test from "node:test";
import assert from "node:assert/strict";

process.env.GCLOUD_PROJECT ||= "stayo-staging";
process.env.APP_BASE_URL ||= "https://stayo-staging.web.app";
import {
  brevoFailure,
  validateTestRecipient,
  assertEmailAdmin,
  AUTOMATIC_WORKFLOW_EMAILS_ENABLED,
  testEmailSchema,
  testMessage,
} from "../lib/email.js";
import { defaults } from "../lib/mailTemplates.js";

test("sample action accepts complete drafts only and disallows sender overrides", () => {
  const input = {
    recipient: "test@example.com",
    templateId: "payment_success",
    template: defaults.payment_success,
  };
  assert.equal(testEmailSchema.safeParse(input).success, true);
  assert.equal(testEmailSchema.safeParse({ ...input, sender: "other@example.com" }).success, false);
  assert.equal(testEmailSchema.safeParse({ ...input, templateId: "unknown" }).success, false);
  assert.equal(
    testEmailSchema.safeParse({ recipient: input.recipient, templateId: input.templateId }).success,
    false,
  );
  assert.equal(
    testEmailSchema.safeParse({
      ...input,
      template: { ...input.template, body: "Unsupported {{secret}}" },
    }).success,
    false,
  );
});

test("all template samples are marked fictional and allow unsaved paused drafts", () => {
  for (const [templateId, template] of Object.entries(defaults)) {
    const message = testMessage({
      recipient: "test@example.com",
      templateId,
      template: { ...template, enabled: false, heading: "Unsaved sample heading" },
    });
    assert.ok(message.subject.startsWith("[TEST] "));
    assert.ok(message.textContent.includes("fictional data"));
    assert.ok(message.htmlContent.includes("Unsaved sample heading"));
    assert.ok(!message.htmlContent.includes("{{"));
    assert.ok(message.htmlContent.includes('href="https://stayo-staging.web.app/login?redirect='));
  }
});

test("provider diagnostics use safe fixed text and preserve the actual HTTP status", () => {
  assert.match(brevoFailure(401, {}), /authentication failed/);
  assert.match(brevoFailure(400, { message: "sender is invalid" }), /Verify bookings/);
  assert.match(brevoFailure(401, { message: "unauthorized IP" }), /server IP/);
  assert.match(brevoFailure(403, {}), /denied sending access/);
  assert.match(brevoFailure(429, {}), /sending limit/);
  assert.equal(brevoFailure(400, { message: "secret-value" }).includes("secret-value"), false);
});

test("only active Admin roles can send", () => {
  for (const role of ["super_admin", "operations_admin"]) {
    assert.doesNotThrow(() => assertEmailAdmin(role, false));
    assert.throws(() => assertEmailAdmin(role, true), { code: "permission-denied" });
  }
  for (const role of [
    undefined,
    "guest",
    "owner",
    "support_agent",
    "finance_admin",
    "custom_admin",
  ])
    assert.throws(() => assertEmailAdmin(role, false), { code: "permission-denied" });
});

test("recipient allowlist fails closed and prevents payload overrides", () => {
  assert.throws(() => validateTestRecipient({ recipient: "test@example.com" }, ""), {
    code: "failed-precondition",
  });
  assert.throws(
    () => validateTestRecipient({ recipient: "other@example.com" }, "test@example.com"),
    { code: "permission-denied" },
  );
  assert.throws(
    () =>
      validateTestRecipient(
        { recipient: "test@example.com", subject: "override" },
        "test@example.com",
      ),
    { code: "invalid-argument" },
  );
  assert.throws(() => validateTestRecipient({ recipient: "invalid" }, "test@example.com"), {
    code: "invalid-argument",
  });
  assert.equal(
    validateTestRecipient({ recipient: " TEST@example.com " }, "test@example.com"),
    "test@example.com",
  );
});

test("automatic workflow emails remain disabled", () => {
  assert.equal(AUTOMATIC_WORKFLOW_EMAILS_ENABLED, false);
});
