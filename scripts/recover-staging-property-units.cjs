const { createRequire } = require("node:module");
const load = createRequire("C:/Temp/stayo-phase3-verify/package.json");
const cli = load("firebase-tools/lib/auth");
const project = "stayo-staging";
const id = "ekycQMn8qGAyCNIOzXrO";
const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
const ensure = (value, message) => {
  if (!value) throw new Error(message);
};
const decode = (v) =>
  v?.stringValue ??
  (v?.integerValue !== undefined
    ? Number(v.integerValue)
    : (v?.doubleValue ??
      v?.booleanValue ??
      (v?.arrayValue
        ? (v.arrayValue.values ?? []).map(decode)
        : v?.mapValue
          ? Object.fromEntries(
              Object.entries(v.mapValue.fields ?? {}).map(([k, value]) => [k, decode(value)]),
            )
          : null)));
async function main() {
  const account = cli.getProjectDefaultAccount(process.cwd());
  const token = await cli.getAccessToken(account.tokens.refresh_token, [
    "https://www.googleapis.com/auth/cloud-platform",
  ]);
  async function api(url, body) {
    const response = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${token.access_token}`,
        "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    ensure(response.ok, `Staging request failed: HTTP ${response.status}`);
    return response.json();
  }
  const property = await api(`${base}/properties/${id}`);
  const fields = property.fields;
  ensure(
    property.name === `projects/${project}/databases/(default)/documents/properties/${id}`,
    "Wrong property target",
  );
  const rows = await api(`${base}:runQuery`, {
    structuredQuery: {
      from: [{ collectionId: "ownerApplications" }],
      where: {
        fieldFilter: {
          field: { fieldPath: "linkedPropertyId" },
          op: "EQUAL",
          value: { stringValue: id },
        },
      },
    },
  });
  const matches = rows.filter(
    (row) => row.document && decode(row.document.fields.userId) === decode(fields.ownerId),
  );
  ensure(matches.length === 1, "A unique matching owner submission is required");
  const profile = matches[0].document.fields.propertyProfile.mapValue.fields;
  const units = decode(profile.units);
  ensure(
    decode(profile.hasMultipleUnits) === true && Array.isArray(units) && units.length > 0,
    "Submission has no individual units",
  );
  ensure(
    units.every(
      (unit) =>
        typeof unit.name === "string" &&
        unit.name.trim() &&
        Number.isInteger(unit.maxGuests) &&
        unit.maxGuests > 0 &&
        Number.isFinite(Number(unit.pricePerNight)) &&
        Number(unit.pricePerNight) > 0,
    ),
    "Invalid submitted units",
  );
  console.log(
    JSON.stringify({
      project,
      propertyId: id,
      existingUnitCount: decode(fields.units)?.length ?? 0,
      submittedUnits: units.map((u) => ({ name: u.name, maxGuests: u.maxGuests })),
      bookingEnabled: decode(fields.individualUnitBookingEnabled) === true,
    }),
  );
  if (!process.argv.includes("--apply-stayo-staging")) return;
  ensure(
    !fields.units &&
      !fields.hasMultipleUnits &&
      decode(fields.inventoryVersion) !== 2 &&
      !decode(fields.individualUnitBookingEnabled),
    "Existing unit configuration must not be overwritten",
  );
  const now = { timestampValue: new Date().toISOString() };
  await api(`${base}:commit`, {
    writes: [
      {
        update: {
          name: property.name,
          fields: {
            units: profile.units,
            hasMultipleUnits: { booleanValue: true },
            updatedAt: now,
          },
        },
        updateMask: { fieldPaths: ["units", "hasMultipleUnits", "updatedAt"] },
        currentDocument: { updateTime: property.updateTime },
      },
      {
        update: {
          name: `${base.replace("https://firestore.googleapis.com/v1/", "")}/auditLogs/recover_units_${id}`,
          fields: {
            action: { stringValue: "recover_submitted_units" },
            propertyId: { stringValue: id },
            sourceApplication: { stringValue: matches[0].document.name.split("/").pop() },
            createdAt: now,
          },
        },
        currentDocument: { exists: false },
      },
    ],
  });
  const verified = await api(`${base}/properties/${id}`);
  ensure(decode(verified.fields.units).length === units.length, "Readback failed");
  console.log("Recovered submitted unit metadata; verified readback. Booking flags unchanged.");
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
