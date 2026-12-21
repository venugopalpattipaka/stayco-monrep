# Remaining Issues, Blocked Decisions & Next Steps

---

## 1. Blocked Business / Legal Confirmation Items (Client Input Required)

### A. BUG-G-06 — Statutory GST Slab Policy vs Flat Property Rate (`PARTIALLY FIXED / BLOCKED`)
- **What Is Already Consistent:** All frontend and backend layers (`IndividualUnitPicker.tsx`, `CheckoutPage.tsx`, `functions/src/index.ts`, `functions/src/individualBooking.ts`, `GuestBookingInvoice.tsx`) consistently apply the host/admin-configured `property.taxPercent` (`Math.round(taxable * taxPercent / 100)`).
- **Decision Required Before Final Sign-Off:** Confirm with StayCo finance / Chartered Accountant whether:
  1. Hosts remain responsible for setting a flat `property.taxPercent` (e.g., `8%` currently configured on `Vruksha Vihaar`), **OR**
  2. StayCo must enforce Indian GST tariff slabs dynamically per unit/night under SAC `996311` (`0%` / `12%` / `18%` based on room tariff threshold and host GST registration status).
- **Safety Rule:** Tax percentages were **not** altered or invented without confirmation.

### B. BUG-G-10 — Official Legal Entity & GSTIN Consistency (`BLOCKED`)
- **Observed Contradiction:**
  - [GuestBookingInvoice.tsx#L533-L541](file:///c:/Users/lgane/stayco-monrep/src/GuestBookingInvoice.tsx#L533-L541): **"StayCo Technologies Private Limited"**, `18 Residency Road, Ashok Nagar, Bengaluru, Karnataka 560025`, GSTIN `29AABCS1234F1ZQ` (appears to be sample placeholder data).
  - [Footer.tsx#L72](file:///c:/Users/lgane/stayco-monrep/src/components/Footer.tsx#L72) & [AboutPage.tsx#L70](file:///c:/Users/lgane/stayco-monrep/src/pages/AboutPage.tsx#L70): **"Staycation Infra Solutions LLP"** (`.env` support emails use `@staycationinfra.com`; `VITE_PUBLIC_LEGAL_ENTITY` is currently unset in `.env` / `.env.production`).
- **Decision Required Before Final Sign-Off:** Confirm the exact registered corporate name, registered billing address, and valid GSTIN to display identically across Tax Invoices, Footer, Terms, Privacy Notice, and environment config (`VITE_PUBLIC_LEGAL_ENTITY`).

---

## 2. Intentionally Excluded / Non-Blocking Baseline Items
1. **BUG-G-09 (`Message Host` / `BookingChatDrawer`):** Commented out in `BookingDetailsPage.tsx:424-432`; preserved untouched per Safety Rule 10.
2. **BUG-G-12 (`http://localhost:8443` vs `https://localhost:8443`):** Local Vite runs plain HTTP on `8443` (`http://localhost:8443`); documented cleanly without altering Vite TLS defaults.
3. **BUG-G-14 (Baseline Repository Formatting):** All 22 remediation-changed files pass `npx oxfmt --check`; `pnpm format:check` continues to report `516` untouched pre-existing repository files (not mass-reformatted to avoid noisy unrelated diffs).
4. **Live Chrome DevTools Session (`localhost:8443`) & Live Write Flows:**
   - Subagent `725a21b4` (`http://localhost:8443`) timed out after 60s waiting for user approval on the interactive Chrome `navigate_page` permission prompt ([recording.mp4](file:///C:/Users/lgane/.gemini/antigravity/brain/725a21b4-c533-4dda-b6f1-d7021803b23b/recording.mp4)). Automated Playwright headless Chromium (`dist/guest-web`, `42/42 PASS`) verified identical DOM behavior, favicon responses, and console cleanliness.
   - Live Razorpay charge, live booking cancellation, and live production RUM remain unexecuted per strict Safety Rules 3–6.
   - `functions/tests/storageRules.test.ts` (`10` Storage Emulator tests) skipped during Firestore-only Vitest run (storage rules were untouched).

---

## 3. Recommended Actions Before Production Deployment
1. Obtain client legal confirmation (`BUG-G-10`: registered entity, address, GSTIN) and GST slab confirmation (`BUG-G-06`).
2. Review/clean `git status` (`functions/lib/` compiled artifacts vs `git diff --ignore-all-space functions/lib` = empty) and deploy `firestore.rules` + rebuilt `guest-web` to `stayo-staging` first.
3. Execute one end-to-end staging Journey (`Hold` → `Razorpay Test Payment` → `Confirmation` → `Review` on completed stay → `AccountBookingsPage` Upcoming/Past/Property Names → `Cancel` → `Refund`), then promote after explicit production approval.
