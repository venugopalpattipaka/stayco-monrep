# Existing Architecture Audit — StayCo

> **Audit Scope:** Read-only inspection of the StayCo repository (`c:\Users\lgane\stayco-monrep`).
> **Audit Date:** 2026-12-11
> **Constraint:** Zero code, config, dependency, Firebase, or DNS modifications were performed.

---

## 1. Executive Summary

StayCo is a functional, production-oriented vacation rental marketplace built on **React 19 + Vite 8 + TypeScript 5.7 + Tailwind CSS v4**, **Capacitor 8** (Android & iOS), and **Firebase** (Authentication, Cloud Functions Gen 2 in `asia-south1`, Firestore, Firebase Storage) complemented by **Cloudflare R2** (`mediaGateway.ts`, `cloudflare/media-worker`) for public media delivery, **Razorpay** for bookings and host subscriptions, and **Brevo / AiSensy / FCM** for multi-channel notifications.

Currently, **all user personas** (Public/Guest, Host/Owner, Property Supervisor, Support Agent, Operations/Finance/Super Admin) are served from a **single monolithic React SPA** (`src/router.tsx`) deployed to a single Firebase Hosting target (`stayo-staging` or `stayco-37344`) and wrapped into a **single Capacitor mobile app** (`app.stayco.mobile`).

---

## 2. Frontend Architecture & Routing

### 2.1 Entry Point & Build System
- **Entrypoint:** `index.html` → `src/main.tsx` → `src/App.tsx` (wraps `ErrorBoundary`, `QueryClientProvider`, `AuthProvider`, `RouterProvider`, `Toaster`).
- **Router:** `src/router.tsx` defines a single `createBrowserRouter` tree under `AppLayout` (`src/layouts/AppLayout.tsx`) with React `lazy()` route code splitting.
- **Bundler:** `vite.config.ts` builds a single output directory (`dist/`) with manual vendor chunks (`react-vendor`, `ui-vendor`, `firebase-auth`, `firebase-firestore`, `firebase-cloud`, `leaflet-vendor`) and Staging/Production build modes (`pnpm build:staging`, `pnpm build:production`).
- **State & Data:**
  - Server/API state: `@tanstack/react-query` (`src/lib/query-client.ts`, `src/hooks/useProperties.ts`, `src/hooks/useOwnerQueries.ts`, `src/hooks/usePropertySearch.ts`).
  - Client state: Zustand stores (`src/stores/useBookingStore.ts`, `src/stores/useSearchStore.ts`, `src/stores/useUiStore.ts`).
  - Unused/partial HTTP client: `src/services/api/axios-client.ts` defines an Axios wrapper with Firebase ID token injection, while most services call Firebase SDK (`httpsCallable`, `firestore`) or `fetch` directly (`operationsService.ts`, `imageUploadService.ts`).

### 2.2 Current Route Inventory (`src/router.tsx`)
| Domain / Persona | Route Prefix / Paths | Guard & Layout |
|---|---|---|
| **Public & Guest Discovery** | `/`, `/search`, `/properties/:slug`, `/about`, `/contact`, `/help`, `/pricing`, `/host/pricing`, `/host`, `/privacy-policies`, `/terms-and-conditions`, `/cancellation-policy` | Public; `AppLayout` (web `Header`/`Footer` or `MobileAppShell` on native) |
| **Auth** | `/login`, `/signup` (re-exports `LoginPage`), `/forgot-password` | Public; redirects on auth via `loginDestination()` |
| **Guest Checkout & Account** | `/checkout/:propertyId`, `/booking/:bookingId`, `/booking/success`, `/booking/failed`, `/booking-invoice`, `/account/profile`, `/account/bookings`, `/account/wishlist`, `/account/properties` | `/account/*` wrapped in `ProtectedRoute`; `/checkout/*` and `/booking/*` check auth inside page/backend |
| **Host Onboarding & Invitations** | `/host/onboarding`, `/invitation/accept` (alias `/staff/invite`) | `/host/onboarding` uses `ProtectedRoute`; `/invitation/accept` is public-viewable until acceptance |
| **Host & Supervisor Portal** | `/host/dashboard`, `/host/properties`, `/host/properties/new`, `/host/properties/:id/edit`, `/host/calendar`, `/host/bookings`, `/host/earnings`, `/host/reports`, `/host/coupons`, `/host/subscription`, `/host/approvals`, `/host/staff`, `/host/properties/:id/staff` | `OwnerRoute` (`allowSupervisor` enabled on `dashboard`, `properties`, `calendar`, `bookings`, `approvals`); `OwnerShell` (`src/layouts/OwnerShell.tsx`). Note: `/supervisor/operations` redirects to `/host/dashboard` (line 484). |
| **Admin & Support Console** | `/admin`, `/admin/properties*`, `/admin/bookings*`, `/admin/payments`, `/admin/refunds`, `/admin/payouts`, `/admin/reconciliation`, `/admin/subscriptions`, `/admin/trials`, `/admin/coupons`, `/admin/support`, `/admin/support/:id`, `/admin/staff*`, `/admin/roles`, `/admin/hosts`, `/admin/owners/:id`, `/admin/property-submissions*`, `/admin/guests*`, `/admin/content`, `/admin/reports`, `/admin/mail-templates`, `/admin/stay-types`, `/admin/settings`, `/admin/service-cities`, `/admin/audit-logs`, `/admin/system-health` | `AdminRoute` (`permission?: StaffPermission`) + `AdminLayout` (`src/layouts/AdminLayout.tsx`). Support desk (`/admin/support`, `/admin/support/:id`) is embedded inside Admin. |

