# Guest Security & Authorization Report (Phase 18)

## 1. Execution Summary
- **Unauthenticated & Signed-in Chrome Security Probes:** `11 / 11` **PASS**
- **Firestore Security Rules Emulator (`demo-stayco-local`):** `17 / 17` **PASS** (`src/services/firestore.rules.test.ts`)
- **Multi-App Route Isolation (`guest-web`):** **PASS** (`e2e/multi-app-separation.spec.ts` `10 / 10`)

---

## 2. Detailed Security & Authorization Matrix

| Test ID | Module | Scenario | Type | Preconditions | Steps | Expected | Actual | Status | Evidence | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| SEC-01 | Route Guard | Unauthenticated direct URL `/account/profile`, `/account/bookings`, `/account/wishlist`, `/account/properties`, `/booking/unauthorized_id_999` | Security | Signed out Chrome on `http://localhost:8443` | Navigate directly to each URL | Redirects to `/login?redirect=...`, 0 private data exposed | Immediately redirected to `/login?redirect=...` on all 5 routes | **PASS** | `cc87d785` | — |
| SEC-02 | Checkout Guard | Unauthenticated `/checkout/vrukshavihaar?...` | Security | Signed out | Navigate directly to checkout URL | Auth gate blocks reservation creation | Rendered `"Sign in to continue"` / `"Secure booking requires an authenticated StayCo account."` + Sign in link; 0 booking data shown | **PASS** | `cc87d785`, `public-flow.spec.ts` | — |
| SEC-03 | Invoice Guard | Unauthenticated `/booking-invoice?bookingId=fake_999` | Security | Signed out | Open invoice URL directly | Permission denied cleanly without leaking PII | Rendered `"Invoice Unavailable"` / `"Missing or insufficient permissions."` | **PASS** | `cc87d785` | — |
| SEC-04 | Cross-Guest Isolation | Authenticated Guest accesses another booking ID `/booking/unauthorized_other_guest_999` | Security | Signed in as `GU0000008` on `stayo-staging.web.app` | Open unauthorized booking ID | Access blocked by Firestore rules (`isSelf(resource.data.guestId)`) | Rendered `"Booking not found"` / `"This booking may no longer be available to your account."`, 0 errors | **PASS** | `cceb3774`, `firestore.rules:176` | — |
| SEC-05 | Role Isolation | Authenticated Guest accesses `/host/dashboard` & `/admin` on Guest origin (`stayo-staging.web.app`) | Security | Signed in Guest on `stayo-staging.web.app` | Open `/host/dashboard`, `/admin` | Guest bundle omits Host/Admin panels & blocks access | Rendered `404 Page not found`; zero Host/Admin UI exposed | **PASS** | `cceb3774`, `multi-app-separation.spec.ts` | — |
| SEC-06 | XSS / Injection | Harmless script/image payload in `/search?destination=<img%20src=x%20onerror=alert(1)>` | Security | Unauthenticated on `/` | Navigate with harmless `<img onerror>` payload | Escaped text rendering, 0 DOM injection or script execution | Rendered as escaped string; `img[src="x"]` count `=== 0`, 0 alerts | **PASS** | `cc87d785` | — |
| SEC-07 | Storage Hygiene | Inspect `localStorage` & `sessionStorage` keys for leaked OTPs/passwords/secrets | Security | Signed out / post-browsing | Enumerate storage keys in Chrome | No plaintext secrets, API private keys, or OTPs stored | Zero suspicious secrets/OTPs (`lsSuspicious: []`, `ssSuspicious: []`) | **PASS** | `cc87d785` | — |
| SEC-08 | Firestore Rules | 17 server-side rules specs (draft privacy, booking read/write locks, check-in code read-only, pending review privacy, hold tampering block, multi-role & `authHandoffs` lock) | Security | Local Firestore Emulator (`demo-stayco-local`) | Run `firebase emulators:exec ... vitest run src/services/firestore.rules.test.ts` | 17/17 pass cleanly with expected `PERMISSION_DENIED` on tampered ops | **17 / 17 passed** (`20.4s`) | **PASS** | `steps/5090/output.txt` | — |
| SEC-09 | Payment Integrity | Payment amount tampering check (`assertCapturedPayment` + `individualBooking.confirm`) | Security | `bookingRegression.test.ts` + `individualBooking.ts:1012` | Mismatch capture `216000 !== booking 200000` | Rejects mismatched Razorpay capture | Server strictly rejected mismatched capture (`Payment is not captured for this booking`) | **PASS** (Verified strictly enforced) | `index.ts:1409`, `steps/5085` | — |
