# StayCo – Manual UI Testing, Performance & UAT Execution Guide

> [!IMPORTANT]
> This manual QA suite is derived strictly from the inspected StayCo repository (`guest-web`, `host-web`, `admin-web`, `support-web`, Capacitor mobile wrappers, Cloud Functions Gen 2 in `asia-south1`, and `firestore.rules`). **No test cases are pre-marked as passed.** All `Actual Result` fields are blank and all `Status` fields default to `Not Tested` until executed in staging or the local Firebase emulator.

---

## Document Index

| Document | Scope |
|---|---|
| [01_COMPLETE_SCREEN_INVENTORY.md](./01_COMPLETE_SCREEN_INVENTORY.md) | Every discovered web route, role guard, mobile entry point, action, and backend integration |
| [02_GUEST_MANUAL_TEST_CASES.md](./02_GUEST_MANUAL_TEST_CASES.md) | Screen-wise manual tests for Guest Web (`stayco.app` / `stayo-staging.web.app`) & Guest Mobile |
| [03_HOST_MANUAL_TEST_CASES.md](./03_HOST_MANUAL_TEST_CASES.md) | Screen-wise manual tests for Host Web (`host.stayco.app` / `stayo-staging-host.web.app`) & Host Mobile |
| [04_ADMIN_MANUAL_TEST_CASES.md](./04_ADMIN_MANUAL_TEST_CASES.md) | Screen-wise manual tests for Admin Console (`admin.stayco.app` / `stayo-staging-admin.web.app`) |
| [05_SUPERVISOR_MANUAL_TEST_CASES.md](./05_SUPERVISOR_MANUAL_TEST_CASES.md) | Screen-wise manual tests for Property Supervisor restricted access inside `host.stayco.app` |
| [06_SUPPORT_MANUAL_TEST_CASES.md](./06_SUPPORT_MANUAL_TEST_CASES.md) | Screen-wise manual tests for Support Desk (`support.stayco.app` / `stayo-staging-support.web.app`) |
| [07_E2E_SECURITY_RESPONSIVE_PERFORMANCE_PLAN.md](./07_E2E_SECURITY_RESPONSIVE_PERFORMANCE_PLAN.md) | 20 real-world E2E scenarios, direct-URL & Firestore Rules security tests, 6-viewport responsive matrix, and DevTools/Lighthouse + backend SLA guide |
| [08_MANUAL_TEST_EXECUTION_TRACKER.md](./08_MANUAL_TEST_EXECUTION_TRACKER.md) | Master run tracker supporting `Not Tested`, `Pass`, `Fail`, `Blocked`, `Slow`, `UI Issue`, and `Security Issue` |
| [09_BUG_REPORT_TEMPLATE.md](./09_BUG_REPORT_TEMPLATE.md) | Reproducible defect & severity logging template |
| [10_PERFORMANCE_MEASUREMENT_TRACKER.md](./10_PERFORMANCE_MEASUREMENT_TRACKER.md) | Frontend Web Vitals / DevTools & backend latency recording sheet |
| [11_FINAL_UAT_SIGNOFF.md](./11_FINAL_UAT_SIGNOFF.md) | UAT release readiness checklist & sign-off sheet |

---

## 1. How to Start Manual Testing

### Safe Environments (Never Use Production Data or Live Payments)
- **Option A — Staging Environment (`stayo-staging`):**
  - Guest / Public Entry: `https://stayo-staging.web.app`
  - Host / Supervisor Portal: `https://stayo-staging-host.web.app`
  - Admin Console: `https://stayo-staging-admin.web.app`
  - Support Desk: `https://stayo-staging-support.web.app`
- **Option B — Local Unified Dev + Firebase Emulators (`demo-stayco-local`):**
  - Start emulators: `pnpm emulators`
  - Seed test data: `pnpm seed`
  - Run unified web app: `pnpm dev` (`http://localhost:8443`), or independent role ports (`pnpm dev:guest` `:8444`, `pnpm dev:host` `:8445`, `pnpm dev:admin` `:8446`, `pnpm dev:support` `:8447`)
- **Option C — Mobile Android Apps (`capacitor.config.ts`):**
  - Build role mobile bundles: `pnpm build:mobile:guest`, `pnpm build:mobile:host`, `pnpm build:mobile:admin`, `pnpm build:mobile:support`
  - Staging Android package IDs: `app.stayco.mobile.staging` (Guest), `app.stayco.host.staging` (Host), `app.stayco.admin.staging` (Admin), `app.stayco.support.staging` (Support)
  - Note: Local APK compilation requires `android/gradle/wrapper/gradle-wrapper.jar` / Gradle; iOS builds require macOS + Xcode.

