# StayCo Guest Module Independent QA Retest — Executive Summary

**Execution Window:** `2026-12-20 09:59 IST – 10:35 IST`  
**Primary Environments Verified:**
- Local Guest Web Dev Server: `http://localhost:8443` (`guest-web`, connected to Firebase staging `stayo-staging`) *(Note: `https://localhost:8443` failed with `net::ERR_SSL_PROTOCOL_ERROR` because Vite serves HTTP locally)*
- Deployed Staging Guest Web: `https://stayo-staging.web.app` (signed-in read-only Guest session `Ganesh Labhana` / `GU0000008`)
- Built Preview Server: `http://127.0.0.1:4173` (`dist/guest-web` via Playwright)
- Isolated Firestore Emulator: `demo-stayco-local` (security rules & concurrency tests)
- In-Memory Backend Unit Harness: Vitest (`functions/tests/*`)
**Browser Used:** Google Chrome `159.0.0.0` (Windows 10/11 x64) + Playwright Chromium Desktop & iPhone 13 Mobile  
**Code Changes Made:** None (strict read-only source verification per QA rule 1)

---

## 1. Overall Scorecard & Coverage Accounting

| Category | Executed / Covered Scenarios | Passed | Failed | Blocked (Safety / External / Missing Seed) | Not Tested (Unsupported Browser / Live Prod) |
|---|---:|---:|---:|---:|---:|
| **Phase 0 – Environment & Precheck** | 5 | 4 | 1 (`https://localhost:8443` TLS mismatch) | 0 | 0 |
| **Phase 2 – Homepage & Discovery** | 11 | 9 | 2 (`2.9` checkout < checkin silent drop, `2.10` same-day silent drop) | 0 | 0 |
| **Phase 3 – Search, Filters & Sorting** | 10 | 10 | 0 | 0 | 0 |
| **Phase 4 – Property Details & GST Card** | 6 | 5 | 1 (`4.5` flat `8%` preview GST estimate discrepancy) | 0 | 0 |
| **Phase 5 – Guest Authentication (Positive + Negative)** | 10 | 9 (`5.1–5.8`, unit Login OTP/Google) | 1 (`authOtp.test.ts` mobile OTP verify fails without `GCLOUD_PROJECT`) | 2 (Live Phone/Email OTP send in Chrome avoided to prevent external cost/rate limit) | 0 |
| **Phase 6 – Booking Dates & Availability** | 12 (UI + backend tests) | 10 | 2 (UI homepage search silent invalid-date drop; stale backend fee expectation) | 2 (Live staging two-session UI double-book avoided to protect staging inventory; verified in `phase5QaAndLoad` concurrency test) | 0 |
| **Phase 7 & 8 – Booking Lifecycle, Expiry Race & Razorpay** | 18 (code + automated + static UX) | 9 | 8 (`bookingRegression.test.ts` 4 failed, `individualBooking.test.ts` 4 failed due to commission-removal fixture drift & amount check) | 5 (Live Razorpay test payment/webhook & live hold creation in staging UI) | 0 |
| **Phase 9 – Booking Confirmation & Notifications** | 8 (automated + read-only DB/UI) | 8 | 0 | 2 (Live external SMS/Email/WhatsApp dispatch) | 0 |
| **Phase 10 – My Bookings & Booking Management** | 9 | 7 | 2 (`Upcoming` shows past-dated confirmed bookings; list card title `"StayCo booking"`) | 0 | 0 |
| **Phase 11 – Cancellation & Refund** | 6 (code + automated + rules) | 3 | 2 (`individualBooking.test.ts` 2 cancellation tests fail expecting `216000` vs `200000`) | 4 (Live UI cancellation & Razorpay test refund) | 0 |
| **Phase 12, 13 & 14 – Check-in, During-Stay & Check-out** | 14 | 11 | 3 (`Phone: Not available` on detail view; `Message Host` commented out; Invoice vs Footer legal entity mismatch) | 3 (Live operational Host check-in/check-out trigger) | 0 |
| **Phase 15 – Reviews & Ratings** | 5 (UI + `firestore.rules`) | 4 | 1 (`firestore.rules:227` blocks reviews when booking `status == "completed"`) | 1 (Live UI review submit write) | 0 |
| **Phase 16 & 17 – Profile & Wishlist** | 7 | 7 | 0 | 2 (Destructive profile/wishlist writes skipped to protect user data) | 0 |
| **Phase 18 – Security & Authorization** | 19 (Chrome + Firestore Rules Emulator) | 19 | 0 | 0 | 0 |
| **Phase 19 – Performance Benchmarking** | 7 dev routes + 12 preview Playwright benchmarks | — (recorded metrics; dev LCP `1056–6600ms`, preview FCP `368–2688ms`) | 0 | 0 | 1 (Live production RUM/monitoring) |
| **Phase 20 – Responsive & Cross-Device (9 Viewports)** | 36 viewport/page matrices + 3 mobile interactions | 39 | 0 | 0 | 0 |
| **Phase 21 – Browser & Accessibility** | 8 (`@a11y` Axe + Chrome) | 7 | 1 (`[mobile] @a11y login` flaked/failed in 4-worker parallel run; passed `4.5s` isolated) | 0 | 3 (Edge, Firefox, Real Safari/iOS) |
| **Phase 22 – Network, Failure & Recovery** | 4 | 4 | 0 | 0 | 0 |
| **TOTAL** | **190 discrete checks verified** (+518 Vitest + 17 Rules + 62 Playwright) | **156** | **24** (across browser UX + automated test failures) | **19** (live writes/external providers) | **4** |

