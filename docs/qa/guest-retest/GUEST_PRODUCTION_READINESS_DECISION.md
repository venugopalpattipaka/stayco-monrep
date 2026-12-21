# Guest Module Production Readiness Decision (Phase 27)

## Decision: **NOT READY – HIGH PRIORITY ISSUES**

*(Alternative overlapping classification per Section 30: High-priority automated regression failures + review security rule mismatch + blocked live payment/cancellation write executions prevent issuing `READY FOR GUEST STAGING SIGN-OFF`.)*

---

## 1. Readiness Gate Checklist

| Required Gate | Result | Notes |
|---|---|---|
| 1. All critical Guest discovery, search, details, responsive & security routes verified | **PASS** | Homepage, Search/Filters/Sorting, Property Details, Wishlist, Profile, Tax Invoice, and Support/Policy pages passed Chrome & Playwright checks (`0` layout overflow across all 9 viewports). |
| 2. Unauthenticated & cross-guest security isolation verified | **PASS** | `17/17` Firestore Rules passed on Emulator; direct URL redirects, XSS escaping, storage audit, and cross-guest `/booking/:id` isolation passed `100%`. |
| 3. Check-in / Check-out architecture & Confirmed stay visibility verified | **PARTIAL PASS** | 6-digit check-in code, dates, times, GPS, Tax Invoice & policy tiers verified on live staging booking `iu_8336...`; Host phone displays `"Not available"` and `Message Host` UI is commented out. |
| 4. No unresolved P0/P1 issues remain | **FAIL** | **4 P1 issues** remain: (1) `firestore.rules:227` blocks reviews on `"completed"` bookings; (2) `bookingRegression.test.ts` fails `4/8` tests; (3) `individualBooking.test.ts` fails `4` memory assertions & skips `37` emulator assertions without port `18088`; (4) `authOtp.test.ts` fails `verifyMobileOtp` without `GCLOUD_PROJECT`. |
| 5. Live end-to-end Razorpay payment, expiry race & live cancellation executed | **BLOCKED** | Not executed on live staging UI per strict QA Rules 5, 7, 9 (no real/staging Razorpay charges, no live inventory mutation, no external OTP/SMS triggers). Concurrency verified via `phase5QaAndLoad.test.ts` (`3/3` PASS in Firestore Emulator); expiry/webhook fixtures require `bookingRegression.test.ts` 0%-commission alignment. |
| 6. Automated regression suites pass cleanly | **FAIL** | `pnpm typecheck` passed, `e2e/multi-app-separation.spec.ts` passed (`10/10`), `firestore.rules.test.ts` passed (`17/17`), **but** `pnpm test` exited `1` (`10 failed | 56 skipped`) and `pnpm format:check` exited `1` (`524` files). |
| 7. All blocked & untested environments disclosed | **DISCLOSED** | Firefox, Edge, real iOS/Safari devices, and live production RUM telemetry were not executed in this Windows environment. |

---

## 2. Exact Next Actions Required Before Production Sign-Off
1. Fix [firestore.rules#L227](file:///c:/Users/lgane/stayco-monrep/firestore.rules#L227) (`status in ['confirmed', 'completed']`) so completed-stay guests can submit reviews cleanly.
2. Update [bookingRegression.test.ts](file:///c:/Users/lgane/stayco-monrep/functions/tests/bookingRegression.test.ts), [individualBooking.test.ts](file:///c:/Users/lgane/stayco-monrep/functions/tests/individualBooking.test.ts), and [authOtp.test.ts](file:///c:/Users/lgane/stayco-monrep/functions/tests/authOtp.test.ts) so `pnpm test` and Firebase Emulator suites pass **0 failed, 0 silent skips**.
3. Resolve SearchBar invalid-date (`checkOut <= checkIn`) silent drop, `"Phone: Not available"` fallback on `BookingDetailsPage`, `/account/bookings` `"Upcoming"`/`"Past"` date filter + property name display, Invoice vs Footer company entity consistency, and decide on enabling/removing `"Message Host"`.
4. Execute one full sandboxed/emulator or test-key Journey A/B/C (Hold → Razorpay Test Payment → Confirmation → Cancel → Test Refund) cleanly after the regression suite fixes pass `100%`.
