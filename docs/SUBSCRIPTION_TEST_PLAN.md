# StayCo Host Subscription System Test Plan

## 1. Scope & Objectives
Validate that the host subscription model operates seamlessly without degrading guest discovery, availability calendars, checkout flows, or historical booking records.

---

## 2. Test Environments
1. **Local Test Environment**:
   - Firebase Emulators (Auth, Firestore, Cloud Functions).
   - Vite development server running on port 8443.
   - Vitest test runner for unit tests.
   - Playwright test runner for E2E tests.
2. **Staging Environment**:
   - `https://stayo-staging.web.app`
   - Razorpay Sandbox / Test Mode.

---

## 3. Test Suites & Coverage

### 3.1 Unit Testing (`src/services/subscriptionService.test.ts`)
- **Plan Pricing Verification**:
  - Starter: ₹999/mo, ₹10,070/yr (~16% annual savings).
  - Growth: ₹1,499/mo, ₹15,110/yr (~16% annual savings).
  - Premium: ₹2,299/mo, ₹23,174/yr (~16% annual savings).
  - 18% GST calculation accuracy.
- **Entitlement Tiering**:
  - Unit limits: 1 (Starter), 5 (Growth), 15 (Premium).
  - Feature access flags: WhatsApp, dynamic pricing, guest CRM, dedicated support.
- **Trial Arithmetic**:
  - Remaining days calculation, expired boundary handling, active status checks.

### 3.2 Security Rules Verification (`firestore.rules`)
- `subscriptionPlans`: Publicly readable; read-only for hosts; editable only by super admin.
- `hostSubscriptions`: Server write only; host UID or staff read only.
- `subscriptionPayments`: Server write only; host UID or staff read only.
- `properties`: Search query exclusion when `subscriptionRestrictionActive == true`.

### 3.3 End-to-End Testing (`e2e/subscriptions.spec.ts`)
- Public `/pricing` rendering and monthly/annual toggle.
- 0% StayCo commission policy callout verification.
- Feature comparison matrix rendering.
- Routing to `/signup?role=owner&plan=...` when clicking "Start 60-Day Free Trial".
- Protection of `/host/subscription`, `/admin/subscriptions`, and `/admin/trials` behind authentication guards.
- WCAG / Axe accessibility scan on the pricing page.

---

## 4. Test Execution Instructions
```bash
# Run unit tests
pnpm test src/services/subscriptionService.test.ts

# Run type check
pnpm typecheck

# Run build verification for functions and web
npm --prefix functions run build
pnpm build

# Run Playwright E2E tests
pnpm exec playwright test e2e/subscriptions.spec.ts
```

