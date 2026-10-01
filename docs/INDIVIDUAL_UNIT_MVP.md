# Individual-unit booking MVP

## Scope

The new opt-in path is property -> named individual unit -> availability -> 15-minute hold ->
server-verified Razorpay capture -> confirmation. Legacy properties retain their existing booking API.
Quantity contracts and InventoryService tests remain, but the guest API rejects quantity types and
never accepts a client quantity, price, payment state or hold deadline.

No OTA sync, dynamic pricing, complex allocation or additional platform features were added.
No deployment, production access, real charge/refund, or property enablement was performed.

## Architecture

- `individualBooking.ts` composes booking and inventory writes in the same Firestore transaction.
  InventoryService accepts a server-internal transaction; it remains the only allocation writer.
- `individualBookingApi.ts` provides an authenticated, live-user-checked callable. Actions are `list`,
  `availability`, `create`, `startPayment`, `cancelPreview`, and `cancel`, with `{ action, input }` transport.
- Create requires a UUID idempotency key. Booking IDs are deterministic per guest and key, and the
  original request fingerprint prevents a key being reused for another selection.
- Prices come from the unit override or unit type, with fixed extra-guest/cleaning fees and configured
  service/tax percentages. No date-rate/weekend-rate/discount engine is used. Deposit-bearing units are
  rejected rather than charging a deposit without a return workflow. Dates are limited to 90 nights;
  same-day arrivals are not supported by this MVP.
- The booking retains legacy guestCount, status, quote, totalAmount, payment references and date fields.
  Added unit identifiers and inventoryVersion=2 route verification and scheduled expiry to the new service.
- Checkout signature verification and webhook signature verification remain at the existing endpoints.
  The new service fetches the payment server-side and checks capture, order, amount and currency.
  Replayed captured events do not repeat allocation, booking events or booking status changes. Failed
  payment attempts do not overwrite a later successful payment. Unknown orders request a webhook retry.
- Confirmation after expiry queues a full refund without confirming or reclaiming another reservation.
  Cancellation releases the unit atomically and queues the applicable refund. Existing email triggers
  continue consuming booking/payment status changes; no second notification pipeline was added.
- The existing five-minute expiry scheduler routes version-2 holds through InventoryService. A logical
  hold ends at 15 minutes; unavailable counters can remain until the next scheduler pass. An expired hold
  cannot confirm even before that cleanup runs.

## Refund safety

The existing flexible/moderate/strict cancellation tiers are saved at booking time, with the property's
check-in time and Asia/Kolkata timezone. Preview shows the estimate before cancellation; confirmation
recalculates it using server time. Owner/admin cancellation gives a full refund. A saved policy is not
replaced by later property edits. This MVP applies the tier to the whole captured booking total; it does
not support add-ons, security deposits, split payments or manual partial cancellation.

`unitRefunds/{bookingId}` is a server-only queue. The scheduled worker atomically claims the refund,
submits it once and polls known provider refund IDs. Only a provider `processed` result marks funds
refunded. Ambiguous external POST failures are deliberately not retried: orderState=creating or
refund status=submitting requires provider reconciliation before any further submission. This prevents
duplicate orders/refunds after a network timeout or worker crash. Reconciliation automation is not included.

## Feature flag and cutover

The server-managed per-property flag is `individualUnitBookingEnabled: true`. It defaults off when absent.
No UI client may change this flag or inventoryVersion. Unit types must independently have
inventoryMode=individual_units, status=active and bookingEnabled=true; units must belong to that property
and type and be available. Supported cancellation-policy and pricing configuration is required.

Before any later enablement, resolve legacy requests, holds and calendar commitments, verify the unit
catalogue and complete a Razorpay test-mode smoke test. Do not simply reinterpret bedrooms as units.
No flag-management UI or production migration is included in this change.

The first unit hold atomically preserves inventoryVersion=2 on the property. Disabling the flag pauses
new unit bookings but does not reopen legacy whole-property sales. Legacy create, owner acceptance,
client calendar writes and administrative property-wide blocking reject a cut-over property. Existing
reservations can still expire, cancel or refund after the flag/type/unit is disabled. Catalogue editing
retains its existing lock for live version-2 inventory.

## Verification

Verified 2026-09-17 in `C:\Temp\stayo-phase3-verify`:

- Final full Vitest run at 08:22:51: **150 passed, 18 files, none skipped**.
- Includes **34 individual-MVP tests**, **31 InventoryService tests**, **7 emulator rules tests**,
  and client/legacy regressions. Six MVP cases specifically exercise concurrent operations.
- Functions typecheck/build and frontend typecheck/build passed. The existing bundle-size warning remains.
- Existing backend Node tests: **15 passed**.
- Build logs: `C:\Temp\stayo-phase3-verify\verification-20260917-082043`.
  That run exposed a reused guest ID in the rules fixture (149 pass, one failure). The fixture now uses
  a unique ID; the final full rerun above passed without clearing emulator data or weakening rules.

```powershell
# In the isolated copy, with the demo emulator running:
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:18088'
& .\.runtime\node.exe node_modules/vitest/vitest.mjs run
```

Tests use synthetic fixtures, a fake Razorpay gateway, and the isolated demo Firestore emulator at
127.0.0.1:18088. Emulator tests cover transaction contention, distinct units, duplicate holds, owner blocks,
payment/expiry and payment/cancellation races. Memory tests also enforce read-before-write ordering.
Client tests cover exact unit/date links, the create-before-payment sequence, retained idempotency keys,
and cancellation preview. Existing legacy/admin/guest regressions remain in the full suite.

Live Razorpay test-mode delivery, refund receipt, callable hosting and browser end-to-end smoke tests
against a deployed staging backend remain separate rollout checks. Emulator tests do not substitute
for provider or deployed-environment verification. Keep real property flags off until those checks pass.
