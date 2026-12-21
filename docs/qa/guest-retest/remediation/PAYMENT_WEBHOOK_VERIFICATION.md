# Payment, Webhook & Concurrency Verification (`BUG-G-02` & `BUG-G-03`)

**Suites Verified:**
- [functions/tests/bookingRegression.test.ts](file:///c:/Users/lgane/stayco-monrep/functions/tests/bookingRegression.test.ts) (`8 / 8 PASS`)
- [functions/tests/individualBooking.test.ts](file:///c:/Users/lgane/stayco-monrep/functions/tests/individualBooking.test.ts) (`47 / 47 PASS` — memory + Firestore Emulator)
- [functions/tests/phase5QaAndLoad.test.ts](file:///c:/Users/lgane/stayco-monrep/functions/tests/phase5QaAndLoad.test.ts) (`3 / 3 PASS` — Firestore Emulator)

---

## 1. Pricing & 0% Commission Verification
Verified directly from [functions/src/domain/commission.ts](file:///c:/Users/lgane/stayco-monrep/functions/src/domain/commission.ts), [functions/src/index.ts#L566-L737](file:///c:/Users/lgane/stayco-monrep/functions/src/index.ts#L566-L737), and [functions/src/individualBooking.ts#L443](file:///c:/Users/lgane/stayco-monrep/functions/src/individualBooking.ts#L443):
- `DEFAULT_PLATFORM_COMMISSION_PERCENT = 0` (`resolveCommissionPercent` returns `0`).
- `serviceFee = 0` in both `quoteStay`/`createBooking` and `IndividualBookingService.quote`.
- For `2 nights × ₹1,000/night` (`taxPercent = 0`), authoritative server total is **`₹2,000` (`200000` paise)**; flexible `<24h` 50% refund is **`100000` paise**.
- All updated assertions align with real production logic without weakening server amount-integrity validation (`assertCapturedPayment` / `IndividualBookingService.confirm`).

---

## 2. Payment & Webhook Behaviors Verified (`bookingRegression.test.ts` — 8/8 PASS)

| Scenario | Verified Behavior | Status |
|---|---|---|
| Legacy non-unit booking request/accept flow | Creates `requested` booking without holding inventory until `decideBookingRequest(accept)` (`held`) | **PASS** |
| Owner request rejection | Transitions to `owner_rejected` without allocating `availabilityDays` | **PASS** |
| Captured Razorpay payment verification | Verifies HMAC SHA-256 signature & `200000` paise captured payment; confirms booking + hold + booked nights; emits `Booking confirmed` for `guest` & `owner` | **PASS** |
| Hold expiry cleanup | `expireBookingHolds` expires hold & restores `availabilityDays` to `available` | **PASS** |
| Invalid payment signature | Rejects cleanly with `"Payment signature could not be verified"` | **PASS** |
| Late payment capture after hold window expiry | Transitions to `refund_pending` (`200000` paise queued in `unitRefunds`) & keeps `bookingHolds` `expired` without double-booking | **PASS** |
| Webhook `payment.captured` & duplicate idempotency | First delivery returns `200 OK` and confirms; duplicate delivery returns `200 Duplicate.`; out-of-order stale `payment.failed` leaves `confirmed` & `paid` untouched | **PASS** |
| Webhook `payment.captured` late expiry + out-of-order `payment.failed` | First queues `refund_pending` (`200 OK`), duplicate returns `Duplicate.`, stale `payment.failed` leaves `refund_pending` & `paid` intact | **PASS** |

---

## 3. Atomic Hold, Cancellation, Race & Concurrency Verification (`individualBooking.test.ts` + `phase5QaAndLoad.test.ts` — 50/50 PASS)

| Scenario (Memory + Firestore Emulator) | Verified Behavior | Status |
|---|---|---|
| Server-priced 15-minute hold & idempotency (`2000` total) | Exact 900s hold & reuses identical booking ID | **PASS** |
| Saved cancellation policy snapshot (`100000` refund) | Honors booking snapshot even after property policy changes to `strict` | **PASS** |
| Cancellation idempotency & permission (`200000` refund) | Unauthorized owners rejected (`permission-denied`); single `refundCalls === 1` & releases `bookedQuantity: 0` | **PASS** |
| Competing guests (5 concurrent creates for same unit) | Exactly `1` succeeds on Emulator (`heldQuantity: 1`), `4` fail cleanly | **PASS** |
| Concurrent owner block vs guest hold | Strictly serialized; sum `heldQuantity + blockedQuantity === 1` | **PASS** |
| Partial multi-unit expiry rollback | Rolls back entire hold & queues single refund when any unit expires | **PASS** |
| Confirm vs expire deadline race & follow-up booking | Late capture queues `refund_pending` (`1` refund); new guest reserves freed unit cleanly (`bookedQuantity === 1`, zero negative counts, 1 confirmed booking) | **PASS** |
| Cancel vs confirm race | Atomically settles to `refund_pending` with single refund (`refundCalls === 1`) | **PASS** |
| Uncertain gateway timeout reconciliation | Leaves `unitRefunds` in `submitting` without issuing duplicate charge reversal | **PASS** |
