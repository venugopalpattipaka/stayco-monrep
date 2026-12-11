# Target Architecture — StayCo Multi-Domain Web & Mobile Platform

---

## 1. Architectural Vision

Evolve StayCo from a single-SPA / single-mobile-app deployment into a **multi-domain web platform + dual-role mobile suite**, while preserving:
1. **One shared Firebase Authentication identity pool** (no duplicate user accounts across roles).
2. **One shared Firebase Cloud Functions Gen 2 backend** (`asia-south1`) and **one operational Firestore database** (with existing collection names and booking/payment state machines intact).
3. **One shared Cloudflare R2 media pipeline** and **Razorpay payment gateway**.
4. **Independently deployable web applications** per business domain (`stayco.app`, `host.stayco.app`, `admin.stayco.app`, `support.stayco.app`) and **dedicated mobile applications** (`StayCo Guest` and `StayCo Host`).

```
                        ┌───────────────────────────────────────┐
                        │     Public Entry & Guest Web          │
                        │     https://stayco.app                │
                        │  (Browse, Book, Pay, Guest Account,   │
                        │   Unified Login & Role Redirect)      │
                        └───────────────┬───────────────────────┘
                                        │
        ┌───────────────────────────────┼───────────────────────────────┐
        │ Safe Cross-Domain SSO Handoff │ (One-time code → Custom Token) │
        ▼                               ▼                               ▼
┌───────────────────┐         ┌───────────────────┐         ┌───────────────────┐
│ Host Web          │         │ Admin Web         │         │ Support Web       │
│ host.stayco.app   │         │ admin.stayco.app  │         │ support.stayco.app│
│ (Owner &          │         │ (Platform, Review,│         │ (Tickets,         │
│  Supervisor)      │         │  Finance, Config) │         │  Disputes, Cases) │
└─────────┬─────────┘         └─────────┬─────────┘         └─────────┬─────────┘
          │                             │                             │
          └─────────────────────────────┼─────────────────────────────┘
                                        │
        ┌───────────────────────────────┼───────────────────────────────┐
        │                               │                               │
        ▼                               ▼                               ▼
┌───────────────────┐         ┌─────────────────────────────────────────┐
│ StayCo Guest App  │         │ Firebase Backend (Shared)               │
│ (iOS & Android)   │────────▶│ - Firebase Auth (Custom Claims + Roles) │
├───────────────────┤         │ - Cloud Functions Gen 2 (asia-south1)   │
│ StayCo Host App   │────────▶│ - Firestore (Operational DB + Rules)    │
│ (iOS & Android)   │         │ - Cloud Tasks + Cloud Scheduler         │
└───────────────────┘         │ - Razorpay + Cloudflare R2 + Brevo/FCM  │
                              └─────────────────────────────────────────┘
```

---

## 2. Independent Web Applications

| App ID | Production Origin | Staging Origin (Proposed) | Target Audience | Core Responsibilities |
|---|---|---|---|---|
| **guest-web** | `https://stayco.app` | `https://stayo-staging.web.app` | Public, Guests, Login Entry | Landing page, search/map, property details, checkout/payment, guest trips/reviews/wishlist/profile, `/host` marketing & onboarding entry, unified `/login` with cross-domain role router |
| **host-web** | `https://host.stayco.app` | `https://host-staging.stayco.app` (or `host--stayo-staging.web.app` / dedicated Hosting site) | Owners & Property Supervisors | Host dashboard, property editor, unit controls, calendar/availability, bookings, approvals, staff delegation, coupons, earnings, reports, subscriptions; Supervisor restricted workspace |
| **admin-web** | `https://admin.stayco.app` | `https://admin-staging.stayco.app` | Platform Admins (`super_admin`, `operations_admin`, `property_reviewer`, `finance_admin`, `content_manager`, `analyst`) | Dashboard, property approvals/submissions, host/guest/staff directories, role/permission management, bookings oversight, payments/refunds/payouts/reconciliation, subscriptions/trials, reports, settings, audit logs, system health |
| **support-web** | `https://support.stayco.app` | `https://support-staging.stayco.app` | Support Agents (`support_agent`), `operations_admin`, `super_admin` | Support dashboard, ticket queue, guest/host complaints, booking issue lookup, cancellation/refund triage, dispute workflows, support email updates |