---

## 2. Which Role to Test First (Recommended Order)

1. **Public & Guest (`stayco.app`):** Verify storefront discovery, search filters, property details, OTP/Google authentication, checkout, holds, Razorpay sandbox payments, and cancellations first.
2. **Admin (`admin.stayco.app`):** Verify staff/role setup, property submission approvals, trial/subscription controls, bookings oversight, and service-city / coupon settings so staging inventory is clean for Host/Guest/Support flows.
3. **Host (`host.stayco.app`):** Verify onboarding, property CRUD, calendar/unit inventory blocking, approval requests, coupons, earnings/payouts, and staff invitations.
4. **Supervisor (`host.stayco.app` with restricted permissions):** Accept staff invitation and verify strict isolation to assigned properties and non-financial workflows.
5. **Support (`support.stayco.app`):** Verify ticket intake from Guest/Host complaints, case assignment/notes, cancellation/refund triage, and strict isolation from Admin payouts/settings.

---

## 3. Required Test Accounts

Prepare non-production accounts with dedicated test identities (minimum 7 accounts):

| Alias | Role / Claims | Authorized Portals | Purpose |
|---|---|---|---|
| `GUEST_1` | `guest` | Guest (`stayco.app`) | Primary booking, wishlist, cancellation, review tests |
| `GUEST_2` | `guest` | Guest (`stayco.app`) | Simultaneous double-booking / race condition tester |
| `HOST_1` | `owner`, `guest` | Host (`host.stayco.app`), Guest | Active Host with approved whole-property & multi-unit listings + active subscription/trial |
| `HOST_2` | `owner`, `guest` | Host (`host.stayco.app`), Guest | Secondary Host used for IDOR / cross-host isolation testing |
| `SUPERVISOR_1` | `supervisor`, `guest` | Host (`host.stayco.app`, restricted), Guest | Assigned to 1 of `HOST_1`'s properties (`bookings.read`, `guests.checkin`, `guests.checkout`, `bookings.request_create`), zero financial permissions |
| `SUPPORT_1` | `support_agent` | Support (`support.stayco.app`) | Ticket & booking lookup verification; blocked from `/admin/payouts`, `/admin/settings` |
| `ADMIN_1` | `super_admin` | Admin (`admin.stayco.app`), Support | Full platform oversight, approvals, roles, finance, system health |

---

## 4. Required Test Data

- **Properties (`HOST_1`):**
  - `PROP_INSTANT`: Approved whole-property listing with `instantBook: true`, add-ons configured, 10+ photos, house rules enabled.
  - `PROP_REQUEST`: Approved whole-property listing with `instantBook: false` (request-to-book flow).
  - `PROP_MULTI_UNIT`: Approved property with individual units (`unitTypes` / `propertyUnits` / `unitInventoryDays`) for per-unit reservation & partial refund tests.
  - `PROP_EXPIRED_SUB`: Host property whose trial/subscription is expired (to verify booking block).
  - `PROP_HOST2`: Approved property owned by `HOST_2` (cross-tenant security tests).
- **Coupons:** 1 active valid platform coupon, 1 active host coupon, 1 expired coupon, 1 exhausted usage-limit coupon.
- **Payment Sandbox:** Razorpay **Test Mode** credentials (`rzp_test_*`) and UPI/Card test instruments only (e.g., Razorpay test success / failure flows). Never use real cards or real money.
- **Booking Fixtures:** Pre-created `confirmed`, `pending_payment` (hold < 15 min), `pending_request`, `checked_in`, `cancelled`, and `refund_pending` bookings; plus 2+ open `supportCases` (1 guest complaint, 1 host escalation).

---

## 5. How to Execute Each Test Case

