# 11 – Final UAT Readiness & Sign-Off Sheet

> [!IMPORTANT]
> Do **not** sign off or promote to `stayco-37344` production while any `S1` (Blocker), `S2` (Critical / Security / Payment / Concurrency), or required `P0` manual test remains unexecuted or failed.

---

## 1. Automated Gate Baseline (Run Prior to UAT Cycle)

| Check Command | Scope | Date Executed | Result (`Pass` / `Fail` / `Not Run`) | Notes |
|---|---|---|---|---|
| `pnpm typecheck` | TypeScript compilation (`tsc --noEmit`) | | Not Run | |
| `pnpm test:unit` | Vitest unit suites | | Not Run | |
| `pnpm test:rules:exec` | Firestore security rules emulator tests | | Not Run | |
| `pnpm --filter stayco-functions build` | Cloud Functions Gen 2 TypeScript build | | Not Run | |
| `pnpm build:web:staging` | Independent Guest/Host/Admin/Support web builds | | Not Run | |
| `pnpm test:e2e` | Playwright regression suite | | Not Run | |

---

## 2. Manual QA & Security Exit Checklist

| Gate Criteria | Target Threshold | Actual Count / Value | Verified (`Yes` / `No`) |
|---|---|---|---|
| `P0` Guest Manual Tests (`02_GUEST_MANUAL_TEST_CASES.md`) | `100% Pass` (`0 Fail/Blocked`) | | No |
| `P0` Host Manual Tests (`03_HOST_MANUAL_TEST_CASES.md`) | `100% Pass` (`0 Fail/Blocked`) | | No |
| `P0` Admin Manual Tests (`04_ADMIN_MANUAL_TEST_CASES.md`) | `100% Pass` (`0 Fail/Blocked`) | | No |
| `P0` Supervisor Restriction Tests (`05_SUPERVISOR_MANUAL_TEST_CASES.md`) | `100% Pass` (`0 Financial/Property leaks`) | | No |
| `P0` Support Manual Tests (`06_SUPPORT_MANUAL_TEST_CASES.md`) | `100% Pass` (`0 Admin escalation leaks`) | | No |
| 20 Real-World E2E Scenarios (`07` Part A) | `100% P0 Pass` (Zero double booking / idempotency verified) | | No |
| Direct-URL & Rules Security Matrix (`07` Part B) | `10/10 Pass` | | No |
| Responsive Viewports (`07` Part C: Desktop, Tablet, Mobile, Landscape) | `0 High/Critical UI overflows` | | No |
| Open `S1` Blocker Bugs (`09_BUG_REPORT_TEMPLATE.md`) | `0` | | No |
| Open `S2` Critical Bugs (`09_BUG_REPORT_TEMPLATE.md`) | `0` | | No |
| Staging Performance & Telemetry (`10_PERFORMANCE_MEASUREMENT_TRACKER.md`) | `LCP <= 2.5s`, API p95 within SLA targets, `0` unexpected 5xx | | No |

---

## 3. Known External Configuration / Environment Dependencies

Record any external prerequisites verified before production promotion:
- [ ] Mobile SMS OTP API key configured in Secret Manager (replaces browser Firebase Phone Auth reCAPTCHA fallback).
- [ ] AiSensy WhatsApp subscription active (or Twilio WhatsApp fallback configured) so booking confirmations deliver on WhatsApp.
- [ ] Brevo live email API key verified (`BREVO_API_KEY`) for staging and production separately.
- [ ] Live Razorpay keys (`rzp_live_*`) and webhook secret configured **strictly in production** (`stayco-37344`), separate from staging `rzp_test_*`.
- [ ] Production Firebase Hosting custom domain DNS + SSL verification (`stayco.app`, `host.stayco.app`, `admin.stayco.app`, `support.stayco.app`).
- [ ] Android release signing & `gradle-wrapper.jar` / macOS Xcode archive builds verified if mobile stores are part of launch scope.

---

## 4. Formal Sign-Off

| Role | Name | Decision (`Approved` / `Rejected` / `Conditional`) | Date | Signature / Notes |
|---|---|---|---|---|
| **QA Lead** | | | | |
| **Engineering / Architecture Lead** | | | | |
| **Security Reviewer** | | | | |
| **Product / Business Owner** | | | | |
