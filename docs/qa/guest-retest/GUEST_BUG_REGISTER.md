# Guest Module Independent QA Retest — Bug Register (Phase 25)

No source code was modified during this QA execution (per Safety Rules 1–2). Every bug below is verified from real tool output, source code, or live Chrome DevTools execution.

---

## Summary Counts
- **P0 – Critical:** `0` verified runtime double-booking / payment corruption issues *(note: `bookingRegression.test.ts` & `individualBooking.test.ts` have 8 automated test failures logged under P1 release gates)*
- **P1 – High:** `4`
- **P2 – Medium:** `7`
- **P3 – Low:** `3`

---

## Detailed Bug Register

### BUG-G-01 — Review Creation Blocked by Firestore Rules Once Booking Is `"completed"`
- **Severity:** **P1 – High**
- **Page / Route / File:** [src/pages/BookingDetailsPage.tsx#L630](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx#L630), [firestore.rules#L227](file:///c:/Users/lgane/stayco-monrep/firestore.rules#L227)
- **Steps to Reproduce:** Complete a booking (`booking.status === "completed"`), open `/booking/:bookingId`, click `"Write a Review"`, submit form (`reviews/rev_{bookingId}_{userId}`).
- **Expected Result:** Eligible completed-stay Guests can submit a review cleanly.
- **Actual Result:** UI shows `"Write a Review"` for `booking.status === "confirmed" || booking.status === "completed"`, **but `firestore.rules:227` strictly requires `status == 'confirmed'`**, causing `PERMISSION_DENIED` on `"completed"` bookings.
- **Environment:** Repository Firestore Rules + Web App.
- **Recommended Correction:** Allow `status in ['confirmed', 'completed']` in [firestore.rules#L227](file:///c:/Users/lgane/stayco-monrep/firestore.rules#L227) and add a rule test in `firestore.rules.test.ts`.

### BUG-G-02 — Booking & Payment Webhook Automated Regression Tests Fail After Commission Removal (`bookingRegression.test.ts`)
- **Severity:** **P1 – High**
- **Page / Route / File:** [functions/tests/bookingRegression.test.ts#L195](file:///c:/Users/lgane/stayco-monrep/functions/tests/bookingRegression.test.ts#L195), [functions/src/index.ts#L1409](file:///c:/Users/lgane/stayco-monrep/functions/src/index.ts#L1409)
- **Steps to Reproduce:** Run `pnpm test` (`vitest run functions/tests/bookingRegression.test.ts`).
- **Expected Result:** Payment capture verification, webhook `payment.captured` idempotency, late capture expiry refund, and out-of-order `payment.failed` protection tests pass.
- **Actual Result:** `4 / 8` tests fail (`200000 !== 216000`, `Payment is not captured for this booking`, HTTP `500` instead of `200`) because test fixtures still hardcode the removed 8% platform fee (`216000`).
- **Recommended Correction:** Update `bookingRegression.test.ts` fixture totals/payment payloads to `200000` (0% commission) and verify full CI pass.

### BUG-G-03 — Individual Booking Automated Regression Tests Fail & Emulator Tests Require Hardcoded Port `18088` (`individualBooking.test.ts`)
- **Severity:** **P1 – High**
- **Page / Route / File:** [functions/tests/individualBooking.test.ts#L9-L12](file:///c:/Users/lgane/stayco-monrep/functions/tests/individualBooking.test.ts#L9-L12)
- **Steps to Reproduce:** Run `pnpm test` or `firebase emulators:exec ... "npx vitest run functions/tests/individualBooking.test.ts"`.
- **Expected Result:** Hold, cancellation policy snapshot, cancellation permission, and emulator concurrency tests pass under standard emulator/CI run.
- **Actual Result:** `4` memory-mode assertions fail expecting `2160`/`108000`/`216000`; `37` emulator tests skip cleanly unless run manually with `FIRESTORE_EMULATOR_HOST=127.0.0.1:18088` and abort on default emulator port (`8080`).
- **Recommended Correction:** Update unit assertions to `0%` commission totals (`2000`/`100000`/`200000`) and honor standard `FIRESTORE_EMULATOR_HOST` from `firebase emulators:exec`.

### BUG-G-04 — Mobile OTP Verification Unit Test Fails Without `GCLOUD_PROJECT` (`authOtp.test.ts`)
- **Severity:** **P1 – High**
- **Page / Route / File:** [functions/tests/authOtp.test.ts](file:///c:/Users/lgane/stayco-monrep/functions/tests/authOtp.test.ts), [functions/src/environmentSafety.ts#L54](file:///c:/Users/lgane/stayco-monrep/functions/src/environmentSafety.ts#L54)
- **Steps to Reproduce:** Run `npx vitest run functions/tests/authOtp.test.ts`.
- **Expected Result:** `verifyMobileOtp` unit test resolves cleanly.
- **Actual Result:** `Error: Firebase project is not configured.` thrown in `emailSite()` when `configuredAppOrigins()` executes during OTP verification test without stubbed `GCLOUD_PROJECT`/`APP_BASE_URL`.
- **Recommended Correction:** Stub `APP_BASE_URL` / `GCLOUD_PROJECT` in `authOtp.test.ts` (matching `notifications.test.ts`) or provide a safe fallback inside test runs.

### BUG-G-05 — SearchBar Silently Drops Invalid Date Ranges (`checkOut <= checkIn`) Without Error Feedback
- **Severity:** **P2 – Medium**
- **Page / Route:** `/`, `/search` (`SearchBar`)
- **Scenario ID:** `HOME-08`, `HOME-09`
- **Steps to Reproduce:** Enter `Check-in: 2026-12-26`, `Check-out: 2026-12-24` (or equal `2026-12-26` / `2026-12-26`) on `/` and click `Search`.
- **Expected Result:** Inline validation message or datepicker constraint (`checkOut` min constrained after `checkIn`) explains check-out must follow check-in (or supports same-day where allowed).
- **Actual Result:** `#stay-check-out` keeps `min="2026-12-20"`, submit strips both `checkIn` and `checkOut`, and navigates to `/search?guests=2&view=grid&adults=2` silently with zero warning.

### BUG-G-06 — Unauthenticated Unit Selection Card Uses Flat `8%` Estimated GST Across Higher Tariff Tiers
- **Severity:** **P2 – Medium**
- **Page / Route:** `/properties/vrukshavihaar` ([src/components/IndividualUnitPicker.tsx](file:///c:/Users/lgane/stayco-monrep/src/components/IndividualUnitPicker.tsx))
- **Scenario ID:** `PROP-04` (`steps/420/media_0.png`)
- **Steps to Reproduce:** Open `/properties/vrukshavihaar?checkIn=2026-12-26&checkOut=2026-12-28&guests=2` while signed out, select `2 BHK Cottage` (`₹14,400/night`).
- **Expected Result:** GST preview matches property GST configuration / applicable Indian GST slab clearly.
- **Actual Result:** `"Your selection"` displays `Estimated GST (8%)` from `property.taxPercent` (`8`), which could confuse Guests against actual Indian tariff slabs or if preview displays `8%` vs checkout computation.

### BUG-G-07 — Past Confirmed Bookings Stay Under `"Upcoming"` Tab & List Cards Show Generic `"StayCo booking"` Title
- **Severity:** **P2 – Medium**
- **Page / Route:** `/account/bookings` ([src/pages/AccountBookingsPage.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/AccountBookingsPage.tsx))
- **Scenario ID:** `LIFE-07` (`steps/2263/media_0.png`)
- **Steps to Reproduce:** Sign in to `https://stayo-staging.web.app/account/bookings` (`GU0000008`), inspect `Upcoming` and `Past` tabs.
- **Expected Result:** Confirmed stays with past `checkOut` dates (e.g., `2026-11-23`) appear under `Past` (or stay-date-aware bucket), and each card displays the property name (`Vruksha Vihaar Nature Stay`).
- **Actual Result:** Past-dated confirmed stays stay under `Upcoming` (tab filtering checks status only, not `checkOut < today`), `Past` shows `"No past bookings"`, and booking cards display `"StayCo booking"`.

### BUG-G-08 — Confirmed Booking Detail Shows `"Phone: Not available"` for Property Contact
- **Severity:** **P2 – Medium**
- **Page / Route:** `/booking/:bookingId` ([src/pages/BookingDetailsPage.tsx#L292](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx#L292))
- **Scenario ID:** `STAY-02` (`cceb3774`)
- **Steps to Reproduce:** Open confirmed booking `/booking/iu_8336cdf541ec38fdb8ff851faa6dac05` on `stayo-staging.web.app`.
- **Expected Result:** Confirmed guest sees valid host/property phone or fallback support phone (`+91...`).
- **Actual Result:** Property detail card renders `Phone: Not available` (because `publicPropertyRepository.getBySlug(booking.propertyId)` or property `phone` isn't populated, falling back only if `business.supportPhone` is non-empty — which appears empty in `business.ts`).

### BUG-G-09 — `"Message Host"` Button Commented Out on `BookingDetailsPage`
- **Severity:** **P2 – Medium**
- **Page / Route:** `/booking/:bookingId` ([src/pages/BookingDetailsPage.tsx#L424-L432](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx#L424-L432))
- **Scenario ID:** `STAY-04`
- **Actual Result:** In-app Guest ↔ Host chat button (`BookingChatDrawer`) is commented out on `/booking/:id`, leaving only `support@staycationinfra.com` under `Need Help?`.

### BUG-G-10 — Tax Invoice Displays `"StayCo Technologies Private Limited"` While Site Footer Says `"Staycation Infra Solutions LLP"`
- **Severity:** **P2 – Medium**
- **Page / Route:** `/booking-invoice` (`GuestBookingInvoice.tsx`)
- **Scenario ID:** `STAY-06` (`steps/2298/media_0.png`)
- **Actual Result:** Legal supplier/company entity name differs between official Tax Invoice and Footer terms/privacy notice.

### BUG-G-11 — Playwright `auth-flows.spec.ts` Fails Against Separated `guest-web` Build & Login Mobile `@a11y` Parallel Race
- **Severity:** **P2 – Medium**
- **File:** [e2e/auth-flows.spec.ts#L42-L91](file:///c:/Users/lgane/stayco-monrep/e2e/auth-flows.spec.ts#L42-L91)
- **Actual Result:** `4` role-redirect assertions expect single-origin redirect (`/host/dashboard` -> `/login`) instead of `guest-web` 404 isolation; `1` mobile `@a11y login page` run failed under 4-worker parallel load (passed cleanly standalone in `4.5s`).

### BUG-G-12 — Local Dev Server Uses HTTP (`http://localhost:8443`), Not HTTPS (`https://localhost:8443`)
- **Severity:** **P3 – Low**
- **Scenario ID:** `ENV-01`
- **Actual Result:** `https://localhost:8443` fails with `net::ERR_SSL_PROTOCOL_ERROR`; Vite dev server runs HTTP on port `8443`.

### BUG-G-13 — Missing `/favicon.ico` Asset (404 Console Error on Local Dev Load)
- **Severity:** **P3 – Low**
- **Scenario ID:** `ENV-04`
- **Actual Result:** `GET http://localhost:8443/favicon.ico [404]` logs 1 console error on initial load.

### BUG-G-14 — Repository `oxfmt --check .` Reports 524 Unformatted Files & `IndividualUnitPicker.test.tsx` Parallel Load Timing
- **Severity:** **P3 – Low**
- **Files:** `package.json` (`format:check`), [src/components/IndividualUnitPicker.test.tsx#L58](file:///c:/Users/lgane/stayco-monrep/src/components/IndividualUnitPicker.test.tsx#L58)
- **Actual Result:** `pnpm format:check` exited `1` (`524` files); `IndividualUnitPicker.test.tsx` line 58 timed out once during full 79-file parallel run (passed `10/10` isolated).
