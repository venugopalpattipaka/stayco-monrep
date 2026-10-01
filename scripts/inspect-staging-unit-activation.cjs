const { createRequire } = require("node:module");
const load = createRequire("C:/Temp/stayo-phase3-verify/package.json");
const project = "stayo-staging";
const propertyId = "ekycQMn8qGAyCNIOzXrO";
const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
const decode = (v) =>
  v?.stringValue ??
  (v?.integerValue !== undefined
    ? Number(v.integerValue)
    : (v?.doubleValue ?? v?.booleanValue ?? null));
async function main() {
  const auth = load("firebase-tools/lib/auth");
  const account = auth.getProjectDefaultAccount(process.cwd());
  const token = await auth.getAccessToken(account.tokens.refresh_token, [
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
    if (!response.ok) throw new Error(`Staging inspection failed: HTTP ${response.status}`);
    return response.json();
  }
  const property = await api(`${base}/properties/${propertyId}`);
  const names = [
    "status",
    "approvalStatus",
    "cancellationPolicy",
    "checkIn",
    "minimumStay",
    "individualUnitBookingEnabled",
    "inventoryVersion",
  ];
  console.log(
    JSON.stringify({
      project,
      propertyId,
      configuration: Object.fromEntries(names.map((name) => [name, decode(property.fields[name])])),
    }),
  );
  for (const collectionId of [
    "unitTypes",
    "propertyUnits",
    "bookings",
    "bookingHolds",
    "inventoryHolds",
  ]) {
    const rows = await api(`${base}:runQuery`, {
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath: "propertyId" },
            op: "EQUAL",
            value: { stringValue: propertyId },
          },
        },
      },
    });
    console.log(
      JSON.stringify({
        collectionId,
        records: rows
          .filter((row) => row.document)
          .map(({ document: d }) => ({
            id: d.name.split("/").pop(),
            status: decode(d.fields.status),
            paymentStatus: decode(d.fields.paymentStatus),
            inventoryMode: decode(d.fields.inventoryMode),
          })),
      }),
    );
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