### 2.3 Observed Frontend UX / Routing Anomalies
1. **`src/components/Header.tsx` (line 140, 256):** Renders a `"Supervisor Operations"` link pointing to `/host/dashboard` inside the account dropdown/mobile menu for *every* signed-in user, including plain Guests.
2. **`src/pages/SupervisorOperationsPage.tsx`:** Exists as a 915-line page component, but `/supervisor/operations` in `src/router.tsx` (line 483) redirects to `/host/dashboard`.
3. **`src/layouts/AdminLayout.tsx` (line 229):** Hardcodes a `"Production"` status badge in the top bar regardless of environment.
4. **`src/lib/loginDestination.ts`:** Only permits relative paths starting with `/` (rejecting all `https://...` origins via `https://redirect.invalid` origin check). It cannot redirect across subdomains.

---

## 3. Authentication & Role-Based Access Control (RBAC)

### 3.1 Authentication Methods (`src/services/authService.ts`, `src/pages/LoginPage.tsx`)
- **Email OTP:** Custom passwordless flow via `requestEmailOtp` and `verifyEmailOtp` Cloud Functions (`functions/src/authOtp.ts`), sending 6-digit codes via Brevo SMTP API, validating salted SHA-256 hashes in `emailOtpChallenges/{hash}`, and issuing Firebase Custom Tokens (`auth.createCustomToken`) exchanged client-side via `signInWithCustomToken`.
- **Mobile Phone OTP:**
  - Web: Firebase `signInWithPhoneNumber` + `RecaptchaVerifier` with automatic fallback from `invisible` to `normal` checkbox reCAPTCHA (`authService.ts` lines 234–364). Gated by `VITE_FIREBASE_PHONE_AUTH_ENABLED === "true"`.
  - Native mobile: `@capacitor-firebase/authentication` bridged into JS SDK via `PhoneAuthProvider.credential` + `signInWithCredential` (`src/platform/authAdapter.ts`).
- **Google Authentication:**
  - Web: `signInWithPopup(firebaseAuth, new GoogleAuthProvider())`. Gated by `VITE_FIREBASE_GOOGLE_AUTH_ENABLED !== "false"`.
  - Native mobile: `FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true })` → `GoogleAuthProvider.credential` → `signInWithCredential`.
- **Email/Password & Recovery:** `registerWithEmail`, `signInWithEmail`, `resetPassword` exist in `authService.ts`; `ForgotPasswordPage.tsx` handles password recovery (used e.g. for staff provisioned via `staff_manual_assign`).

### 3.2 Client Session & Role Resolution (`src/features/auth/AuthProvider.tsx`)
- Sets `browserLocalPersistence` (IndexedDB / localStorage per origin).
- Listens via `onIdTokenChanged`, forces token refresh (`getIdTokenResult(true)`) only when the cached token is older than 5 minutes (`300_000` ms).
- Reads `claims.claims.roles` or `claims.claims.role`, then queries Firestore in parallel:
  1. `users/{uid}` (merges `profileData.role` and `profileData.roles`)
  2. `roleDefinitions/{staffRole}` (loads dynamic staff permission list)
  3. `propertyStaff` (`where("userId", "==", uid).where("status", "==", "active").limit(1)`) → injects `"supervisor"` role if present.
