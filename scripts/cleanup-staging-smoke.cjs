const fs = require("node:fs");
const auth = require("C:/Temp/stayo-phase3-verify/node_modules/firebase-tools/lib/auth");
const project = "stayo-staging";
const propertyId = "smoke-1092fdb4-2898-4a4d-a17e-8b6b9d0c5f8c";
const bookingIds = ["iu_0f34f1108c990d8ceea36f059077db27", "iu_673f375a10544998aea4bb3a6445a309"];
const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
const result = {
  project,
  propertyId,
  startedAt: new Date().toISOString(),
  checks: [],
  deleted: [],
};
const save = () =>
  fs.writeFileSync(
    "docs/STAGING_SMOKE_CLEANUP_RESULTS.json",
    JSON.stringify(result, null, 2) + "\n",
  );
const ensure = (condition, message) => {
  if (!condition) throw new Error(message);
};
const value = (d, k) => {
  const v = d?.fields?.[k];
  return (
    v?.stringValue ??
    (v?.integerValue !== undefined ? Number(v.integerValue) : (v?.doubleValue ?? v?.booleanValue))
  );
};
async function main() {
  ensure(
    process.argv.includes("--execute-stayo-staging"),
    "Explicit staging cleanup flag required",
  );
  const a = auth.getProjectDefaultAccount(process.cwd());
  const t = await auth.getAccessToken(a.tokens.refresh_token, [
    "https://www.googleapis.com/auth/cloud-platform",
  ]);
  const headers = { Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json" };
  async function request(url, method = "GET", body) {
    const r = await fetch(url, {
      method,
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(30000),
    });
    if (r.status === 404 && method === "GET") return null;
    ensure(r.ok, `Staging cleanup ${method} HTTP ${r.status}`);
    return r.json();
  }
  const database = await request(
    `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)`,
  );
  ensure(database.name === `projects/${project}/databases/(default)`, "Database target mismatch");
  async function query(collection, field, id) {
    const rows = await request(`${base}:runQuery`, "POST", {
      structuredQuery: {
        from: [{ collectionId: collection }],
        where: {
          fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: { stringValue: id } },
        },
      },
    });
    return rows.filter((r) => r.document).map((r) => r.document);
  }
  const documents = new Map();
  function add(d) {
    if (d) {
      ensure(
        d.name.startsWith(base.replace("https://firestore.googleapis.com/v1/", "") + "/"),
        "Document project mismatch",
      );
      documents.set(d.name, d);
    }
  }
  for (const id of bookingIds) {
    const b = await request(`${base}/bookings/${id}`);
    if (b) {
      ensure(
        value(b, "propertyId") === propertyId &&
          value(b, "guestId") === `${propertyId}-guest` &&
          value(b, "ownerId") === `${propertyId}-owner`,
        "Synthetic identity mismatch",
      );
      ensure(
        ["cancelled", "expired"].includes(value(b, "status")) &&
          ["pending", "unpaid"].includes(value(b, "paymentStatus")),
        "Booking is not terminal and unpaid",
      );
      ensure(
        !value(b, "razorpayPaymentId") &&
          !value(b, "razorpayOrderId") &&
          !value(b, "refundId") &&
          !b.fields.confirmedAt,
        "Provider or confirmation evidence found",
      );
      add(b);
    }
    for (const collection of ["payments", "unitRefunds", "refunds"]) {
      ensure(
        !(await request(`${base}/${collection}/${id}`)),
        `Financial record found in ${collection}`,
      );
      ensure(
        (await query(collection, "bookingId", id)).length === 0,
        `Related financial record found in ${collection}`,
      );
    }
    for (const collection of ["bookingHolds", "inventoryHolds"]) {
      const hold = await request(`${base}/${collection}/${id}`);
      if (hold) {
        ensure(
          value(hold, "propertyId") === propertyId &&
            ["released", "expired", "cancelled"].includes(value(hold, "status")),
          "Active or unrelated hold found",
        );
        add(hold);
      }
    }
    for (const d of await query("inventoryAllocations", "bookingId", id)) {
      ensure(
        value(d, "propertyId") === propertyId &&
          ["released", "expired", "cancelled"].includes(value(d, "status")),
        "Active or confirmed allocation found",
      );
      add(d);
    }
    for (const d of await query("bookingEvents", "bookingId", id)) {
      ensure(
        value(d, "propertyId") === propertyId && value(d, "guestId") === `${propertyId}-guest`,
        "Unrelated event found",
      );
      add(d);
    }
    result.checks.push({
      bookingId: id,
      exists: !!b,
      unpaidOrAbsent: true,
      noPaymentOrRefund: true,
      noActiveHoldOrAllocation: true,
    });
    save();
  }
  for (const d of await query("unitInventoryDays", "propertyId", propertyId)) {
    ensure(
      ["heldQuantity", "bookedQuantity", "blockedQuantity"].every((k) => value(d, k) === 0),
      "Inventory counters are not empty",
    );
    add(d);
  }
  ensure(documents.size < 400, "Unexpected cleanup size");
  if (documents.size) {
    await request(`${base}:commit`, "POST", {
      writes: [...documents.values()].map((d) => ({
        delete: d.name,
        currentDocument: { updateTime: d.updateTime },
      })),
    });
    for (const d of documents.values()) {
      ensure(
        !(await request(`https://firestore.googleapis.com/v1/${d.name}`)),
        "Cleanup absence verification failed",
      );
      result.deleted.push(d.name.split("/documents/")[1]);
      save();
    }
  }
  for (const id of bookingIds) {
    ensure(
      (await query("inventoryAllocations", "bookingId", id)).length === 0,
      "Residual allocation found",
    );
    ensure(
      !(await request(`${base}/inventoryHolds/${id}`)) &&
        !(await request(`${base}/bookingHolds/${id}`)) &&
        !(await request(`${base}/bookings/${id}`)),
      "Residual booking/hold found",
    );
  }
  result.completedAt = new Date().toISOString();
  result.status = "passed";
  save();
  console.log(
    JSON.stringify({
      project,
      status: result.status,
      deletedDocuments: result.deleted,
      noActiveHoldsOrAllocations: true,
    }),
  );
}
main().catch((e) => {
  result.status = "blocked";
  result.failure = e.message;
  save();
  console.error(e.message);
  process.exitCode = 1;
});
