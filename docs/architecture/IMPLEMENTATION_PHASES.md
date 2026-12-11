# Implementation Phases & Execution Roadmap

---

## Phase 0 — Read-Only Architecture Audit (Current Phase — Complete upon Approval)
- Inspect frontend, auth, RBAC, backend Cloud Functions, Firestore rules/indexes, booking/payment safety, Capacitor mobile, CI/CD, and tests.
- Produce all 9 `docs/architecture/*.md` deliverables.
- **Gate:** Explicit user approval before modifying any code or configuration.

---

## Phase 1 — Shared Authentication, Multi-Role Claims & Cross-Domain Routing
**Goal:** Establish secure server-verified role resolution, multi-role claims consistency, cross-domain session handoff, safe app switching, and regression tests without breaking the live single-SPA flow.

1. **Backend Auth & Claims Standardization (`functions/src/auth/`):**
   - Create unified `syncUserClaims(uid, ...)` helper so all role mutations (`setUserRole`, `adminOperation`, `acceptPropertyStaffInvitation`, `updatePropertyStaffStatus`, `verifyEmailOtp`) preserve `roles: string[]` alongside `role: string`.
   - Create `requireActiveUser(authContext)` helper checking `user.disabled`, `users/{uid}.status`, and `tokensValidAfterTime` for sensitive endpoints.
   - Implement `resolveAuthorizedSession` (returns server-verified `roles`, `authorizedApps`, `primaryApp`, `defaultUrl` — never trusting client-provided roles).
   - Implement `createAuthHandoff` and `exchangeAuthHandoff` (single-use 60s hashed opaque code in `authHandoffs`, origin-validated against env allowlist).
   - Implement `signOutSession` (`revokeRefreshTokens` + `sessionRevokedAt` timestamp).
   - Gate `authOtp.ts` super-admin bootstrap behind explicit env var rather than hardcoded string.
   - Update `firestore.rules` & `storage.rules` role helpers to support `request.auth.token.roles` array in addition to `request.auth.token.role` (backward-compatible).
2. **Backend Multi-Domain URL Support (`functions/src/environmentSafety.ts`, `mailTemplates.ts`, `propertyStaffApi.ts`, `notifications/`):**
   - Replace hardcoded `stayo-staging.web.app` fallbacks and single-origin `APP_BASE_URL` lock with configurable `GUEST_APP_URL`, `HOST_APP_URL`, `ADMIN_APP_URL`, `SUPPORT_APP_URL` allowlist.
   - Route email CTAs (`emailActionUrl`) to the right domain (`host` for owner/supervisor invites & host booking requests; `admin` for admin alerts; `support` for support updates; `guest` for guest bookings).
3. **Frontend Auth, Routing & App Switcher:**
   - Replace `src/lib/loginDestination.ts` with allowlisted multi-domain router (`resolvePostLoginDestination`).
   - Add `/auth/callback` and `/logout` handlers to `AuthProvider` / router.
   - Fix `Header.tsx` so Guests no longer see `"Supervisor Operations"` link; render `AppSwitcher` showing only server-authorized apps.
   - Update `AuthProvider.tsx` to detect `sessionRevokedAt` / revoked tokens on focus.
4. **Phase 1 Testing & Verification:**
   - Unit tests for `resolvePostLoginDestination` (open redirect & cross-domain allowlist tests), claims sync, handoff creation/consumption/replay/expiry, and Firestore rules multi-role tests (emulator).

---

## Phase 2 — Independent Frontend Applications & Hosting Targets
**Goal:** Separate Guest, Host, Admin, and Support into 4 independently buildable & deployable web applications while preserving all existing pages and functionality.

1. **Workspace & Build Entry Points:**
   - Create entry points for `guest-web`, `host-web`, `admin-web`, `support-web` with independent `index.html`, `main.tsx`, and `router.tsx`.
   - Update `vite.config.ts` (or per-app `vite.config.<app>.ts`) to output `dist/guest-web`, `dist/host-web`, `dist/admin-web`, `dist/support-web`.
   - Extract Support workspace (`AdminSupportPage`, `AdminSupportDetailPage`, ticket creation/complaint views) into standalone `SupportLayout` + `SupportRoute` (`support.manage` permission) for `support-web`.
   - Tighten `HostRoute` (`host-web`): strictly blocks Guests/Admins without `owner`/`supervisor`; enforces Supervisor-only property & permission restrictions (no earnings/reports/coupons/subscription/staff/property-edit routes).
   - Tighten `AdminRoute` (`admin-web`): removes Guest/Host assumptions; enforces `isStaffRole` + granular permissions.
   - Remove Admin/Host/Support bundles from `guest-web` (keeping `/host` public marketing page and `/host/onboarding` on `guest-web`, or redirecting post-approval to `host.stayco.app`).