- Computes `activeRole` with precedence: `staff > owner > supervisor > guest`.
- **Gap:** Client persistence is origin-bound; `stayco.app` and `host.stayco.app` do NOT share IndexedDB/localStorage Firebase Auth state. Also, `OwnerShell.tsx` caches `stayco_has_supervisor` and `stayco_staff_name` in `sessionStorage` as UI hints.

### 3.3 Backend Authorization & Claims Consistency
- **Defined Roles (`src/types/firestore.ts`, `src/lib/roles.ts`, `functions/src/index.ts`):**
  - Customer roles: `guest`, `owner`, `supervisor`.
  - Built-in staff roles: `super_admin`, `operations_admin`, `property_reviewer`, `finance_admin`, `support_agent`, `content_manager`, `analyst`.
  - Custom staff roles: `custom_[a-z0-9_]{3,40}` backed by `roleDefinitions/{roleId}`.
- **Critical Claims Inconsistency:**
  - `functions/src/propertyStaffApi.ts` (`acceptPropertyStaffInvitation`, `updatePropertyStaffStatus`) and `functions/src/authOtp.ts` (`verifyEmailOtp`) maintain both `role` and `roles: string[]` in custom claims.
  - **All admin role-mutation paths in `functions/src/index.ts`** (`setUserRole` line 434, `adminOperation` `role` line 2437, `owner_application_status` line 2490, `property_create` line 2672, `owner_manual_create` line 2723, `staff_manual_assign` line 2771, `reconcile_user_directory` line 2869) either overwrite custom claims with `{ role: ... }` (dropping `roles` array) or set `role: "owner"` while preserving only `...customClaims` (leaving stale `roles` out of sync).
  - `owner_application_status` (`index.ts` line 2461), `property_create` (line 2666), and `owner_manual_create` (line 2718) explicitly forbid staff accounts from becoming `owner`.
  - `firestore.rules` (lines 5–20) checks scalar `request.auth.token.role` (`roleIs('owner')`, `isStaff()`), and `storage.rules` checks `request.auth.token.role`. Multi-role users (`owner` + `supervisor`, or `guest` + `owner`, or `support_agent` + `guest`) cannot simultaneously hold independent claims checked via `request.auth.token.roles` unless rules and claim writers are updated consistently.
- **Session Revocation Verification:**
  - `adminOperation` (`functions/src/index.ts` lines 1839–1851) and `adminWorkspace` (`functions/src/adminWorkspace.ts` lines 123–130) fetch `getAuth().getUser(uid)`, check `disabled`, and verify `auth_time * 1000 >= Date.parse(tokensValidAfterTime)`.
  - `verifyBookingPayment` (`index.ts` line 1367) also checks `disabled` and `tokensValidAfterTime` for V2 bookings.
  - Other callables (`createBooking`, `decideBookingRequest`, `individualBooking`, `propertyStaffApi`, `subscriptionApi`) rely on `request.auth` / `request.auth.token` without checking `tokensValidAfterTime` (meaning revoked tokens remain valid until the 1-hour ID token expires unless `checkRevoked` / `tokensValidAfterTime` is checked).

---

## 4. Backend & Database Architecture

### 4.1 Firebase Cloud Functions Gen 2 (`functions/src/`)
All functions deploy to region **`asia-south1`** (`functions/package.json` uses `firebase-functions ^7.4.0`, `firebase-admin ^14.5.0`, Node 22). There is **no Express.js** server; endpoints use `onCall`, `onRequest`, `onDocumentWritten`, `onDocumentCreated`, and `onSchedule`.

