# Full Regression & Verification Results

All automated checks below were executed cleanly **after the final code & test edits** (`tsc`, Vite production build of `guest-web`, Vitest repository suite, Firebase Firestore Emulator suites, Playwright desktop + mobile suites, `oxfmt` check on changed files, and Cloud Functions `tsc` build).

---

## 1. Automated Command Matrix

| Command | Scope | Duration | Total | Passed | Failed | Skipped | Exit Code | Status |
|---|---|---|---|---:|---:|---:|---:|---|
| `pnpm typecheck` (`tsc --noEmit`) | Root TypeScript check | — | — | — | `0` | — | `0` | **PASS** |
| `pnpm --filter stayco-functions build` | Cloud Functions TypeScript check (`functions/src`) | `37s` | — | — | `0` | — | `0` | **PASS** |
| `pnpm build:guest:staging` | Separated `dist/guest-web` Vite staging bundle (`2422` modules) | `7.47s` | — | — | `0` | — | `0` | **PASS** |
| `pnpm test` (`vitest run`) | Full unit + integration repository suite | `252.24s` | `80` files / `525` tests | `78` files / `469` tests | `0` | `2` files (`56` emulator-only tests) | `0` | **PASS** |
| `$env:XDG_CONFIG_HOME=...; npx firebase emulators:exec --project=demo-stayco-local --only firestore "npx vitest run src/services/firestore.rules.test.ts functions/tests/individualBooking.test.ts functions/tests/phase5QaAndLoad.test.ts"` | Firestore Rules + `individualBooking` (memory + emulator) + Phase 5 concurrency suite | `67.61s` | `3` files / `67` tests | `3` files / `67` tests | `0` | `0` | `0` | **PASS** |
| `vite preview (dist/guest-web :4173)` + `npx playwright test e2e/public-flow.spec.ts e2e/guest-flows.spec.ts e2e/auth-flows.spec.ts e2e/communication-flows.spec.ts --reporter=list` | Playwright Guest, Auth, Comms & Axe (`desktop` + `mobile` iPhone 13) | `58.9s` | `42` | `42` | `0` | `0` | `0` | **PASS** |
| `$env:STAYCO_SKIP_WEBSERVER="1"; npx playwright test e2e/multi-app-separation.spec.ts --reporter=list` | Independent `guest-web`, `host-web`, `admin-web`, `support-web` static isolation (`desktop` + `mobile`) | `27.3s` | `10` | `10` | `0` | `0` | `0` | **PASS** |
| `npx oxfmt --check <22 modified files>` | Formatting verification on all remediation-touched files | `2.56s` | `22` | `22` | `0` | `0` | `0` | **PASS** |
| `pnpm format:check` (`oxfmt --check .`) | Whole-repo formatting check (unmodified historical baseline) | `4.98s` | `567` | `51` | `516` | `0` | `1` | **BASELINE FAIL** |

---

## 2. Targeted Verification Notes
- **Before Remediation (`pnpm test`):** `4 failed files | 10 failed tests | 73 passed | 2 skipped` (`bookingRegression.test.ts` 4 failures, `individualBooking.test.ts` 4 failures, `authOtp.test.ts` 1 failure, `IndividualUnitPicker.test.tsx` 1 parallel timeout).
- **After Remediation (`pnpm test`):** **`78 passed | 2 emulator-gated skipped | 0 failed`** (`469 passed | 56 skipped | 0 failed`).
- **Firestore Emulator Suites Combined (`firestore.rules.test.ts` 17/17 + `individualBooking.test.ts` 47/47 + `phase5QaAndLoad.test.ts` 3/3):** **`67 passed / 0 failed / 0 skipped`**.
- **Playwright Guest E2E (`42/42`):** Zero flakes under full 4-worker parallel execution (`[desktop]` & `[mobile]`), including `@a11y home`, `@a11y search`, `@a11y help`, `@a11y login`, StayCo favicon load (`0` 404 responses), and reversed search date validation.
- **Playwright Multi-App (`10/10`):** Zero uncaught page errors across `guest-web`, `host-web`, `admin-web`, and `support-web`.
- **Untested / Skipped Disclosure:** `functions/tests/storageRules.test.ts` (`10` skipped during Vitest-only run; requires running Firebase Storage Emulator and was not modified/triggered by Guest review rules).
