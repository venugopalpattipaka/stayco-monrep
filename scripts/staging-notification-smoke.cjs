// Notification-trigger fixture only: no payment, allocation, Auth account or email API calls.
const fs = require("node:fs");
const { createHash, randomUUID } = require("node:crypto");
const { createRequire } = require("node:module");
const load = createRequire("C:/Temp/stayo-phase3-verify/package.json");
const auth = load("firebase-tools/lib/auth");
const project = "stayo-staging";
const id = `notification-smoke-${randomUUID()}`;
const report = {
  project,
  bookingId: id,
  userIds: [`${id}-guest`, `${id}-host`],
  startedAt: new Date().toISOString(),
  checks: [],
  cleanup: [],
};
const ensure = (ok, message) => {
  if (!ok) throw new Error(message);
};
const save = () =>
  fs.writeFileSync(
    "docs/STAGING_NOTIFICATION_SMOKE_RESULTS.json",
    JSON.stringify(report, null, 2) + "\n",
  );
const encode = (v) =>
  typeof v === "number"
    ? { integerValue: String(v) }
    : typeof v === "boolean"
      ? { booleanValue: v }
      : typeof v === "object"
        ? {
            mapValue: {
              fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)])),
            },
          }
        : { stringValue: v };
async function main() {
  ensure(process.argv.includes("--run-stayo-staging"), "Explicit staging flag required");
  ensure(!process.env.FIRESTORE_EMULATOR_HOST, "Refuse ambient emulator configuration");
  const account = auth.getProjectDefaultAccount(process.cwd());
  const token = await auth.getAccessToken(account.tokens.refresh_token, [
    "https://www.googleapis.com/auth/cloud-platform",
  ]);
  const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
  async function request(url, method = "GET", body) {
    const r = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token.access_token}`,
        "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(60000),
    });
    if (r.status === 404 && method === "GET") return null;
    ensure(r.ok, `Staging request ${method} HTTP ${r.status}`);
    return r.status === 204 ? {} : r.json();
  }
  const config = await request(
    `https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/asia-south1/functions/queueBookingEmails`,
  );
  ensure(
    config.name === `projects/${project}/locations/asia-south1/functions/queueBookingEmails` &&
      config.state === "ACTIVE",
    "Wrong function target/state",
  );
  ensure(
    config.serviceConfig.environmentVariables.EMAIL_DELIVERY_DISABLED === "true" &&
      config.serviceConfig.environmentVariables.APP_BASE_URL === `https://${project}.web.app`,
    "Unsafe email/link configuration",
  );
  ensure(
    !(config.serviceConfig.secretEnvironmentVariables || []).length,
    "Notification trigger must have no provider secrets",
  );
  const guest = `${id}-guest`,
    host = `${id}-host`;
  const notices = ["guest", "host"].map(
    (type) =>
      `notifications/${createHash("sha256")
        .update(JSON.stringify([id, "booking_confirmed", type === "guest" ? guest : host, type]))
        .digest("hex")}`,
  );
  const fixtures = [`users/${guest}`, `users/${host}`, `properties/${id}`, `bookings/${id}`];
  async function put(path, data) {
    return request(`${base}/${path}?currentDocument.exists=false`, "PATCH", {
      fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, encode(v)])),
    });
  }
  async function query(collection, field, value) {
    const rows = await request(`${base}:runQuery`, "POST", {
      structuredQuery: {
        from: [{ collectionId: collection }],
        where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: encode(value) } },
      },
    });
    return rows.filter((r) => r.document).map((r) => r.document);
  }
  for (const path of [...fixtures, ...notices])
    ensure(!(await request(`${base}/${path}`)), "Synthetic fixture already exists");
  try {
    await put(fixtures[0], { role: "guest", syntheticRunId: id });
    await put(fixtures[1], { role: "owner", syntheticRunId: id });
    await put(fixtures[2], {
      ownerId: host,
      name: "Synthetic notification fixture",
      status: "draft",
      individualUnitBookingEnabled: false,
      syntheticRunId: id,
    });
    // A diagnostic confirmed snapshot exercises only the deployed booking-write trigger.
    // This is not evidence of verified payment or allocated inventory.
    await put(fixtures[3], {
      inventoryVersion: 2,
      status: "confirmed",
      paymentStatus: "paid",
      guestId: guest,
      ownerId: host,
      propertyId: id,
      bookingReference: id,
      unitName: "Synthetic Unit",
      checkIn: "2030-01-01",
      checkOut: "2030-01-02",
      guestCount: 2,
      guestDetails: { fullName: "Synthetic Guest" },
      syntheticRunId: id,
    });
    let rows = [];
    for (let i = 0; i < 24; i++) {
      rows = await query("notifications", "bookingId", id);
      if (rows.length === 2) break;
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
    ensure(rows.length === 2, "Expected two deployed-trigger notifications");
    ensure(
      rows
        .map((r) => r.fields.userId.stringValue)
        .sort()
        .join(",") === [guest, host].sort().join(","),
      "Wrong recipients",
    );
    ensure(
      rows.every((r) => r.fields.url.stringValue === `https://${project}.web.app/booking/${id}`),
      "Wrong links",
    );
    ensure(
      rows.every(
        (r) =>
          r.fields.unitName.stringValue === "Synthetic Unit" &&
          r.fields.bookingReference.stringValue === id,
      ),
      "Missing details",
    );
    report.checks.push(
      "guest and host notifications created",
      "correct recipients and snapshots",
      "staging booking links",
    );
    save();
    await request(`${base}/${notices[0]}?updateMask.fieldPaths=status`, "PATCH", {
      fields: { status: encode("read") },
    });
    await request(`${base}/${fixtures[3]}?updateMask.fieldPaths=syntheticReplay`, "PATCH", {
      fields: { syntheticReplay: encode(true) },
    });
    await new Promise((resolve) => setTimeout(resolve, 15000));
    rows = await query("notifications", "bookingId", id);
    ensure(rows.length === 2, "Replay duplicated notifications");
    ensure(
      (await request(`${base}/${notices[0]}`)).fields.status.stringValue === "read",
      "Replay reset read status",
    );
    ensure((await query("emailOutbox", "bookingId", id)).length === 0, "Unexpected email outbox");
    report.checks.push(
      "booking-write replay idempotent",
      "read status preserved",
      "no email outbox",
    );
    report.status = "passed";
  } finally {
    // Remove the authoritative booking first, so delayed trigger deliveries become no-ops.
    for (const path of [fixtures[3], ...notices, ...fixtures.slice(0, 3)]) {
      if (await request(`${base}/${path}`)) await request(`${base}/${path}`, "DELETE");
      ensure(!(await request(`${base}/${path}`)), `Cleanup failed: ${path}`);
      report.cleanup.push(path);
    }
    ensure(
      (await query("notifications", "bookingId", id)).length === 0,
      "Notification cleanup incomplete",
    );
    report.completedAt = new Date().toISOString();
    save();
  }
  console.log(
    "PASS staging notification trigger, two recipients, replay, staging links, no email outbox; fixture cleanup verified.",
  );
}
main().catch((e) => {
  report.status = "failed";
  report.error = e.message;
  save();
  console.error(e.message);
  process.exitCode = 1;
});