| Module | Exported Functions | Responsibilities |
|---|---|---|
| `index.ts` | `createBooking`, `decideBookingRequest`, `startBookingPayment`, `verifyBookingPayment`, `razorpayWebhook`, `expireBookingHolds`, `quoteStay`, `adminOperation`, `setUserRole`, `createSupportCase`, `assignPropertyRecordId`, `assignOwnerRecordId`, `healthz` | Legacy property-level booking & Razorpay flow, admin CRUD/directory/status transitions, support case creation, business ID counters |
| `individualBookingApi.ts` & `individualBooking.ts` & `inventoryService.ts` | `individualBooking`, `processIndividualRefunds` | V2 unit-level availability search/list, transactional hold (`15 min`), multi-unit & single-unit booking, Razorpay order/capture, cancellation preview & execution, scheduled refund worker |
| `authOtp.ts` | `requestEmailOtp`, `verifyEmailOtp` | Salted SHA-256 Email OTP via Brevo + Custom Token issuance |
| `adminWorkspace.ts` | `adminWorkspace` | Staff-only paginated bookings, payments, refunds, payouts, payout settlement, reconciliation, support tickets (with optimistic concurrency `expectedVersion` & history), reports (IST), audit logs, system health |
| `propertyStaffApi.ts` | `invitePropertyStaff`, `getStaffInvitationDetails`, `acceptPropertyStaffInvitation`, `updatePropertyStaffStatus`, `updatePropertyStaffPermissions`, `getOwnerStaffMembers`, `getOwnerApprovalRequests`, `submitBookingApprovalRequest`, `reviewBookingApprovalRequest`, `recordSupervisorCheckIn`, `recordSupervisorCheckOut`, `getSupervisorAssignedProperties`, `getSupervisorBookings` | Property supervisor delegation, SHA-256 invite tokens, Email/WhatsApp invite dispatch, supervisor approval workflow (create/modify/cancel/confirm), check-in/out |
| `subscriptions/subscriptionApi.ts` | `subscriptionCheckout`, `verifySubscriptionPayment`, `cancelHostSubscription`, `subscriptionAdminOperation`, `razorpaySubscriptionWebhook`, `subscriptionTrialRemindersJob` | Host SaaS subscription checkout, Razorpay verification & webhooks, 60-day trial activation (`activateTrialOnPropertyApproval`), scheduled trial reminders |
| `notifications/` | `deliverNotificationOutboxJob`, `sendMobilePushOnNotificationCreate`, `sendTestWhatsAppNotification`, `sendTestEmailNotification` | Outbox pattern (`notificationOutbox`), Brevo email, AiSensy WhatsApp, SMS provider, FCM/APNs push on `notifications/{id}` create |
| `workflowEmails.ts`, `mailTemplates.ts`, `email.ts` | `manageEmailTemplates`, `queueWelcomeEmails`, `queueBookingEmails`, `queuePaymentEmails`, `scheduleStayEmails`, `deliverWorkflowEmails`, `queueAdminPropertyEmails`, `notifyPendingPropertyChanges`, `queueAdminHostEmails`, `queueAdminSupportEmails`, `sendAdminTestEmail` | Firestore triggers + scheduled email outbox (`emailOutbox`) |
| `mediaGateway.ts`, `mediaMigration.ts` | `mediaUpload` | Signed Cloudflare R2 PUT/DELETE URLs for published property images |
| `coupons.ts`, `payouts.ts`, `checkIn.ts`, `serviceCities.ts`, `unitBookingControl.ts`, `unitCatalogue.ts`, `unitDetailsApi.ts`, `customerReferences.ts` | `couponCommand`, `hostPayouts`, `checkInBooking`, `serviceCities`, `ownerUnitBookingControl`, `manageUnitCatalogue`, `unitDetails`, `assignBookingReference`, `assignGuestRecordId` | Coupons, host payout ledger, check-in verification, service cities, unit catalogue & booking toggles |

### 4.2 Booking & Payment Safety Verification
- **Double-booking prevention:** Both legacy (`availabilityDays/{propertyId}_{date}`) and V2 (`unitInventoryDays` / `inventoryAllocations` via `InventoryService`) execute inside `db.runTransaction(...)`.
- **Payment & Webhook safety:**
  - `verifyBookingPayment` verifies HMAC-SHA256 signature with `timingSafeEqual` and calls `razorpay().payments.fetch(paymentId)` to confirm `status === "captured"`, exact paise `amount`, and `INR` currency.
  - `razorpayWebhook` verifies `x-razorpay-signature` against `request.rawBody`, claims an atomic marker in `paymentWebhooks/{eventType}_{paymentId|orderId}`, handles `payment.captured`, `order.paid`, `payment.failed` (protecting already confirmed/paid/refunded statuses), `refund.created`, and `refund.processed`.
  - Hold expiry after payment capture transitions booking to `refund_pending` and queues `unitRefunds/{bookingId}` for `processIndividualRefunds`.
  - Notification dispatch (`enqueueBookingNotifications`) is wrapped in `try/catch` so booking confirmation never depends on email/WhatsApp delivery.
- **Staging-Only Gates Found:**
  - `functions/src/unitBookingControl.ts` (lines 81–89) and `functions/src/unitInventorySetup.ts` (lines 72–73) reject execution if `projectId !== "stayo-staging"`.

