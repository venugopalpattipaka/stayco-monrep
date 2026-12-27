# 6. Search Availability & 409 Conflict Handling Report

- **Status:** FIXED
- **Client Issue:** Searching Dec 30–31 showed an unavailable property as bookable, and proceeding to payment threw raw `Inventory is no longer available. [409]`.
- **Root Cause:**
  1. `src/services/propertyService.ts` called `listAvailableProperties` with >30 property IDs without batching (causing Zod rejection swallowed by `.catch(() => null)`) and timed out at 4s, silently failing open.
  2. `src/hooks/usePropertySearch.ts` cached dated search results for 15 seconds, returning stale availability after a booking.
  3. `functions/src/individualBookingApi.ts` did not clear `availabilitySearchCache` / `availabilityListCache` when `create` held inventory.
  4. `src/services/availabilityService.ts` `hasUnavailableNight` did not check `status === "blocked"` or `blockReason === "admin"`.
  5. `src/pages/CheckoutPage.tsx` displayed raw `Inventory is no longer available. [409]` instead of a friendly Guest-facing conflict message.
- **Files Inspected:** `src/services/propertyService.ts`, `src/hooks/usePropertySearch.ts`, `src/services/availabilityService.ts`, `src/pages/CheckoutPage.tsx`, `functions/src/individualBookingApi.ts`, `functions/src/inventoryService.ts`.
- **Files Modified:**
  - `src/services/propertyService.ts` (batches `listAvailableProperties` in chunks of 30, increases timeout to 10s, enforces authoritative live availability)
  - `src/hooks/usePropertySearch.ts` (bypasses 15s cache when `checkIn` & `checkOut` are set; exports `invalidatePropertySearchCache()`)
  - `src/services/availabilityService.ts` (includes `status === "blocked"` and `blockReason === "admin"` in `hasUnavailableNight`)
  - `functions/src/individualBookingApi.ts` (reduces search cache TTL to 2s and clears search/list caches immediately on `create`)
  - `src/pages/CheckoutPage.tsx` (translates `functions/aborted` / `409` / `Inventory is no longer available` into a friendly Guest-facing message, invalidates search cache, closes modal, does not create a payment order or charge the Guest, and provides "Change dates" & "Search available stays" links)
- **Tests Added & Executed:**
  - `src/services/clientIssuesRegression.test.tsx` (booked, held, blocked, adjacent checkout/check-in dates allowed, multi-unit 1 remaining vs 0 remaining) — PASS
  - `src/pages/ClientIssuesUi.test.tsx` (CheckoutPage 409 conflict friendly UI, zero raw `409` text, `openRazorpayCheckout` not called) — PASS
  - `functions/tests/inventoryVerification.test.ts` (31/31 PASS)
  - `functions/tests/individualBooking.test.ts` (21/21 PASS)
  - `functions/tests/bookingRegression.test.ts` (8/8 PASS)
- **Remaining Risks:** Backend `aborted` (409) remains protected for true concurrent race conditions; deploy updated `individualBooking` function to staging/production.
