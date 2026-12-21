# Guest Functional Verification Report

---

## 1. Search Date Validation (`BUG-G-05`)
- **Files:** [SearchBar.tsx](file:///c:/Users/lgane/stayco-monrep/src/components/SearchBar.tsx), [MobileSearchSheet.tsx](file:///c:/Users/lgane/stayco-monrep/src/mobile/MobileSearchSheet.tsx), [availabilityService.ts](file:///c:/Users/lgane/stayco-monrep/src/services/availabilityService.ts)
- **Verified Behaviors:**
  - Setting Check-in (`2027-10-15`) dynamically updates Check-out `min` attribute to **`2027-10-16`**.
  - Entering reversed dates (`Check-out: 2027-10-12` < `Check-in: 2027-10-15`) or same-day dates **no longer wipes inputs silently**; renders inline `role="alert"` (`"Check-out must be after check-in."`) immediately and prevents search submission (`expect(onSearch).not.toHaveBeenCalled()` in unit tests; `expect(page).not.toHaveURL(/\/search\?/)` in Playwright desktop & mobile).
  - Entering valid dates submits `checkIn` + `checkOut` cleanly to `/search`.
- **Evidence:** `SearchBar.test.tsx` (`3/3 PASS`), `availabilityService.test.ts` (`6/6 PASS`), Playwright `e2e/public-flow.spec.ts` desktop + mobile (`PASS`).

---

## 2. Mobile OTP Verification & Env Safety (`BUG-G-04`)
- **File:** [functions/tests/authOtp.test.ts](file:///c:/Users/lgane/stayco-monrep/functions/tests/authOtp.test.ts)
- **Verified Behaviors:**
  - Valid OTP resolves verified roles & destination (`app: "host"`, `path: "/host/dashboard"`).
  - Invalid OTP throws `permission-denied`.
  - Expired OTP throws `deadline-exceeded`.
  - Resend within 1-minute cooldown throws `resource-exhausted`.
  - Disabled Firebase Auth user throws `permission-denied`.
  - Missing `GCLOUD_PROJECT` and `APP_BASE_URL` continues failing closed (`"Firebase project is not configured."`).
- **Evidence:** `authOtp.test.ts` (`9/9 PASS`).

---

## 3. My Bookings Tabs & Property Name Display (`BUG-G-07`)
- **File:** [AccountBookingsPage.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/AccountBookingsPage.tsx), [AccountBookingsPage.test.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/AccountBookingsPage.test.tsx)
- **Verified Behaviors:**
  - Future confirmed stays, active stays, and checkout-day (`checkOut === indiaToday`) stays remain under **Upcoming**.
  - Past-dated confirmed stays (`checkOut < indiaToday` in `Asia/Kolkata`) and `completed` stays classify cleanly under **Past**.
  - `cancelled`, `cancelled_by_guest`, `cancelled_by_owner`, `owner_rejected`, `expired`, `payment_failed`, `refund_pending`, and `refunded` classify under **Cancelled**.
  - Pre-confirmation holds (`requested`, `owner_accepted`, `payment_pending`, `payment_processing`) classify under **Upcoming**.
  - Property titles missing on `bookings/{id}` are batch-loaded from `properties/{propertyId}` with safe `"StayCo booking"` fallback when deleted/unavailable.
- **Evidence:** `AccountBookingsPage.test.tsx` (`4/4 PASS` + full `pnpm test` PASS).

---

## 4. Confirmed Booking Contact Display & Review UI (`BUG-G-01` & `BUG-G-08`)
- **Files:** [BookingDetailsPage.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx), [MobileBookingPass.tsx](file:///c:/Users/lgane/stayco-monrep/src/mobile/MobileBookingPass.tsx), [BookingDetailsPage.test.ts](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.test.ts)
- **Verified Behaviors:**
  - `"Phone: Not available"` placeholder eliminated without exposing private host phone numbers. Displays `Phone:` `tel:` link when permitted & configured; falls back cleanly to `Support email:` `mailto:` link or `/contact` Help link.
  - Review check & trigger run consistently for paid `confirmed` and paid `completed` stays; hidden for unpaid or cancelled/refunded stays.
- **Evidence:** `BookingDetailsPage.test.ts` (`5/5 PASS`).

---

## 5. Guest Separated-App Isolation, Accessibility & Branding (`BUG-G-11`, `BUG-G-13`, `BUG-G-14`)
- **Verified Behaviors:**
  - `<link rel="icon" type="image/svg+xml" href="/brand/StayCo-no-tagline.svg" />` present in `index.html` and all 4 `apps/*-web/index.html` shells; Playwright confirms `0` HTTP `>= 400` responses (no `/favicon.ico` 404).
  - Separated `dist/guest-web` isolates `/host/*` and `/admin/*` with `404 Page not found`; unified dev origin keeps `/login` redirect tests intact.
  - `@a11y login page` awaits lazy chunk heading visibility before running Axe, resolving the parallel CPU load flake (`42/42` Playwright PASS across desktop + mobile).
- **Evidence:** `e2e/public-flow.spec.ts` + `e2e/auth-flows.spec.ts` + `e2e/guest-flows.spec.ts` + `e2e/communication-flows.spec.ts` (**42/42 PASS**) & `e2e/multi-app-separation.spec.ts` (**10/10 PASS**).
