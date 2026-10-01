# Phase 3 correction verification

Verified locally on 2026-09-17 in `C:\Temp\stayo-phase3-verify`.
The earlier failing baseline remains in `PHASE_3_ISOLATED_VERIFICATION.md`.

## Scope and fixes

- Omitted block quantity defaults explicitly to one before schema validation. Zero/negative values
  are rejected; catalogue validation requires exactly one for individual units.
- Booking-scoped `inventoryHolds` records prevent duplicate capacity consumption and conflicting
  allocations. Equivalent retries with the original idempotency key preserve the original deadline.
- Confirmation and expiry use the injected/server clock and the same `now >= expiresAt` boundary.
  Late confirmation commits expiry/release before returning the deterministic `hold-expired` error.
  Confirmed retries remain idempotent; expiry does not release confirmed or unexpired reservations.
- Exact `inventoryBlocks` IDs retain quantity, identity and property-owner ownership. Unblock checks
  the ID and allocation identity, rejects cross-owner operations, permits authorized administrators,
  and releases only the selected block once. Successful/rejected attempts receive audit records.
- Pooled availability subtracts booked, held and blocked quantities rather than treating a partial
  block as closure of the entire pool.
- New identity/audit collections explicitly deny direct client reads and writes.

All reservation changes remain transactional. Rejected block audit records are written separately
because a rejected transaction cannot persist its own audit entry. Existing nightly allocations without
a hold summary can still transition; creating a new hold over such records fails closed for reconciliation.
Legacy day-only blocks without an exact block record cannot be unblocked through the new service.
No migration was executed.

## Results

| Check                                   | Result                                       |
| --------------------------------------- | -------------------------------------------- |
| Functions TypeScript and build          | Passed                                       |
| Frontend TypeScript and build           | Passed; existing large-chunk warning remains |
| Existing backend Node tests             | 15 passed                                    |
| InventoryService behavioral regressions | 31 passed                                    |
| Firestore emulator rules                | 6 passed                                     |
| Full Vitest with emulator enabled       | 111 passed across 15 files; none skipped     |

Build/backend verification logs: `C:\Temp\stayo-phase3-verify\verification-20260917-011952`.
The final full suite ran at 07:51:40 with the last three additional service tests and new rules test:

```powershell
# Working directory: C:\Temp\stayo-phase3-verify
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:18088'
& .\.runtime\node.exe node_modules/vitest/vitest.mjs run
```

The emulator uses the isolated portable Java 21 runtime, loopback port 18088 and demo project
`demo-stayo-rules-test`; no credentials, production project configuration, or imported data is used.

## Remaining gates

InventoryService tests use the transactional memory double, which verifies read-before-write behavior
but does not simulate Firestore retries or contention. Emulator rules tests verify client authorization,
not inventory concurrency. Real contention, payment/expiry races and workflow integration remain unverified.

No createBooking, Razorpay, expiry scheduler, cancellation workflow, notification or calendar integration
was changed. Legacy property-level booking code is untouched. No production data was accessed or modified,
no deployment occurred, and no feature flag was enabled. Global machine settings were not changed.