1. Open the target role file (`02` through `06`) and filter by priority (`P0` Critical -> `P1` High -> `P2` Medium).
2. Confirm **Preconditions** and **Test Data** match your test fixture before starting.
3. Perform **Step-by-Step Actions** cleanly in a fresh browser profile or private session when testing auth/redirects/cold loads.
4. Compare observed behavior strictly against **Expected Result**.
5. Record **Actual Result** verbatim (UI text, HTTP/Callable error code, console warning, timing) in the test row and sync the summary status into [08_MANUAL_TEST_EXECUTION_TRACKER.md](./08_MANUAL_TEST_EXECUTION_TRACKER.md).
6. For mobile responsive & Chrome DevTools checks, follow [07_E2E_SECURITY_RESPONSIVE_PERFORMANCE_PLAN.md](./07_E2E_SECURITY_RESPONSIVE_PERFORMANCE_PLAN.md) and log metrics in [10_PERFORMANCE_MEASUREMENT_TRACKER.md](./10_PERFORMANCE_MEASUREMENT_TRACKER.md).

---

## 6. How to Capture Evidence

- **UI / Responsive / Errors:** Full-page or viewport screenshot with URL bar and DevTools Console/Network panel visible (`YYYYMMDD_<TestID>_<Env>.png`).
- **Auth / API / Webhook Failures:** Export HAR or copy Request URL, HTTP Status, and sanitized Response Payload (redact any tokens/secrets).
- **Performance Runs:** Save Lighthouse JSON/HTML report and Chrome DevTools Performance trace summary alongside `10_PERFORMANCE_MEASUREMENT_TRACKER.md`.
- Store evidence files under a run folder such as `docs/qa/manual-testing/evidence/<YYYY-MM-DD>/` (never commit secrets or customer PII).

---

## 7. How to Record Bugs

1. Copy [09_BUG_REPORT_TEMPLATE.md](./09_BUG_REPORT_TEMPLATE.md) per defect (`BUG-001`, `BUG-002`, ...).
2. Set Test Case status in `08_MANUAL_TEST_EXECUTION_TRACKER.md` to `Fail`, `Blocked`, `Slow`, `UI Issue`, or `Security Issue` and link the Bug ID in the **Evidence / Notes** column.
3. Classify **Blocker (`S1`)** for double booking, payment verification bypass, unauthorized role access, cross-host/supervisor financial leak, or login lockouts.

---

## 8. How to Measure Performance

1. Test **built staging/production bundles** (`https://stayo-staging*.web.app` or `vite preview`), never raw `pnpm dev` HMR output (which serves unbundled modules).
2. Clear browser cache / disable cache in Chrome DevTools Network panel with throttling profiles (**No throttling** for desktop baseline; **Fast 3G / 4x CPU slowdown** for mobile Lighthouse).
3. Track **LCP**, **CLS**, **INP**, **FCP**, total JS transferred, repeated calls (e.g., `getSupervisorAssignedProperties`), failed `4xx/5xx` requests, and backend callable latencies against Phase 6 targets in [07_E2E_SECURITY_RESPONSIVE_PERFORMANCE_PLAN.md](./07_E2E_SECURITY_RESPONSIVE_PERFORMANCE_PLAN.md).

---

## 9. How to Perform Regression Testing

Before any staging promotion or production release:
1. Run automated checks first (`pnpm typecheck`, `pnpm test:unit`, `pnpm test:rules:exec`, `pnpm build:web:staging`).
2. Re-execute all **P0** manual test cases across:
   - Cross-domain auth (`verifyEmailOtp`, `verifyMobileOtp`, Google login, `/auth/callback`, `signOutSession`)
   - Booking hold (15 min), concurrency lock, Razorpay test checkout, webhook / `verifyBookingPayment`, expiry, cancellation & refund
   - Role & direct-URL security checks (Guest vs Host vs Supervisor vs Support vs Admin)
3. Update the **Retest Result** column in [08_MANUAL_TEST_EXECUTION_TRACKER.md](./08_MANUAL_TEST_EXECUTION_TRACKER.md).

---

## 10. UAT Exit & Release Readiness Criteria

StayCo can be considered ready for UAT sign-off in [11_FINAL_UAT_SIGNOFF.md](./11_FINAL_UAT_SIGNOFF.md) **only when**:
- **100%** of `P0` test cases in `02`–`07` are executed and marked `Pass`.
- **Zero** open `S1` (Blocker) or `S2` (Critical / Security / Payment / Double-Booking) defects remain.
- **Zero** unresolved cross-role or Supervisor financial/data exposure issues exist in UI, Cloud Functions, or `firestore.rules`.
- Staging performance targets are verified on `stayo-staging` without unexplained `4xx/5xx` console/network failures.
- Explicit stakeholder approval is recorded for **production (`stayco-37344`)** before any production deployment or DNS update.
