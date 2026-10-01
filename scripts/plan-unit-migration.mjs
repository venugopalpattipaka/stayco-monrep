// Local JSON snapshot only: intentionally no Firebase imports, credentials or apply mode.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { planLegacyUnitMigration } = require("../functions/lib/domain/migration.js");
const [input, ...extra] = process.argv.slice(2);
if (!input || extra.length)
  throw new Error(
    "Usage: node scripts/plan-unit-migration.mjs <local-snapshot.json> (dry-run only)",
  );
const snapshot = JSON.parse(readFileSync(input, "utf8").replace(/^\uFEFF/, ""));
for (const field of [
  "properties",
  "bookings",
  "bookingHolds",
  "availabilityDays",
  "unitTypes",
  "propertyUnits",
]) {
  if (
    !Array.isArray(snapshot[field]) ||
    snapshot[field].some((v) => !v || typeof v !== "object" || Array.isArray(v))
  )
    throw new Error(`Snapshot requires ${field} array of documents.`);
}
process.stdout.write(JSON.stringify(planLegacyUnitMigration(snapshot), null, 2) + "\n");
