import test from "node:test";
import assert from "node:assert/strict";
import { reportRange, validTicketTransition, adminWorkspace } from "../lib/adminWorkspace.js";
import { shouldNotifyRequester, adminCanReceive, adminAlertType } from "../lib/workflowEmails.js";

test("India-time report boundaries cover day, leap month, quarter and year", () => {
  for (const [period, date, start, end] of [
    ["daily", "2026-09-16", "2026-09-15T18:30:00.000Z", "2026-09-16T18:30:00.000Z"],
    ["monthly", "2024-02-18", "2024-01-31T18:30:00.000Z", "2024-02-29T18:30:00.000Z"],
    ["quarterly", "2026-12-31", "2026-09-30T18:30:00.000Z", "2026-12-31T18:30:00.000Z"],
    ["yearly", "2026-09-16", "2025-12-31T18:30:00.000Z", "2026-12-31T18:30:00.000Z"],
  ]) {
    const result = reportRange(period, date);
    assert.equal(new Date(result.start).toISOString(), start);
    assert.equal(new Date(result.end).toISOString(), end);
  }
  assert.throws(() => reportRange("daily", "2026-02-30"));
});
test("tickets require resolution before closure and support reopening", () => {
  assert.equal(validTicketTransition("open", "closed"), false);
  assert.equal(validTicketTransition("open", "resolved"), true);
  assert.equal(validTicketTransition("resolved", "closed"), true);
  assert.equal(validTicketTransition("closed", "open"), true);
  assert.equal(validTicketTransition("open", "invented"), false);
});
test("internal notes and public contact creation do not email requesters", () => {
  const before = {
    status: "open",
    email: "requester@example.com",
    updatedBy: "staff",
    publicReply: "We are reviewing your request.",
  };
  assert.equal(shouldNotifyRequester(before, { ...before, note: "Private note" }), false);
  assert.equal(
    shouldNotifyRequester(undefined, { status: "open", email: "requester@example.com" }),
    false,
  );
  assert.equal(
    shouldNotifyRequester(before, { ...before, publicReply: "We have an update." }),
    true,
  );
  assert.equal(shouldNotifyRequester(before, { ...before, status: "resolved" }), true);
});
test("administrative alerts restrict finance messages and disabled accounts", () => {
  assert.equal(adminCanReceive("admin_refund_request", "operations_admin", false), false);
  assert.equal(adminCanReceive("admin_refund_request", "super_admin", false), true);
  assert.equal(adminCanReceive("admin_support_query", "guest", false), false);
  assert.equal(adminCanReceive("admin_support_query", "super_admin", true), false);
  assert.equal(adminAlertType("supportCases", "open", "open"), null);
});
test("workspace rejects unauthenticated requests before accessing data", async () => {
  await assert.rejects(
    adminWorkspace.run({ data: { action: "bookings" } }),
    (e) => e.code === "unauthenticated",
  );
});
