# StayCo Guest QA Bug Remediation Summary

**Project:** `C:\Users\lgane\stayco-monrep`  
**Branch:** `stayco-015` (head commit `6fc2a91`)  
**Remediation Window:** `2026-12-20 10:50 IST – 11:32 IST`  
**Deployment Status:** No production or staging deployment executed (strictly local edits + local build/emulator/Playwright verification per Safety Rule 3).

---

## 1. Executive Bug Resolution Matrix

| Bug ID | Severity | Summary | Status | Key Verification Result |
|---|---|---|---|---|
| **BUG-G-01** | P1 High | Completed booking review permission & UI/Rules alignment (`firestore.rules:227`, `BookingDetailsPage.tsx`, `MobileBookingPass.tsx`) | **FIXED** | `firestore.rules.test.ts` **17/17 PASS** (Emulator); `BookingDetailsPage.test.ts` **5/5 PASS** |
| **BUG-G-02** | P1 High | Payment & webhook automated regression fixtures using legacy 8% commission (`bookingRegression.test.ts`) | **FIXED** | `functions/tests/bookingRegression.test.ts` **8/8 PASS** (included in full `pnpm test` `0` failures) |
| **BUG-G-03** | P1 High | Individual booking unit/emulator regression expectations & hardcoded port `18088` guard (`individualBooking.test.ts`) | **FIXED** | `functions/tests/individualBooking.test.ts` **47/47 PASS** (memory + Firestore Emulator `8080` & loopback guard) |
| **BUG-G-04** | P1 High | Mobile OTP verification unit test missing `GCLOUD_PROJECT`/`APP_BASE_URL` env stubs (`authOtp.test.ts`) | **FIXED** | `functions/tests/authOtp.test.ts` **9/9 PASS** (including invalid, expired, rate-limit, disabled user & fail-closed env check) |
| **BUG-G-05** | P2 Medium | `SearchBar` / `MobileSearchSheet` silently wiping invalid dates (`checkOut <= checkIn`) & missing next-day `min` | **FIXED** | `SearchBar.test.tsx` **3/3 PASS**; `availabilityService.test.ts` **6/6 PASS**; Playwright `public-flow.spec.ts` **2/2 PASS** (desktop + mobile) |
| **BUG-G-06** | P2 Medium | Statutory Indian GST slab vs property-configured `property.taxPercent` confirmation | **PARTIALLY FIXED / BLOCKED (Policy Confirmation)** | Code pipeline consistency verified across `IndividualUnitPicker`, `CheckoutPage`, `functions`, and `GuestBookingInvoice`; statutory SAC `996311` tariff-slab vs flat `property.taxPercent` decision **BLOCKED** pending Client / CA confirmation |
| **BUG-G-07** | P2 Medium | Past confirmed bookings staying in `"Upcoming"` & generic `"StayCo booking"` titles (`AccountBookingsPage.tsx`) | **FIXED** | `AccountBookingsPage.test.tsx` **4/4 PASS** (timezone `Asia/Kolkata` boundary, statuses & property title lookup verified) |
| **BUG-G-08** | P2 Medium | Confirmed booking detail displaying misleading `"Phone: Not available"` (`BookingDetailsPage.tsx`, `MobileBookingPass.tsx`) | **FIXED** | `BookingDetailsPage.test.ts` **5/5 PASS** (omits negative placeholder; displays support email / `/contact` fallback when permitted phone absent) |
| **BUG-G-09** | P2 Medium | `"Message Host"` (`BookingChatDrawer`) commented out | **OUT OF SCOPE (EXCLUDED)** | Preserved untouched per Safety Rule 10 (`Do not implement Message Host or BookingChatDrawer`) |
| **BUG-G-10** | P2 Medium | Legal entity mismatch (`StayCo Technologies Private Limited` vs `Staycation Infra Solutions LLP`) | **BLOCKED (Legal Confirmation)** | Preserved existing entities untouched pending authoritative client confirmation of registered entity, GSTIN, and address |
| **BUG-G-11** | P2 Medium | Playwright `auth-flows.spec.ts` single-origin route assumptions on `dist/guest-web` & parallel mobile `@a11y login` race | **FIXED** | `e2e/auth-flows.spec.ts` (`42/42` combined Guest Playwright run PASS) + `e2e/multi-app-separation.spec.ts` **10/10 PASS** |
| **BUG-G-12** | P3 Low | Local dev server protocol expectation (`http://localhost:8443` HTTP vs `https://localhost:8443` TLS) | **FIXED (Documented)** | Verified `vite.config.ts` serves plain HTTP on port `8443`; documented correct URL without unsafe self-signed TLS overrides |
| **BUG-G-13** | P3 Low | Missing `<link rel="icon">` causing `/favicon.ico` 404 console error | **FIXED** | Wired existing `/brand/StayCo-no-tagline.svg` across `index.html` and `apps/{guest,host,admin,support}-web/index.html`; Playwright confirmed `0` 404s |
| **BUG-G-14** | P3 Low | Repository `oxfmt` baseline mismatches (`524` -> `516` untouched baseline files) & `IndividualUnitPicker.test.tsx` parallel flake | **FIXED (Targeted Scope)** | `npx oxfmt --check` **PASS** on all modified files; `IndividualUnitPicker.test.tsx` **10/10 PASS** both isolated and inside full 80-file `pnpm test` (`469/469` run tests PASS) |

