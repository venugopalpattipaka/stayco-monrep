# Repository Migration Plan — StayCo

---

## 1. Current Repository Evaluation

- **Package Manager:** `pnpm` with `pnpm-workspace.yaml` already configured (`packages: ["functions"]`).
- **Build Tooling:** Vite 8 + `@vitejs/plugin-react` + `@tailwindcss/vite` + TypeScript 5.7.
- **Current Source Layout (`src/`):**
  - `src/pages/` (~48 page components + tests)
  - `src/components/` (~35 UI/feature components + `common/table/` + `ui/` + `onboarding/`)
  - `src/features/` (`auth/`, `discovery/`, `home/`, `owner/`, `wishlist/`)
  - `src/layouts/` (`AppLayout.tsx`, `OwnerShell.tsx`, `AdminLayout.tsx`)
  - `src/services/` (Firebase Auth, Firestore, Functions, Pricing, Booking, Staff, Subscriptions)
  - `src/hooks/`, `src/stores/`, `src/types/`, `src/utils/`, `src/data/`, `src/lib/`, `src/platform/`, `src/mobile/`
- **Backend (`functions/`):** `functions/src/` already cleanly modularized (`domain/`, `notifications/`, `subscriptions/`, `types/`, and feature modules).

### Why We Should NOT Blindly Split or Move All Files Immediately
1. **Import stability:** Over 150 files use `@/*` (`./src/*` in `tsconfig.json` and `vite.config.ts`). Moving everything at once into `packages/*` would create massive churn and risk breaking Vitest, Playwright, and Capacitor builds.
2. **Existing `functions/src/` structure is already solid:** `functions/src/` already separates `domain/`, `notifications/`, `subscriptions/`, `individualBooking.ts`, `propertyStaffApi.ts`, `adminWorkspace.ts`, etc. It does **not** need a rewrite—only targeted additions (auth handoff, multi-domain URLs, Cloud Tasks queueing).
3. **AGENTS.md constraint & Vite workspace compatibility:** Root `src/main.tsx`, `src/App.tsx`, `src/index.css`, and `index.html` are expected by the project setup and Figma Make / Vite tooling.

---

## 2. Recommended Smallest Safe Migration Strategy

Use an **incremental pnpm + Vite multi-entry architecture** first, evolving cleanly into explicit `apps/` only where independent builds/deployments are needed, while keeping shared code in place (or exported via clean workspace aliases):

### Step A — Preserve Root Compatibility + Introduce Multi-App Vite Targets
Instead of deleting `src/` and breaking existing imports (`@/*`):
1. Keep shared domain, services, types, UI components, hooks, stores, and platform adapters in `src/` (or progressively alias `packages/shared-*` re-exporting/moving stable modules with zero broken imports).
2. Add lightweight **per-app entry points** (either under `apps/guest-web`, `apps/host-web`, `apps/admin-web`, `apps/support-web` in `pnpm-workspace.yaml`, or dedicated HTML/TSX entries `apps/<app>/index.html` + `apps/<app>/main.tsx` + `apps/<app>/router.tsx`) that import shared modules from `@/` (`../../src`).
3. Configure per-app Vite build scripts:
   - `build:guest:staging` / `build:guest:production` → `dist/guest-web`
   - `build:host:staging` / `build:host:production` → `dist/host-web`
   - `build:admin:staging` / `build:admin:production` → `dist/admin-web`
   - `build:support:staging` / `build:support:production` → `dist/support-web`
   - Keep `pnpm build:staging` / `pnpm build:production` building Guest Web (`dist/` or `dist/guest-web`) during transition so existing CI and Capacitor scripts stay green.

### Step B — Module Allocation Across the 4 Web Apps

