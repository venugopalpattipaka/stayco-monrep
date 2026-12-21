# Bug-by-Bug Remediation Details

---

## BUG-G-01 — Completed Booking Review Permission
- **Original Bug ID:** `BUG-G-01` (P1)
- **Root Cause:** [firestore.rules#L227](file:///c:/Users/lgane/stayco-monrep/firestore.rules#L227) required `booking.status == 'confirmed'`, blocking `"completed"` bookings with `PERMISSION_DENIED` even though [BookingDetailsPage.tsx#L630](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx#L630) and [MobileBookingPass.tsx#L387](file:///c:/Users/lgane/stayco-monrep/src/mobile/MobileBookingPass.tsx#L387) rendered review prompts for `"completed"`. Additionally, [BookingDetailsPage.tsx#L130](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx#L130) only checked `checkBookingHasReview` for `"completed"`, missing `"confirmed"`, and neither UI nor rules explicitly rejected a booking with unpaid `paymentStatus`.
- **Files Changed:** `firestore.rules`, `src/pages/BookingDetailsPage.tsx`, `src/mobile/MobileBookingPass.tsx`, `src/services/firestore.rules.test.ts`, `src/pages/BookingDetailsPage.test.ts`.
- **Exact Correction:**
  - Updated `firestore.rules` `/reviews/{id}` `allow create` rule to accept `status in ['confirmed', 'completed']` and require `!('paymentStatus' in booking.data) || booking.data.paymentStatus == 'paid'`.
  - Updated `BookingDetailsPage.tsx` `useEffect` (`confirmed || completed`) and computed `isReviewEligible` matching rules, passing `canReview={isReviewEligible}` to `MobileBookingPass.tsx`.
  - Expanded `firestore.rules.test.ts` and `BookingDetailsPage.test.ts` to assert confirmed eligible, completed eligible, duplicate overwrite denial, cancelled denial, unpaid (`payment_pending` and `confirmed + pending`) denial, wrong property denial, pre-approved status denial, unauthenticated denial, and cross-guest denial.
- **Tests Executed & Result:**
  - `firestore.rules.test.ts` (Emulator): **17 / 17 PASS**.
  - `BookingDetailsPage.test.ts` (Vitest): **5 / 5 PASS**.
- **Remaining Risk:** None within review rules; staging/production requires deploying `firestore.rules` (`firebase deploy --only firestore:rules`) after client sign-off.
- **Status:** **FIXED**

---

## BUG-G-02 — Payment and Webhook Automated Regression Tests (`bookingRegression.test.ts`)
- **Original Bug ID:** `BUG-G-02` (P1)
- **Root Cause:** After StayCo eliminated the 8% platform service fee (`serviceFee = 0`, `DEFAULT_PLATFORM_COMMISSION_PERCENT = 0`), a 2-night ₹1,000/night booking totals `₹2,000` (`200000` paise). [functions/tests/bookingRegression.test.ts](file:///c:/Users/lgane/stayco-monrep/functions/tests/bookingRegression.test.ts) still hardcoded legacy `216000` paise in expected DB values and mock Razorpay capture/webhook payloads, causing `assertCapturedPayment` to reject mock payloads cleanly with HTTP `500`.
- **Files Changed:** `functions/tests/bookingRegression.test.ts`.
- **Exact Correction:** Aligned all 5 mock `216000` amount references to `200000` (`2 nights × ₹1000 × 100 paise`) across captured Razorpay payment verification, late-expiry refund queueing, webhook `payment.captured` idempotency, and out-of-order `payment.failed` protection without altering production calculation code.
- **Tests Executed & Result:** `npx vitest run functions/tests/bookingRegression.test.ts` & full `pnpm test`: **8 / 8 PASS**.
- **Remaining Risk:** None in unit tests; live staging Razorpay checkout card execution remains gated pending explicit approval.
- **Status:** **FIXED**

---

## BUG-G-03 — Individual Booking Regression Tests & Hardcoded Port `18088` (`individualBooking.test.ts`)
- **Original Bug ID:** `BUG-G-03` (P1)
- **Root Cause:** Four assertions hardcoded removed 8% fee values (`2160`, `108000`, `216000`) instead of `2000`, `100000`, `200000`. Additionally, line 10 strictly aborted unless `FIRESTORE_EMULATOR_HOST === "127.0.0.1:18088"`, failing standard `firebase emulators:exec` runs on `firebase.json` port `8080`.
- **Files Changed:** `functions/tests/individualBooking.test.ts`.
- **Exact Correction:**
  - Updated port safety guard to permit any valid local loopback emulator (`/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/`) while still rejecting remote hosts, and honored `process.env.GCLOUD_PROJECT || "demo-stayo-rules-test"`.
  - Updated the 4 booking total & refund assertions to `2000`, `100000` (`50%` flexible cancellation tier), `200000`, and `200000`.
- **Tests Executed & Result:** Combined `firebase emulators:exec --project=demo-stayco-local --only firestore`: **47 / 47 PASS** (memory + all 19 emulator concurrency & expiry deadline tests).
- **Remaining Risk:** None.
- **Status:** **FIXED**

---

## BUG-G-04 — Mobile OTP Verification Unit Test Env Setup (`authOtp.test.ts`)
- **Original Bug ID:** `BUG-G-04` (P1)
- **Root Cause:** `verifyMobileOtp` calls `finalizeOtpSignIn` → `configuredAppOrigins()` → `emailSite()` in [functions/src/environmentSafety.ts#L54](file:///c:/Users/lgane/stayco-monrep/functions/src/environmentSafety.ts#L54), which intentionally fails closed unless `GCLOUD_PROJECT` or `APP_BASE_URL` is configured. `functions/tests/authOtp.test.ts` omitted those test environment stubs.
- **Files Changed:** `functions/tests/authOtp.test.ts`.
- **Exact Correction:** Added scoped `vi.stubEnv("GCLOUD_PROJECT", "stayco-test")` and `vi.stubEnv("APP_BASE_URL", "https://stayco.app")` inside the OTP verification test (cleaned via existing `afterEach(() => vi.unstubAllEnvs())`) plus `destination` assertions and explicit negative specs for invalid OTP, expired OTP, resend cooldown (`resource-exhausted`), disabled auth account (`permission-denied`), and fail-closed unconfigured env error (`"Firebase project is not configured."`).
- **Tests Executed & Result:** `npx vitest run functions/tests/authOtp.test.ts` & full `pnpm test`: **9 / 9 PASS**.
- **Remaining Risk:** Production fail-closed guarantees preserved intact.
- **Status:** **FIXED**

---

## BUG-G-05 — Search Date Validation & Silent Date Wipe (`SearchBar.tsx`, `MobileSearchSheet.tsx`)
- **Original Bug ID:** `BUG-G-05` (P2)
- **Root Cause:** [SearchBar.tsx](file:///c:/Users/lgane/stayco-monrep/src/components/SearchBar.tsx) cleared `checkIn` / `checkOut` state back to `""` directly inside `onChange` whenever `value < checkIn || value < today`, stripping invalid inputs so form submission saw empty dates (`validateSearchDateRange(checkIn, "", today) === null`) and navigated silently. Additionally, `#stay-check-out` used `min={checkIn || today}` allowing same-day `min` despite requiring overnight stays, and `validateSearchDateRange` ignored single past `checkIn` or `checkOut <= today` when the companion date was blank.
- **Files Changed:** `src/components/SearchBar.tsx`, `src/mobile/MobileSearchSheet.tsx`, `src/services/availabilityService.ts`, `src/components/SearchBar.test.tsx`, `src/services/availabilityService.test.ts`, `e2e/public-flow.spec.ts`.
- **Exact Correction:**
  - Removed silent `onChange` state erasure in `SearchBar.tsx`; preserved typed date values and ran `validateSearchDateRange` live on change + submit so `role="alert"` renders immediately and invalid submissions are blocked.
  - Updated `#stay-check-out` (and `MobileSearchSheet` checkout) `min` dynamically via `addIndiaDays(checkIn >= today ? checkIn : today, 1)`.
  - Updated `validateSearchDateRange` to catch past standalone `checkIn` / `checkOut <= today` while allowing empty optional dates.
- **Tests Executed & Result:** `SearchBar.test.tsx` (**3/3 PASS**), `availabilityService.test.ts` (**6/6 PASS**), Playwright `e2e/public-flow.spec.ts` desktop + mobile (**6/6 PASS** across 2 browser engines).
- **Remaining Risk:** Native browser `<input type="date">` keyboard UX varies slightly by Chromium locale; backend validation remains authoritative.
- **Status:** **FIXED**

---

## BUG-G-06 — GST Calculation & Statutory Slab Confirmation
- **Original Bug ID:** `BUG-G-06` (P2)
- **Root Cause:** Inspection across [IndividualUnitPicker.tsx](file:///c:/Users/lgane/stayco-monrep/src/components/IndividualUnitPicker.tsx), [CheckoutPage.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/CheckoutPage.tsx), [functions/src/individualBooking.ts](file:///c:/Users/lgane/stayco-monrep/functions/src/individualBooking.ts), [functions/src/index.ts](file:///c:/Users/lgane/stayco-monrep/functions/src/index.ts), and [GuestBookingInvoice.tsx](file:///c:/Users/lgane/stayco-monrep/src/GuestBookingInvoice.tsx) confirmed that **all pricing layers apply the same configured `property.taxPercent`** (`Math.round(taxable * property.taxPercent / 100)`). What remains unverified is the **statutory Indian GST SAC `996311` business policy**: whether properties can configure flat rates like `8%` (used on staging `vrukshavihaar`) vs automatic tariff-tier GST slabs (`0%` / `12%` / `18%` based on nightly rate & host GST registration).
- **Files Changed:** None (intentionally left `property.taxPercent` logic intact; per Rule 12, never invent tax rates).
- **Tests Executed & Result:** Existing pricing & invoice suites (`pricing.test.ts`, `pricing.extended.test.ts`, `GuestBookingInvoice.test.tsx`, `addOns.test.tsx`) **PASS**.
- **Remaining Risk:** Potential statutory GST compliance exposure on properties above ₹7,500/night if automatic tariff slabs are required legally.
- **Status:** **PARTIALLY FIXED / BLOCKED** (Code consistency verified; tax policy requires Client / Chartered Accountant sign-off).

---

## BUG-G-07 — Upcoming / Past Booking Classification & Property Names (`AccountBookingsPage.tsx`)
- **Original Bug ID:** `BUG-G-07` (P2)
- **Root Cause:** [AccountBookingsPage.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/AccountBookingsPage.tsx) filtered tabs solely by `booking.status`, ignoring `booking.checkOut` vs IST `today`, omitting `payment_pending`, `completed`, `cancelled_by_guest`, `cancelled_by_owner`, `refund_pending`, `refunded`, and `payment_failed`. In addition, bookings created without denormalized `propertyName` rendered generic `"StayCo booking"`.
- **Files Changed:** `src/pages/AccountBookingsPage.tsx`, `src/pages/AccountBookingsPage.test.tsx`.
- **Exact Correction:**
  - Exported pure `classifyBookingTab` + `getIndiaTodayDate` (`Asia/Kolkata`): moves `"completed"` and `"confirmed"` stays with `checkOut < todayIso` into `"past"`, retains current/checkout-day (`checkOut >= todayIso`) & pre-confirmation holds in `"active"` (`Upcoming`), and classifies all cancellation/rejection/expiry/refunded/payment_failed statuses cleanly under `"cancelled"`.
  - Added batched lookup of missing `propertyId` titles from `properties/{propertyId}` with graceful `"StayCo booking"` fallback when deleted/unavailable.
- **Tests Executed & Result:** `AccountBookingsPage.test.tsx` (**4/4 PASS**) & full `pnpm test` (**PASS**).
- **Remaining Risk:** None locally; verified via mocked Firestore snapshots + live code review (live staging `/account/bookings` re-verify awaits staging deploy).
- **Status:** **FIXED**

---

## BUG-G-08 — Confirmed Booking Contact Phone Fallback (`BookingDetailsPage.tsx`, `MobileBookingPass.tsx`)
- **Original Bug ID:** `BUG-G-08` (P2)
- **Root Cause:** Public `properties/{id}` intentionally omits private host phone numbers (`business.supportPhone` is also empty `""` unless `VITE_PUBLIC_SUPPORT_PHONE` is configured), causing [BookingDetailsPage.tsx#L557](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx#L557) to print `"Phone: Not available"`.
- **Files Changed:** `src/pages/BookingDetailsPage.tsx`, `src/mobile/MobileBookingPass.tsx`, `src/pages/BookingDetailsPage.test.ts`.
- **Exact Correction:** Removed `"Phone: Not available"` without exposing private owner/host PII; renders clickable `tel:` link only when `propertyPhone` is permitted & configured, otherwise displays clickable `Support email:` (`mailto:`) or `<Link to="/contact">Contact StayCo Support</Link>` fallback.
- **Tests Executed & Result:** `BookingDetailsPage.test.ts` (**5/5 PASS**), `mobileUi.test.tsx` (in full `pnpm test`: **PASS**).
- **Remaining Risk:** Setting `VITE_PUBLIC_SUPPORT_PHONE` remains optional env configuration if client wants a dedicated support helpline displayed.
- **Status:** **FIXED**

---

## BUG-G-10 — Legal Company Entity Mismatch
- **Original Bug ID:** `BUG-G-10` (P2)
- **Root Cause:** [GuestBookingInvoice.tsx#L533-L541](file:///c:/Users/lgane/stayco-monrep/src/GuestBookingInvoice.tsx#L533-L541) hardcodes `"StayCo Technologies Private Limited"` (`18 Residency Road, Bengaluru`, GSTIN `29AABCS1234F1ZQ`), while [Footer.tsx#L72](file:///c:/Users/lgane/stayco-monrep/src/components/Footer.tsx#L72) and [AboutPage.tsx#L70](file:///c:/Users/lgane/stayco-monrep/src/pages/AboutPage.tsx#L70) state `"Staycation Infra Solutions LLP"`, `.env` uses `@staycationinfra.com`, and `VITE_PUBLIC_LEGAL_ENTITY` is unset.
- **Files Changed:** None (Safety Rule 12: never invent or independently select a legal corporate entity / GSTIN).
- **Tests Executed & Result:** Static inspection across `src/`.
- **Remaining Risk:** Official Tax Invoices display an unconfirmed corporate name / placeholder GSTIN until client legal details are confirmed.
- **Status:** **BLOCKED**

---

## BUG-G-11 — Playwright Auth Flows Separated-App Routing & Parallel Mobile A11y Flake
- **Original Bug ID:** `BUG-G-11` (P2)
- **Root Cause:**
  1. `e2e/auth-flows.spec.ts` asserted `/host/dashboard` and `/admin` redirect to `/login` even under `STAYCO_PREVIEW=1` (`dist/guest-web`, where Host/Admin routes intentionally render `NotFoundPage` 404).
  2. `@a11y login page` ran `new AxeBuilder({ page }).analyze()` right after `page.goto("/login")` before the `React.lazy(() => import("./LoginPage"))` chunk finished hydrating under 4-worker parallel CPU load.
- **Files Changed:** `e2e/auth-flows.spec.ts`.
- **Exact Correction:** Updated host/admin route tests to assert `"Page not found"` 404 isolation when `STAYCO_PREVIEW === "1"` (separated `guest-web`) while preserving `/login` redirect checks on unified dev origin, and added `await expect(page.getByRole("heading", { name: /Sign in|Welcome back/i })).toBeVisible();` before Axe scan on `/login`.
- **Tests Executed & Result:** Combined Playwright E2E sweep (`42/42 PASS` desktop + mobile) + `multi-app-separation.spec.ts` (`10/10 PASS`).
- **Remaining Risk:** None.
- **Status:** **FIXED**

---

## BUG-G-12 & BUG-G-13 — Local Protocol Documentation & Missing Favicon
- **Original Bug IDs:** `BUG-G-12`, `BUG-G-13` (P3)
- **Root Cause:** Local Vite config (`vite.config.ts`) runs plain HTTP on `8443` (`http://localhost:8443`), and none of the HTML entrypoints defined `<link rel="icon">`, causing browsers to request `/favicon.ico` and log 404 console errors.
- **Files Changed:** `index.html`, `apps/guest-web/index.html`, `apps/host-web/index.html`, `apps/admin-web/index.html`, `apps/support-web/index.html`, `e2e/public-flow.spec.ts`.
- **Exact Correction:** Documented `http://localhost:8443` as the accurate local Vite protocol; added `<link rel="icon" type="image/svg+xml" href="/brand/StayCo-no-tagline.svg" />` (reusing existing StayCo brand asset) across all 5 HTML shells.
- **Tests Executed & Result:** `public-flow.spec.ts` (`homepage serves StayCo favicon without 404`, desktop + mobile **PASS**, `0` 4xx/5xx responses).
- **Remaining Risk:** None.
- **Status:** **FIXED**

---

## BUG-G-14 — Baseline Formatting Check & `IndividualUnitPicker.test.tsx` Parallel Timeout
- **Original Bug ID:** `BUG-G-14` (P3)
- **Root Cause:**
  1. `oxfmt --check .` fails on 516 untouched pre-existing repository files (because no `.oxfmtrc` matches existing CRLF/style conventions across historical files); all 22 remediation-modified files pass `oxfmt --check`.
  2. `IndividualUnitPicker.tsx:404` uses a `120ms` availability fetch debounce, so under 80-file parallel Vitest CPU contention, `screen.findByText(/unitId=a/)`'s default `1000ms` timeout occasionally expired in `IndividualUnitPicker.test.tsx`.
- **Files Changed:** `src/components/IndividualUnitPicker.test.tsx` (+ formatting via `npx oxfmt` strictly on remediation-touched files).
- **Exact Correction:** Set `{ timeout: 4000 }` on `findByText(/unitId=a/)` and `findByText(/Your selected unit is no longer available/)` in `IndividualUnitPicker.test.tsx`; formatted only files touched by this remediation (`BUG-G-14` baseline files left untouched).
- **Tests Executed & Result:** `npx vitest run src/components/IndividualUnitPicker.test.tsx` (**10/10 PASS**), full `pnpm test` (`469/469` executed tests **PASS**, **0** parallel flakes), `npx oxfmt --check` on all changed files (**PASS**).
- **Remaining Risk:** Full-repo `pnpm format:check` continues to fail (`516` untouched baseline files) until an explicit repository formatting decision is approved.
- **Status:** **FIXED** (Targeted Scope)