### Rules for Independent Web Apps
- Each web app has its own Vite entry point / build output (`dist/guest-web`, `dist/host-web`, `dist/admin-web`, `dist/support-web`) and its own Firebase Hosting site target in `firebase.json`.
- Each web app enforces **fail-closed route guards**: unauthorized users arriving directly at `host.stayco.app`, `admin.stayco.app`, or `support.stayco.app` never render protected UI and are redirected to login or shown an explicit unauthorized screen with links only to apps they are authorized to access.
- Domain origins are **never hardcoded**: injected via environment variables (`VITE_GUEST_APP_URL`, `VITE_HOST_APP_URL`, `VITE_ADMIN_APP_URL`, `VITE_SUPPORT_APP_URL`) and validated against an explicit allowlist.

---

## 3. Shared Frontend Package Layer

Rather than duplicating business logic or UI primitives across four apps, extract shared modules into workspace packages (or well-bounded `packages/*` consumed via TypeScript/Vite aliases):
- `shared-config`: Environment validation, domain allowlist, role-to-domain routing matrix.
- `shared-types`: `firestore.ts`, `property.ts`, `propertyStaff.ts`, `subscription.ts`, `domain.ts`.
- `shared-validation`: Zod schemas, pricing/add-on calculators, India date helpers, formatters.
- `shared-auth`: `AuthProvider`, token/claims normalization, `ProtectedRoute`, `RoleRoute`, cross-domain session handoff client (`exchangeAuthHandoff`, `createAuthHandoff`), account/app switcher component.
- `shared-ui`: Design tokens (`index.css`), `ui/*`, `common/table/*`, `Modal`, `ErrorBoundary`, `NotificationCenter`, `BookingChatDrawer`.
- `shared-business-logic`: `services/*` (booking, availability, property, owner, operations, propertyStaff, subscription, wishlist, review, chat, media upload).

---

## 4. Mobile Applications Architecture

- **StayCo Guest Mobile (`app.stayco.mobile`)**: Preserves the existing production Android/iOS identifier for continuity, focused exclusively on Guest discovery, booking, Razorpay checkout, trips, check-in pass, notifications, and profile. Admin/Host management workspaces are excluded from the Guest app bundle.
- **StayCo Host Mobile (`app.stayco.host`)**: Dedicated Capacitor 8 app for Owners and Supervisors—login, host/supervisor dashboard, bookings, check-in/check-out operations, approval requests, calendar blocking, guest chat, and camera/photo property operations.
- **Admin & Support Mobile**: Served via responsive web (`admin.stayco.app`, `support.stayco.app`); no dedicated native store binaries required in Phase 1.

---

## 5. Backend & Infrastructure Target

- **Single Firebase Project per Environment:** `stayo-staging` (staging) and `stayco-37344` (production).
- **Cloud Functions Gen 2 (`asia-south1`)** organized into clean domain modules while preserving exported function names so existing clients/webhooks do not break:
  - Auth & Cross-Domain Session Handoff (`createDomainSessionHandoff`, `exchangeDomainSessionHandoff`, `authOtp.ts`, `sessionRevocation`).
  - Property & Search (`unitCatalogue.ts`, `unitDetailsApi.ts`, `serviceCities.ts`, `mediaGateway.ts`).
  - Booking & Availability (`index.ts`, `individualBookingApi.ts`, `individualBooking.ts`, `inventoryService.ts`, `unitBookingControl.ts`, `unitInventorySetup.ts`).
  - Payments & Subscriptions (`paymentSecrets.ts`, `payouts.ts`, `subscriptions/subscriptionApi.ts`, `coupons.ts`).
  - Host & Supervisor (`propertyStaffApi.ts`, `checkIn.ts`).
  - Admin & Support (`adminWorkspace.ts`, `adminOperation` in `index.ts`, `supportApi` extracted cleanly when expanded).
  - Async Workloads (`Cloud Tasks` for notification/email dispatch & hold/webhook retries; `Cloud Scheduler` for `expireBookingHolds`, `processIndividualRefunds`, `subscriptionTrialRemindersJob`, `scheduleStayEmails`).
- **Environment-Aware Multi-Domain Configuration:** Replace single `APP_BASE_URL` assumptions in `environmentSafety.ts` and `mailTemplates.ts` with per-domain backend env vars (`GUEST_APP_URL`, `HOST_APP_URL`, `ADMIN_APP_URL`, `SUPPORT_APP_URL`) so emails and invitations link directly to the right domain (`host.stayco.app` for host/supervisor, `admin.stayco.app` for admin alerts, `support.stayco.app` for support, `stayco.app` for guests).
