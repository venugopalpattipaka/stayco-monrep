# Guest Automated Regression Report (Phase 23)

All commands executed directly in `C:\Users\lgane\stayco-monrep` without altering source or test files.

---

## 1. Execution Summary

| Command | Scope | Duration | Total | Passed | Failed | Skipped | Exit Code | Status |
|---|---|---:|---:|---:|---:|---:|---:|---|
| `pnpm typecheck` (`tsc --noEmit`) | Full TypeScript type verification | — | — | — | `0` | — | `0` | **PASS** |
| `pnpm test` (`vitest run`) | Full unit + integration repository suite | `223.13s` | `79` files / `518` tests | `73` files / `452` tests | `4` files / `10` tests | `2` files / `56` tests | `1` | **FAIL** |
| `npx firebase emulators:exec --project=demo-stayco-local --only firestore "npx vitest run src/services/firestore.rules.test.ts functions/tests/individualBooking.test.ts functions/tests/phase5QaAndLoad.test.ts"` | Firestore Rules + Emulator concurrency + Unit MVP emulator check | `25.02s` (vitest) | `3` files (`20` tests ran) | `2` files / `20` tests (`firestore.rules.test.ts` 17/17, `phase5QaAndLoad.test.ts` 3/3) | `1` suite setup (`individualBooking.test.ts` requires port `18088`) | — | `1` | **PARTIAL FAIL** |
| `$env:STAYCO_PREVIEW="1"; npx playwright test e2e/public-flow.spec.ts e2e/guest-flows.spec.ts e2e/auth-flows.spec.ts e2e/communication-flows.spec.ts e2e/performance.spec.ts --reporter=list` | Playwright Guest, Auth, Comms, Perf & Axe Desktop+Mobile against `dist/guest-web` | ~`120s` (+ hung preview cleanup) | `52` | `47` | `5` (`auth-flows` host/admin redirect assertions 4/4 expected on single-origin + 1 parallel mobile login a11y flake) | `0` | — | **PARTIAL FAIL** |
| `$env:STAYCO_PREVIEW="1"; npx playwright test e2e/auth-flows.spec.ts -g "@a11y" --project=mobile --reporter=list` | Standalone Mobile Login Axe A11y re-verify | `4.5s` | `1` | `1` | `0` | `0` | — | **PASS** |
| `$env:STAYCO_SKIP_WEBSERVER="1"; npx playwright test e2e/multi-app-separation.spec.ts --reporter=list` | Multi-app static server separation verification | `22.8s` | `10` | `10` | `0` | `0` | `0` | **PASS** |
| `pnpm format:check` (`oxfmt --check .`) | Repository formatting check | `4.95s` | `554` files | `30` | `524` format mismatches | `0` | `1` | **FAIL** |

---

## 2. Exact Automated Failure Details (Never Hidden / Never Skipped)

### A. `functions/tests/bookingRegression.test.ts` (4 failed)
1. **`verifies captured Razorpay payment and emits guest/owner confirmation notifications`:** `AssertionError: expected 200000 to be 216000` (fixture expects removed 8% fee).
2. **`gracefully queues refund when payment arrives after hold window expired`:** `HttpsError: Payment is not captured for this booking.` (`assertCapturedPayment` `functions/src/index.ts:1413`).
3. **`processes webhook payment.captured and handles duplicate webhooks idempotently`:** `AssertionError: expected 500 to be 200` (mock Razorpay payload `amount: 216000` rejected against `booking.totalAmount * 100 === 200000`).
4. **`queues refund once and resists out-of-order payment.failed when webhook payment.captured arrives after hold expiry`:** `AssertionError: expected 500 to be 200` (same `216000` vs `200000` mismatch).

### B. `functions/tests/individualBooking.test.ts` (4 failed + 37 skipped/blocked)
- **Memory suite (4 failed):**
  1. `creates an atomic server-priced 15-minute hold and reuses its booking ID`: `expected { totalAmount: 2000 } to match { totalAmount: 2160 }`.
  2. `uses the saved cancellation policy rather than later property edits`: `expected 100000 to be 108000`.
  3. `cancels, releases, and refunds only once`: `expected 200000 to be 216000`.
  4. `enforces guest/owner/admin cancellation permissions`: `expected 200000 to be 216000`.
- **Emulator suite (`37` skipped without `FIRESTORE_EMULATOR_HOST`):** Requires dedicated loopback port `127.0.0.1:18088` (`demo-stayo-rules-test`), so default Firebase Emulator (`8080`) throws `Error: Unit MVP tests require the isolated loopback emulator on 18088`.

### C. `functions/tests/authOtp.test.ts` (1 failed)
- `verifies mobile OTP and mints custom token with resolved roles`: `Error: Firebase project is not configured.` (`emailSite` in `functions/src/environmentSafety.ts:54` called without `GCLOUD_PROJECT`/`APP_BASE_URL` stubbed in that test).

### D. `src/components/IndividualUnitPicker.test.tsx` (1 failed under heavy parallel load)
- `resumes the selected unit after login only after checking live availability`: `Unable to find an element with the text: /unitId=a/` during 79-file full-suite CPU load; **passed** (`4.7s` for 10/10 tests) in earlier focused execution (`steps/4874`).

### E. `e2e/auth-flows.spec.ts` on `dist/guest-web` (4 failed + 1 parallel flake)
- Lines `42` and `64` (`[desktop]` & `[mobile]`): Assert `/host/dashboard` and `/admin` redirect to `/login`. In separated `guest-web` (`dist/guest-web`), Host and Admin routes are intentionally omitted (`NotFoundPage` 404).
- Line `81` (`[mobile] @a11y login page`): Failed in 4-worker parallel sweep (`3.5s`), passed cleanly when run standalone (`4.5s`).