| Existing Module / Page Group | `guest-web` (`stayco.app`) | `host-web` (`host.stayco.app`) | `admin-web` (`admin.stayco.app`) | `support-web` (`support.stayco.app`) |
|---|---|---|---|---|
| **Core Auth & Cross-Domain Handoff** | `/login`, `/signup`, `/forgot-password`, `/auth/callback`, `/logout` | `/auth/callback`, `/logout` (redirects unauth to `stayco.app/login?app=host`) | `/auth/callback`, `/logout` (redirects unauth to `stayco.app/login?app=admin`) | `/auth/callback`, `/logout` (redirects unauth to `stayco.app/login?app=support`) |
| **Public Discovery & Info** | `HomePage`, `SearchPage`, `PropertyPage`, `AboutPage`, `ContactPage`, `HelpPage`, `PricingPage`, `HostPage`, `PrivacyPage`, `TermsPage`, `CancellationPolicyPage` | — | — | — |
| **Guest Booking & Account** | `CheckoutPage`, `BookingDetailsPage`, `BookingResultPage`, `GuestBookingInvoice`, `AccountProfilePage`, `AccountBookingsPage`, `AccountWishlistPage`, `AccountPropertiesPage` | — (links to `stayco.app/account/*` via App Switcher) | — | — |
| **Host & Supervisor Operations** | `/host/onboarding` (new host application from public storefront) | `OwnerDashboardPage`, `OwnerPropertiesPage`, `OwnerPropertyEditorPage`, `OwnerCalendarPage`, `OwnerBookingsPage`, `OwnerEarningsPage`, `HostReports`, `CouponManagementPage (hostMode)`, `HostSubscriptionPage`, `HostStaffManagementPage`, `PropertyStaffPage`, `OwnerApprovalCenterPage`, `StaffInvitationAcceptPage` | — | — |
| **Admin Operations** | — | — | `AdminDashboardPage`, `AdminPage`, `AdminPropertyDetailPage`, `OwnerPropertyEditorPage (adminMode)`, `AdminOwnerDetailPage`, `AdminGuestDetailPage`, `AdminStaffProfilePage`, `RoleManagementPage`, `AdminServiceCitiesPage`, `AdminStayTypesPage`, `AdminMailTemplatesPage`, `AdminSubscriptionsPage`, `AdminTrialsPage`, `CouponManagementPage`, `AdminBookingsPage`, `AdminBookingDetailPage`, `AdminPaymentsPage`, `AdminRefundsPage`, `AdminPayoutsPage`, `AdminReconciliationPage`, `AdminReportsPage`, `AdminAuditPage`, `AdminSystemHealthPage`, `AdminUnavailablePage` | — |
| **Support Desk** | — | — | Optional read-through or link to `support.stayco.app` | `SupportDashboard` + `AdminSupportPage` + `AdminSupportDetailPage` (extracted as `SupportTicketsPage` / `SupportTicketDetailPage`) + read-only `AdminBookingDetailPage` / guest/host complaint lookup |

### Step C — Mobile Apps Separation (`guest-mobile` & `host-mobile`)
- Build-time target flag `VITE_APP_TARGET=guest-mobile` vs `VITE_APP_TARGET=host-mobile` (with separate `capacitor.config.guest.ts` / `capacitor.config.host.ts` or dedicated `apps/guest-mobile` and `apps/host-mobile` Capacitor projects):
  - **Guest Mobile (`app.stayco.mobile`)** bundles only Guest routes + `MobileAppShell` + `MobileHomePage` + `MobilePropertyDetail` + `CheckoutPage` + `MobileBookingPass`.
  - **Host Mobile (`app.stayco.host`)** bundles only Host/Supervisor login + `OwnerShell`/Mobile Host Shell + Dashboard, Properties (with Camera upload), Calendar, Bookings, Approvals, Supervisor Check-in/out, Chat.
- **No duplication:** Both mobile apps import the exact same `services/`, `platform/`, `hooks/`, `types/`, and `components/`.

### Step D — Backend Organization (`functions/src/`)
Preserve all existing exported function names in `functions/src/index.ts` (so deployed Cloud Function URLs, client `httpsCallable` names, and Razorpay webhooks never break). Incrementally organize new/extracted code into domain folders:
- `functions/src/auth/` → `authOtp.ts`, `sessionHandoff.ts` (new), `claims.ts` (new unified claims & revocation check)
- `functions/src/shared/` → `environmentSafety.ts`, `customerReferences.ts`, `domain/*`
- `functions/src/booking/` → `individualBooking.ts`, `individualBookingApi.ts`, `inventoryService.ts`, `checkIn.ts`
- `functions/src/admin/` → `adminWorkspace.ts`, `serviceCities.ts`, `mailTemplates.ts`, `workflowEmails.ts`
- `functions/src/support/` → dedicated support case & dispute handlers (extracted cleanly from `adminWorkspace.ts` while keeping `adminWorkspace` compatible)
- `functions/src/host/` → `propertyStaffApi.ts`, `payouts.ts`, `unitBookingControl.ts`, `unitCatalogue.ts`, `unitDetailsApi.ts`, `unitInventorySetup.ts`, `coupons.ts`
- `functions/src/payment/` → `paymentSecrets.ts`, `subscriptions/subscriptionApi.ts`
- `functions/src/notifications/` → already modular!
