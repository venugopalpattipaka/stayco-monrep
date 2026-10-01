# Multi-unit Phase 3: transactional allocation boundary

Subsequent MVP work is documented in [Individual-unit booking MVP](INDIVIDUAL_UNIT_MVP.md).
That opt-in implementation integrates individual units only; the phase notes below describe the
earlier service-only checkpoint. Quantity guest booking remains disabled.

## Current verification status

The isolated copy at `C:\Temp\stayo-phase3-verify` now runs Node and Java successfully.
See [the isolated verification report](PHASE_3_ISOLATED_VERIFICATION.md) for exact results and commands.
The compilation error and six failing service behaviors have been corrected locally.
See [the correction verification report](MULTI_UNIT_PHASE_3_VERIFICATION.md): 111 Vitest tests pass,
including 31 InventoryService tests and six emulator rules tests. Functions and frontend compilation/builds
and 15 existing backend tests pass. These behavioral tests do not prove transaction contention safety;
workflow integration and multi-unit enablement remain paused.

This phase adds the server-side v2 allocation service but does not enable multi-unit booking.
The existing property-level booking path remains unchanged for legacy properties.

`functions/src/inventoryService.ts` is the single v2 mutation boundary for:

- pooled quantity inventory and named individual units;
- date-range availability;
- multi-night holds and allocation records;
- confirmation, release, expiry and cancellation transitions;
- owner/operations blocks and unblocks.

Every mutation uses a Firestore transaction, reads every affected allocation before writing,
checks property and catalogue relationships, and only transitions an allocation owned by the
requested booking. Releases reject counter underflow instead of clamping it. Pool blocks reserve only
their specified quantity, including alongside held/booked inventory when sufficient capacity remains.
Allocation records use deterministic IDs, so a retry cannot create duplicate nightly allocations.

`inventoryCommand` is an authenticated, role-checked callable. Its availability action is exposed
only for catalogue records explicitly marked `bookingEnabled: true`; Phase 2 creates records with
`bookingEnabled: false`, so no guest can accidentally enter this path. Mutation commands are
currently callable only through future booking workflow integration, returning a safe gate error.

The service writes additive collections:

- `unitInventoryDays/{property_type_unit_or_pool_date}` for per-night counters;
- `inventoryAllocations/{booking_type_unit_or_pool_date}` for booking-owned state.
- `inventoryHolds/{bookingId}` for booking-scoped idempotency and allocation identity;
- `inventoryBlocks/{blockId}` for exact block identity, quantity and ownership;
- `inventoryAudit/{id}` for successful and rejected block operations.

Direct client writes to these collections are denied by Firestore rules. The three new identity/audit
collections also deny all client reads. Legacy `availabilityDays`
writes in the existing property-only workflow are intentionally not redirected in this phase;
cutover must first add idempotency, legacy allocation mapping, cancellation/refund reconciliation,
and concurrency coverage, then route every legacy writer through the service in one controlled change.
No production records were migrated and no deployment was performed.

Required next gate before enabling `bookingEnabled`:

- Firestore emulator tests for concurrent same-unit and quantity holds;
- hold/confirm/expiry/cancellation race tests;
- owner block versus hold/booking tests;
- idempotent retry and stale-state tests;
- Razorpay capture/late-capture/refund reconciliation tests;
- notification deduplication after repeated transitions;
- integration adapters in `createBooking`, owner approval, payment confirmation, webhook, expiry,
  cancellation and calendar/admin block paths.

The service deliberately does not claim those workflows are integrated or production-ready yet.

## Verification environment note

On 2026-09-16, the requested baseline commands fail before project code loads. The repository is at
`C:\Users\vpatt\OneDrive\Documents\ChatGPT\StayO Website`; Node is `C:\Program Files\nodejs\node.exe`
and reports v20.20.1, with npm at `C:\Program Files\nodejs\npm.cmd`. `USERPROFILE`, `APPDATA`,
`LOCALAPPDATA`, `TEMP` and `TMP` all point beneath `C:\Users\vpatt`; npm's cache is
`C:\Users\vpatt\AppData\Local\npm-cache` and its prefix is `C:\Users\vpatt\AppData\Roaming\npm`.
The same Functions build failure occurs after process-local cache/temp overrides:
`Error: EPERM: operation not permitted, lstat 'C:\\Users\\vpatt'` from Node's `realpathSync`/
module resolution path. This is a sandbox/profile-path filesystem restriction, not a TypeScript,
Firestore, or application error. The repository and relevant files are not junctions; the hosting
workspace does expose directories as reparse points. No global configuration was changed.
Because the latest transaction correction cannot be compiled in this environment, workflow
integration remains paused. Emulator tests also remain subject to the previously recorded Java 21
requirement; the detected Java installation is Java 8.