2. **Firebase Hosting Multi-Site Config (Staging First):**
   - Configure 4 Hosting targets in `firebase.json` & `.firebaserc` (`guest`, `host`, `admin`, `support` for staging and production) with environment-specific CSP `connect-src` / `frame-ancestors` / headers and SPA fallback rewrites.
   - Document DNS `A`/`TXT` records required for `host.stayco.app`, `admin.stayco.app`, `support.stayco.app` (do NOT modify production DNS without approval).
3. **Phase 2 Verification:**
   - Independent builds & bundle-size audit for all 4 apps.
   - Playwright E2E suite updated for multi-app origins: Guest login, Host login, Supervisor restriction, Admin login, Support login, direct unauthorized URL access blocking, and responsive desktop/tablet/mobile browser checks.

---

## Phase 3 — Mobile Applications (Guest Mobile & Host Mobile)
**Goal:** Separate Guest Mobile (`app.stayco.mobile`) and Host Mobile (`app.stayco.host`) sharing the unified backend.

1. **App Target Separation:**
   - Configure `guest-mobile` (`app.stayco.mobile` / `.staging`) and `host-mobile` (`app.stayco.host` / `.staging`) Capacitor builds, app names, icons, splash screens, and Firebase native configs.
   - Strip Host/Admin routes & `MobileAccountSheet` admin/host menus from `guest-mobile`.
   - Build mobile-ergonomic Host/Supervisor shell for `host-mobile` (leveraging `OwnerDashboardPage`, `OwnerPropertiesPage`, `OwnerBookingsPage`, `OwnerCalendarPage`, `OwnerApprovalCenterPage`, `SupervisorOperationsPage`, Camera upload, and Push Notifications).
2. **Deep Links & Push Scoping:**
   - Host `assetlinks.json` and `apple-app-site-association` on `stayco.app` (Guest app) and `host.stayco.app` (Host app).
   - Scope `users/{uid}/devices/{deviceId}` by `appType: "guest" | "host"` so push notifications open the correct app and route.
3. **Phase 3 Verification:**
   - Build staging Android APKs for both Guest and Host apps; verify on physical Android devices (Google Sign-In, Phone OTP, Email OTP, Razorpay UPI, Camera upload, FCM push, App Links, offline trip viewing).
   - Document macOS/Xcode build steps and physical iPhone validation checklist for iOS.

---

## Phase 4 — Backend Modularization, Cloud Tasks & Performance
**Goal:** Harden backend scalability for 100–200 properties and concurrent traffic.

1. **Staging-Gate Cleanup & Production Readiness:**
   - Review and safely lift staging-only locks in `unitBookingControl.ts` and `unitInventorySetup.ts` via explicit feature-flag/env configuration rather than hardcoded `"stayo-staging"` checks (only after staging smoke verification).
2. **Cloud Tasks Integration:**
   - Introduce `@google-cloud/tasks` / `onTaskDispatched` (`asia-south1`) for asynchronous notification/email delivery and delayed hold-expiry/reconciliation jobs, replacing fire-and-forget `void processNotificationOutboxItems(...)` inside request handlers while keeping `deliverNotificationOutboxJob` scheduler as a safety sweep.
3. **Query & Performance Optimization:**
   - Replace full-collection scans in `adminOperation` (`directory_list` reads all `users` + `auth.listUsers` + all `bookings`) and `adminWorkspace` (`payouts` reads 500 bookings without pagination) with cursor-based pagination and indexed queries.
   - Audit `workflowEmails.ts` `getAuth().listUsers` loops on every property write.
   - Add Cloud Monitoring alerts (5xx rate, webhook signature failures, hold expiry job heartbeat, `unitRefunds` backlog).

---

## Phase 5 — Complete QA, Staging Load Testing & Production Readiness
- Execute full Vitest unit + Firestore/Storage rules + Functions tests.
- Execute Playwright cross-domain E2E & Axe accessibility tests against staging.
- Run staging load tests (concurrent browsing/search, concurrent booking race on same unit/dates, Razorpay test webhook burst, Host/Admin/Support operations).
- Verify physical Android device builds and document iOS status.
- Produce `docs/architecture/FINAL_IMPLEMENTATION_REPORT.md` and `docs/architecture/PRODUCTION_READINESS_REPORT.md`.
