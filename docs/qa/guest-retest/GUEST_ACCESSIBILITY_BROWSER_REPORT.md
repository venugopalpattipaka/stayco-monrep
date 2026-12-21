# Guest Accessibility & Browser Compatibility Report (Phase 21)

## 1. Browser Coverage Matrix

| Browser / Platform | Availability in QA Environment | Execution Result | Status |
|---|---|---|---|
| **Google Chrome (`159.0.0.0`, Windows x64)** | Live interactive Chrome DevTools session (`http://localhost:8443` & `https://stayo-staging.web.app`) | Executed all UI, security, responsive & perf scenarios | **PASS** |
| **Playwright Chromium (Desktop & `iPhone 13` Mobile Emulation)** | Local Playwright runner (`http://127.0.0.1:4173`) | Executed E2E + Axe accessibility checks | **PASS** (1 flaky parallel a11y run passed standalone) |
| **Microsoft Edge / Mozilla Firefox** | Not launched in automated harness | Not executed | **NOT TESTED** |
| **Real Safari / iOS Hardware Device** | No macOS / physical iOS hardware connected in Windows workspace | Not executed | **NOT TESTED** |

---

## 2. Axe Accessibility (`@a11y`) & Interactive A11y Results

| Test ID | Suite / Page | Critical / Serious Violations | Status | Notes |
|---|---|---|---|---|
| A11Y-01 | `e2e/public-flow.spec.ts` (`[desktop] @a11y home page`) | `0` serious/critical violations | **PASS** | Ran against `dist/guest-web` (`4.9s`) |
| A11Y-02 | `e2e/public-flow.spec.ts` (`[mobile] @a11y home page`) | `0` serious/critical violations | **PASS** | Ran against `dist/guest-web` (`4.0s`) |
| A11Y-03 | `e2e/guest-flows.spec.ts` (`[desktop] @a11y search page`) | `0` serious/critical violations | **PASS** | Ran against `dist/guest-web` (`6.3s`) |
| A11Y-04 | `e2e/guest-flows.spec.ts` (`[mobile] @a11y search page`) | `0` serious/critical violations | **PASS** | Ran against `dist/guest-web` (`4.6s`) |
| A11Y-05 | `e2e/communication-flows.spec.ts` (`[desktop] & [mobile] @a11y help page`) | `0` serious/critical violations | **PASS** | Both projects passed (`7.6s` desktop, `3.8s` mobile) |
| A11Y-06 | `e2e/auth-flows.spec.ts` (`[desktop] @a11y login page`) | `0` serious/critical violations | **PASS** | Passed (`3.6s`) |
| A11Y-07 | `e2e/auth-flows.spec.ts` (`[mobile] @a11y login page`) | Failed during 4-worker parallel sweep (`3.5s`); **PASSED** when re-run standalone (`4.5s`, `0` violations) | **FAIL (Parallel Flake)** / **PASS (Isolated)** | Likely page hydration/loading race before `AxeBuilder.analyze()` when CPU is saturated (`LoginPage` lazy chunk). Flagged for test stability wait guard (`expect(heading).toBeVisible()` before Axe scan). |
| A11Y-08 | Interactive Keyboard, Labels & Focus (`Home`, `Login`, `Property Details`, `Contact`) | Required labels, ARIA roles (`role="alert"`, `role="menu"`, `aria-expanded`, native validation focus), Esc/backdrop modal close verified in Chrome | **PASS** | `cc87d785` |