> **Scenario Denominator:** `190` discrete Guest QA scenarios across Phases 0–22 (excluding unexecuted live-write transactions & unsupported OS browsers = `23` blocked/not-tested; executed directly = `167 / 190` = **87.9%** direct execution coverage, complemented by `518` Vitest assertions + `17` Firestore Rules specs + `62` Playwright specs).

---

## 2. Key Highlights & Critical Risks

- **Security & Isolation Passed Strongly:** Unauthenticated redirects, cross-guest booking isolation (`/booking/unauthorized_other_guest_999`), Role isolation on `guest-web` (`/host/dashboard` & `/admin` return 404), XSS escaping, clean local/session storage, and `17/17` Firestore Emulator security rules passed without failure.
- **Responsive Design Passed Across All 9 Viewports:** Zero horizontal overflow (`scrollWidth <= innerWidth`) across `36/36` viewport/page combinations (`360×800` through `1920×1080`) plus mobile menu, filter drawer, and unit picker sticky CTA interactions.
- **High-Priority Defects Identified (P1):**
  1. **Automated Booking & Payment Regression Suite Broken (`8` failures):** `bookingRegression.test.ts` (4 failures) and `individualBooking.test.ts` (4 failures + 37 skipped emulator specs) fail because payment fixture amounts still expect the removed 8% commission (`2160`/`216000` vs `2000`/`200000`), causing `assertCapturedPayment` to reject mock captures with HTTP `500`.
  2. **`authOtp.test.ts` Failure (`verifies mobile OTP`):** Throws `Error: Firebase project is not configured` when `GCLOUD_PROJECT`/`APP_BASE_URL` is absent in test runtime.
  3. **Review Creation Blocked on `"completed"` Bookings (`firestore.rules:227`):** `BookingDetailsPage.tsx` invites reviews on `"completed"` bookings, but `firestore.rules:227` only allows `status == 'confirmed'`.
- **Medium-Priority UX Gaps (P2):**
  - SearchBar silently drops invalid date ranges (`checkOut <= checkIn`) with zero validation feedback.
  - `IndividualUnitPicker` unauthenticated preview card shows flat `Estimated GST (8%)` regardless of unit tariff tier.
  - `AccountBookingsPage` keeps past-dated confirmed bookings in `"Upcoming"` and labels cards generically `"StayCo booking"`.
  - Confirmed booking detail shows `"Phone: Not available"`, `"Message Host"` CTA is commented out (`BookingDetailsPage.tsx:424`), and Tax Invoice displays `"StayCo Technologies Private Limited"` vs footer `"Staycation Infra Solutions LLP"`.
- **Final Production Readiness Decision:** **`NOT READY – HIGH PRIORITY ISSUES`** (see [GUEST_PRODUCTION_READINESS_DECISION.md](file:///c:/Users/lgane/stayco-monrep/docs/qa/guest-retest/GUEST_PRODUCTION_READINESS_DECISION.md)).
