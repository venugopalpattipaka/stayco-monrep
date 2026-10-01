# Multi-unit Phase 2: isolated catalogue and shared contracts

No deployment, live data reads, migration writes, payment calls or email delivery are part of this phase.
Existing booking mutations and UI journeys are unchanged. This is preparation, not a multi-unit booking launch.

## Shared source

`functions/src/domain/` contains portable contracts, Zod schemas, read adapters and a pure migration planner.
`src/types/domain.ts` exposes the contracts/adapters to the web app. Both builds consume the same source;
keeping it under the Functions source boundary preserves `functions/lib/index.js` and avoids an extra build/package.
There are no Admin SDK or browser imports in the shared domain. Native mobile clients can implement the same JSON shapes.

Firestore timestamps remain Firebase Timestamp objects (the structural interface accepts both SDKs).
Legacy timestamps may be absent and are never fabricated by adapters. Booking dates remain date-only strings.
Bookings/pricing use INR rupees; existing payment `amount` and proposed refund `amount` use paise.
Read adapters preserve unknown fields and existing statuses; they are projections, not write payloads or repair tools.
They deliberately do not infer adults from numeric occupancy, units from bedroom counts, or verified policy versions.
Strict new-write validation does not run against old booking documents.

## Catalogue service and callable

`functions/src/unitCatalogue.ts` supplies create/update/deactivate/list functions and ownership validation.
`manageUnitCatalogue` is a new callable source export in `asia-south1`; it has NOT been deployed.
The callable verifies live Auth role, disabled status and token revocation, then checks property ownership.
Internal `UnitCatalogue` instances are server-only and require an actor verified by that boundary.
Admin override is intentionally not added; staff cannot silently act as an owner through this endpoint.

Actions:

- `createUnitType`: `{ action, input }`
- `updateUnitType`: `{ action, id, version, input }`
- `deactivateUnitType`: `{ action, id, version }`
- `createIndividualUnit`: `{ action, input }`
- `updateIndividualUnit`: `{ action, id, version, input }`
- `deactivateIndividualUnit`: `{ action, id, version }`
- `listUnitTypes`: `{ action, propertyId }`
- `listIndividualUnits`: `{ action, propertyId, unitTypeId }`
- `getAvailableUnits`: `{ action, propertyId, unitTypeId, dates: { checkIn, checkOut } }`

Inputs use the shared creation schema; updates supply the full editable input plus expected version.
Parents and inventory mode are immutable. Unknown request fields are rejected.
The transaction checks ownership/relationships and writes the record and audit entry together.
Created metadata is retained; updated metadata and version advance. Unknown stored fields survive merge writes.
New records have `schemaVersion: 2`, `bookingEnabled: false`. Old unversioned units require explicit migration.
Catalogue modifications are refused when the property is migration-locked or already on inventoryVersion 2.
Capacity reductions are conservatively refused until allocation-aware editing exists.
Callable response timestamps are ISO UTC strings; internal repository results contain Firebase Timestamps.
Authentication/permission/validation/version failures are explicit; unexpected database errors return a generic message.
Create operations are not idempotent: after an uncertain response, refresh the list before attempting another create.

Quantity types store a positive `quantity`; they cannot have individual-unit children. Individual types omit quantity
and derive stock from children. Available, blocked, maintenance and inactive are explicit individual-unit states.
Types can be inactive without deleting children; inactive parents cannot accept newly available children.
No guest/public catalogue endpoint or UI was enabled. New Firestore rules deny all direct catalogue writes and restrict
reads to the property's owner and existing property-review staff. Existing scaffold units had no active client writer.

## Availability safety gate

`getAvailableUnits` validates ownership and dates but returns `bookable: false`, `availableQuantity: null`,
`status: "allocation_engine_required"` and an empty `units` list. `catalogueCandidates` are status-only records,
NOT date-range availability. This is deliberate: current property-wide holds/calendar writes cannot safely coexist
with independent multi-unit allocations. No fabricated availability is advertised. The next phase must replace this
gate with the transactional inventory engine and route every legacy writer through it before enabling bookings.
Shared selection validation checks quantity/capacity/relationships against trusted server context, not client assertions.

## Local dry-run migration

Prepare a local JSON snapshot containing arrays `properties`, `bookings`, `bookingHolds`, `availabilityDays`,
`unitTypes`, `propertyUnits`, with each document's ID as `id`. Use complete snapshots; this is not an export tool.

```powershell
npm --prefix functions run build
node scripts/plan-unit-migration.mjs path\to\local-snapshot.json
```

For a synthetic fixture requiring no export, use `functions/tests/fixtures/legacy-unit-snapshot.json`.

Output is a deterministic JSON proposal on stdout. The script has no Firebase imports, credentials, network path,
apply option or automatic file writes. Keep output private because before-images contain property data.
It proposes one inactive entire-property type/unit per compatible property, never one per bedroom.
Missing capacity/pricing, existing catalogue, duplicate IDs, locks and non-terminal commitments become exceptions.
Existing bookings/holds/blocks are not reassigned. Timestamps, audit identity, versions and actual allocation reconciliation
must be supplied by a separately reviewed future apply migration. The planner cannot certify snapshot completeness.

## Regression coverage and limitations

- Existing callbacks: request booking for a property without units, owner accept/reject, instant hold, expiry,
  mocked Razorpay order/captured-payment verification, confirmation notifications and retained legacy amount units.
- Existing client callable payloads: property-only create, owner decision and payment verification remain unchanged.
- Legacy adapters: booking states, raw fields, contact data and missing timestamps survive without invented values.
- Guest booking detail renders with no units/quote and with cancelled/refund statuses. Existing Admin screen tests remain.
- Cancellation remains the existing read-only status behavior; there was no guest cancellation/refund mutation to preserve.
- Catalogue tests cover ownership, immutable parents, optimistic versions, timestamps/audit, deactivation and pooled stock.
- Validation covers impossible dates, checkout order, capacity, prices, quantities, unsafe images and owner mismatches.
- Firestore rules tests cover owner reads, cross-owner/guest denial and direct-write rejection in the isolated emulator.

The in-memory Firestore test double stages writes but does not simulate contention or security rules. Real payment
providers are mocked. End-to-end payment, concurrency, inventory cutover and refund workflows remain later-phase gates.
Do not describe this phase as production-ready multi-unit booking.

Run local checks:

```powershell
npm run typecheck
npm --prefix functions run build
npm test
node --test functions/tests/email.test.mjs functions/tests/workflowEmails.test.mjs functions/tests/adminWorkspace.test.mjs
npm run build
```

Use Node 24 for this workspace's jsdom 30 component tests. Rules tests require a supported Java runtime and the local
Firestore emulator with an explicitly isolated project, never the `staging` alias (which points to `stayoweb`).

The local emulator attempt was blocked: firebase-tools requires Java 21+, but this machine's detected Java is 8.
The rules tests are present but have not been verified against an emulator in this run.

Verification on 2026-09-16: TypeScript check, Functions compilation and Vite build passed;
74 Vitest tests and 15 existing backend tests passed. Five emulator-only rule tests were skipped.
The frontend build reports its existing large-bundle warning; this phase does not change bundle splitting.