### 4.3 Firestore Collections & Rules (`firestore.rules`, `firestore.indexes.json`)
- **Collections:** `users` (+ subcollection `devices`), `ownerApplications`, `roleDefinitions`, `properties`, `unitTypes`, `propertyUnits`, `unitInventoryDays`, `inventoryAllocations`, `availabilityDays`, `wishlists`, `bookingRequests`, `bookingHolds`, `bookings`, `bookingCheckInCodes`, `bookingEvents`, `payments`, `propertyStaff`, `staffInvitations`, `bookingApprovalRequests`, `staffAuditLogs`, `reviews`, `bookingMessages`, `notifications`, `supportCases` (+ `history`), `stayTypes`, `settings`, `auditLogs`, `paymentWebhooks`, `inventoryHolds`, `inventoryBlocks`, `inventoryAudit`, `unitRefunds`, `subscriptionPlans`, `hostSubscriptions`, `subscriptionPayments`, `subscriptionEvents`, `trialAdjustments`, `emailOtpChallenges`, `emailOtpRateLimits`, `emailOutbox`, `emailConfiguration`, `notificationOutbox`, `systemCounters`, `systemJobHealth`, `payoutSettlements`, `adminBookingNotes`, `coupons`, `serviceCities`.
- **Security Rules:** Strong server-only writes on operational collections (`bookings`, `payments`, `unitTypes`, `propertyUnits`, `unitInventoryDays`, `propertyStaff`, `staffInvitations`, `bookingApprovalRequests`, `supportCases`, `auditLogs`, `unitRefunds`, `hostSubscriptions`). `firestore.indexes.json` defines 20 composite indexes.

---

## 5. Mobile Application Architecture (Capacitor 8)

- **Configuration:** `capacitor.config.ts` (`appId: "app.stayco.mobile"`, `appName: "StayCo"`, `webDir: "dist"`).
- **Android (`android/app/build.gradle`):** Two product flavors (`staging` → `app.stayco.mobile.staging`, `production` → `app.stayco.mobile`). `AndroidManifest.xml` configures App Links for `stayco.app` and `www.stayco.app`, UPI `<queries>`, Camera/Location/Media/Notifications permissions.
- **iOS (`ios/App/App/Info.plist`):** Configured for `app.stayco.mobile` with Camera, Photo Library, Location, Background Remote Notifications, UPI query schemes, and custom URL scheme `app.stayco.mobile`.
- **Platform Adapters (`src/platform/`):** `runtime.ts`, `authAdapter.ts`, `paymentAdapter.ts`, `pushAdapter.ts`, `lifecycle.ts`, `mediaAdapter.ts`, `locationAdapter.ts`, `storageAdapter.ts`.
- **Mobile UI (`src/mobile/`):** Dedicated native mobile shell (`MobileAppShell`, `MobileHomePage`, `MobilePropertyCard`, `MobilePropertyDetail`, `MobileSearchSheet`, `MobileAccountSheet`, `MobileBottomNav`, `MobileBookingPass`).
- **Gap:** Only one mobile app exists; it mixes Guest browsing, Host/Supervisor navigation, and Admin link inside `MobileAccountSheet.tsx`.

---

## 6. Deployment, CI/CD, & Testing Infrastructure

- **Hosting (`firebase.json`, `.firebaserc`):** Single Hosting target per environment (`staging` → `stayo-staging`, `production` → `stayco-37344`) serving `dist/` with SPA rewrite (`**` → `/index.html`), strict CSP, HSTS, `X-Frame-Options: DENY`, and `.well-known/apple-app-site-association` JSON headers.
- **CI (`.github/workflows/ci.yml`):** Runs on `main` and `stayco-*` branches: `pnpm typecheck`, `pnpm --filter stayco-functions build`, Vitest frontend unit tests (excluding `firestore.rules.test.ts`), Vitest backend unit tests (`functions/tests`), `node --test functions/tests/*.test.mjs`, and `pnpm build:staging`.
- **Android CI (`.github/workflows/android-apk.yml`):** Manual `workflow_dispatch` producing staging/production debug APKs or release AABs.
- **E2E (`playwright.config.ts`, `e2e/`):** 10 Playwright specs (`auth-flows`, `public-flow`, `guest-flows`, `host-flows`, `supervisor-flows`, `admin-flows`, `calendar-bookings-flows`, `communication-flows`, `subscriptions`, `performance`) across `desktop` (Chromium) and `mobile` (iPhone 13) projects, plus Axe accessibility checks (`@a11y`).