---

## 2. Final Regression Gate Snapshot

- **`pnpm typecheck` (`tsc --noEmit`):** **PASS** (`0` errors).
- **`pnpm --filter stayco-functions build` (`tsc`):** **PASS** (`0` errors; `functions/lib/` CRLF-only diff restored/noted cleanly without any `functions/src/` modifications).
- **`pnpm build:guest:staging`:** **PASS** (`dist/guest-web` built cleanly in `7.47s`, `2422` modules).
- **`pnpm test` (`vitest run`):** **PASS** — **78 passed | 2 emulator-gated skipped (80 files)**, **469 passed | 56 emulator-gated skipped (525 tests)**, **0 failures**.
- **Firestore Emulator Regression (`demo-stayco-local`):** **PASS** — **3 passed (3 files), 67 passed (67 tests)** (`firestore.rules.test.ts` `17/17`, `individualBooking.test.ts` `47/47`, `phase5QaAndLoad.test.ts` `3/3`).
- **Playwright Guest & Auth (`dist/guest-web` Desktop + Mobile):** **PASS** — **42 / 42 passed (`58.9s`)**.
- **Playwright Multi-App Separation (`guest-web`, `host-web`, `admin-web`, `support-web`):** **PASS** — **10 / 10 passed (`27.3s`)**.
- **Modified File Formatting (`npx oxfmt --check` across all 22 changed files):** **PASS** (`0` formatting issues).
- **Live Chrome DevTools Verification (`http://localhost:8443`):** Subagent `725a21b4` hit a 60s timeout waiting for interactive user approval on `navigate_page` (`localhost:8443`), so live Chrome localhost re-verification was **BLOCKED** interactively and superseded by automated headless Chromium verification against `dist/guest-web` (`42/42 PASS`).

---

## 3. Git Scope Note
All code edits are strictly scoped to the verified Guest bugs and their test suites:
- Rules & UI Fixes: [firestore.rules](file:///c:/Users/lgane/stayco-monrep/firestore.rules), [BookingDetailsPage.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx), [MobileBookingPass.tsx](file:///c:/Users/lgane/stayco-monrep/src/mobile/MobileBookingPass.tsx), [SearchBar.tsx](file:///c:/Users/lgane/stayco-monrep/src/components/SearchBar.tsx), [MobileSearchSheet.tsx](file:///c:/Users/lgane/stayco-monrep/src/mobile/MobileSearchSheet.tsx), [availabilityService.ts](file:///c:/Users/lgane/stayco-monrep/src/services/availabilityService.ts), [AccountBookingsPage.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/AccountBookingsPage.tsx), [index.html](file:///c:/Users/lgane/stayco-monrep/index.html), and `apps/{guest,host,admin,support}-web/index.html`.
- Test Updates & Additions: [firestore.rules.test.ts](file:///c:/Users/lgane/stayco-monrep/src/services/firestore.rules.test.ts), [bookingRegression.test.ts](file:///c:/Users/lgane/stayco-monrep/functions/tests/bookingRegression.test.ts), [individualBooking.test.ts](file:///c:/Users/lgane/stayco-monrep/functions/tests/individualBooking.test.ts), [authOtp.test.ts](file:///c:/Users/lgane/stayco-monrep/functions/tests/authOtp.test.ts), [SearchBar.test.tsx](file:///c:/Users/lgane/stayco-monrep/src/components/SearchBar.test.tsx), [availabilityService.test.ts](file:///c:/Users/lgane/stayco-monrep/src/services/availabilityService.test.ts), [AccountBookingsPage.test.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/AccountBookingsPage.test.tsx), [BookingDetailsPage.test.ts](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.test.ts), [IndividualUnitPicker.test.tsx](file:///c:/Users/lgane/stayco-monrep/src/components/IndividualUnitPicker.test.tsx), [auth-flows.spec.ts](file:///c:/Users/lgane/stayco-monrep/e2e/auth-flows.spec.ts), and [public-flow.spec.ts](file:///c:/Users/lgane/stayco-monrep/e2e/public-flow.spec.ts).
- **Note on `functions/lib/`:** Running `pnpm --filter stayco-functions build` updated tracked compiled JS timestamps/line-endings inside `functions/lib/` (`git diff --ignore-all-space functions/lib` = empty, zero semantic changes; `functions/src/` is completely untouched).
