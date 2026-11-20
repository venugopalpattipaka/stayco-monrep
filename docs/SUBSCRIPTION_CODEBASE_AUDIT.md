# StayCo Host Subscription System — Codebase Audit & Architecture Blueprint

**Document Version:** 1.0.0  
**Audit Date:** 2026-11-19  
**System:** StayCo Vacation Rental & Farmstay Marketplace  
**Auditor:** Principal Full-Stack Architect & Security Auditor  

---

## 1. Executive Summary & Purpose

StayCo is transitioning from an **8% booking commission model** to an **annual/monthly fixed host subscription business model with 0% booking commission**.

The purpose of this audit is to inspect the current codebase, analyze existing payment, booking, role, and notification mechanisms, identify reusable components, specify the required Firestore and Cloud Functions architectures, outline risk mitigation strategies, and establish an end-to-end implementation sequence that preserves all existing booking workflows without disruption.

---

## 2. Existing Architecture & Tech Stack Audit

| Component | Current Technology & Version | Status & Repository Findings |
| :--- | :--- | :--- |
| **Frontend Framework** | React 19 (`19.0.0`) + Vite 8 | Single Page Application (SPA), React Router v7 (`7.18.3`), `@tanstack/react-query` |
| **Styling** | Tailwind CSS v4 (`@tailwindcss/vite` v4.0.0) | Global styles via `@import "tailwindcss";`, no custom Tailwind config required |
| **Client State / Forms** | Zustand 5, React Hook Form 7, Zod 4 | Type-safe form validation and state management |
| **Authentication** | Firebase Authentication v12 (`firebase@12.19.0`) | OTP email flow, Google Sign-in, custom claims (`role`, `permissions`) |
| **Database** | Firebase Firestore | Native document storage, Firestore Security Rules (`firestore.rules`) |
| **Cloud Functions** | Firebase Cloud Functions v7, Node 22 runtime | TypeScript in `functions/src/`, compiled to `functions/lib/`, deployed to `asia-south1` |
| **Payment Gateway** | Razorpay SDK (`razorpay@2.9.8`) | Orders API, payment signature verification, webhook handler (`razorpayWebhook`) |
| **Notifications** | Multi-channel Outbox | Brevo Email (`@sendinblue/client`), WhatsApp (AiSensy/provider), SMS |
| **Test Runners** | Vitest 4 + Playwright 1.63 | Vitest unit/integration suites (45 suites, 183 tests), Playwright E2E (`e2e/public-flow.spec.ts`) |

---

## 3. Relevant Source Files & Domain Inspection

### 3.1 Authentication & Authorization
- **[src/features/auth/AuthProvider.tsx](file:///c:/Users/lgane/stayco-web/src/features/auth/AuthProvider.tsx)**: Provides `user`, `role`, `roles`, and `permissions` context.
- **[src/features/auth/OwnerRoute.tsx](file:///c:/Users/lgane/stayco-web/src/features/auth/OwnerRoute.tsx)** & **[AdminRoute.tsx](file:///c:/Users/lgane/stayco-web/src/features/auth/AdminRoute.tsx)**: Route guards enforcing owner/admin privileges.
- **[src/lib/roles.ts](file:///c:/Users/lgane/stayco-web/src/lib/roles.ts)**: Lists `staffRoles` and `allPermissions`. We will extend this with `subscriptions.read` and `subscriptions.manage`.
- **[firestore.rules](file:///c:/Users/lgane/stayco-web/firestore.rules)**: Server-side document access control rules. Requires updates for subscriptions, trial policies, and property deactivation rules.

### 3.2 Property & Inventory Management
- **[src/types/firestore.ts](file:///c:/Users/lgane/stayco-web/src/types/firestore.ts)**: Type definitions for `OwnerPropertyDraft`, `PropertyUnitDocument`, and `AvailabilityDayDocument`.
- **[functions/src/domain/submittedUnits.ts](file:///c:/Users/lgane/stayco-web/functions/src/domain/submittedUnits.ts)**: Individual units schema and validation (`SubmittedUnit`).
- **[src/services/propertyService.ts](file:///c:/Users/lgane/stayco-web/src/services/propertyService.ts)** & **[availabilityService.ts](file:///c:/Users/lgane/stayco-web/src/services/availabilityService.ts)**: Search, calendar filtering, and unit availability resolution.

### 3.3 Payments & Billing Infrastructure
- **[functions/src/paymentSecrets.ts](file:///c:/Users/lgane/stayco-web/functions/src/paymentSecrets.ts)**: Defines `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` with Secret Manager.
- **[functions/src/index.ts](file:///c:/Users/lgane/stayco-web/functions/src/index.ts)**: Contains `verifyBookingPayment` and `razorpayWebhook` with HMAC SHA-256 validation.
- **[functions/src/payouts.ts](file:///c:/Users/lgane/stayco-web/functions/src/payouts.ts)** & **[adminWorkspace.ts](file:///c:/Users/lgane/stayco-web/functions/src/adminWorkspace.ts)**: Currently applies `commissionPercent` (default 8%). Needs zero-commission update for subscription-backed properties.

### 3.4 Notifications & Outbox
- **[functions/src/notifications/notificationService.ts](file:///c:/Users/lgane/stayco-web/functions/src/notifications/notificationService.ts)**: Idempotent SHA-256 hashed notification outbox handler (`generateNotificationRecordId`).
- **[functions/src/environmentSafety.ts](file:///c:/Users/lgane/stayco-web/functions/src/environmentSafety.ts)**: Enforces staging isolation (`emailDeliveryBlocked`), ensuring no live emails/messages escape from staging unless explicitly allowlisted.

---

## 4. Current Booking & Commission Behavior vs Required Model

### Current Behavior:
1. When a guest pays, StayCo calculates an **8% platform service fee** (`withCommission(price, 8)`).
2. Host payout calculation in `functions/src/payouts.ts` deducts `commission = (gross * commissionPercent) / 100`, paying the host `gross - commission`.
3. Invoices and earnings statements in `OwnerEarningsPage.tsx` display an 8% commission deduction.

### Required Commercial Model:
1. **0% StayCo Booking Commission**:
   - For all properties operating under an active subscription or valid trial, StayCo charges **₹0 / 0%** booking commission.
   - The host receives 100% of the guest room revenue (less third-party payment gateway transaction fees and applicable GST).
2. **Fixed Subscription Fee**:
   - Hosts subscribe to **Starter** (₹999/mo | ₹10,070/yr), **Growth** (₹1,499/mo | ₹15,110/yr), or **Premium** (₹2,299/mo | ₹23,174/yr).
3. **Historical Data Preservation**:
   - Past completed or confirmed bookings created before the subscription effective date retain their recorded commission snapshot. No retro-active modification of historical receipts.

---

## 5. Subscription Plan Matrix & Centralized Entitlements

All prices exclude applicable GST. Annual pricing reflects approximately 16% savings.

| Plan | Monthly Rate | Annual Rate | Max Units | Features & Entitlements |
| :--- | :--- | :--- | :--- | :--- |
| **STARTER** | **₹999** | **₹10,070** | **1 Unit** | Listing, 0% commission, unlimited bookings, availability calendar, basic pricing, basic notifications, standard placement |
| **GROWTH** | **₹1,499** | **₹15,110** | **5 Units** | All Starter + 5 units, advanced pricing, advanced notifications, limited WhatsApp automation, revenue analytics, basic CRM, marketing tools |
| **PREMIUM** | **₹2,299** | **₹23,174** | **15 Units** | All Growth + 15 units, extended WhatsApp automation, advanced CRM, priority placement, multi-property management, dedicated support, monthly review |

### Centralized Feature Keys:
`propertyListing`, `bookingManagement`, `availabilityCalendar`, `unlimitedBookings`, `maximumUnits`, `advancedPricing`, `whatsappAutomation`, `analyticsLevel`, `guestCRM`, `marketingTools`, `promotionalEligibility`, `multiPropertyManagement`, `dedicatedSupport`, `performanceReview`.

---

## 6. Admin-Controlled Trial & Property Deactivation Architecture

### 6.1 Configurable Trial Policy:
- Super Admin sets the **Global Default Trial Period** (initially 60 days, configurable 1–365 days).
- Stored centrally in `settings/trialPolicy`.

### 6.2 Property-Specific Overrides:
- Authorized Admins can:
  - Increase trial duration (e.g. 60 -> 90 days).
  - Reduce trial duration (e.g. 60 -> 30 days).
  - Extend expired trials (e.g. +15 days).
  - Set a custom expiry date.
  - Mandatory audit reason is logged with timestamp and admin actor ID in `trialAdjustments/{id}`.

### 6.3 Automated Expiry Reminders:
- Scheduled reminders sent at milestones:
  - **15 days**, **7 days**, **3 days**, **1 day** before expiry.
  - **On expiry day**.
  - **3 days** and **7 days** after expiry if unpaid.
- Idempotency key: `trial_reminder:{propertyId}:{trialVersion}:{milestoneOffset}`.

### 6.4 Property Deactivation & Reactivation Lifecycle:
```mermaid
stateDiagram-v2
    [*] --> TrialActive: Property Approved
    TrialActive --> TrialExpiring: Days <= 7
    TrialExpiring --> TrialExpired: End Date Reached (Unpaid)
    TrialActive --> SubscriptionActive: Paid Subscription Started
    TrialExpiring --> SubscriptionActive: Paid Subscription Started
    TrialExpired --> SubscriptionActive: Host Subscribes
    TrialExpired --> TrialExtended: Admin Extends Trial
    TrialExtended --> TrialActive: Active Period Restored
    TrialExpired --> Deactivated: Admin Deactivates Property
    Deactivated --> Reactivated: Paid Subscription / Admin Override
    Reactivated --> SubscriptionActive: Public Listing Restored
```

- When **Deactivated**:
  - `subscriptionRestrictionActive: true` is set on `properties/{id}`.
  - Removed from search results immediately (`publicProperty()` in `firestore.rules` enforces this).
  - Direct booking creation rejects new bookings on the backend.
  - Existing confirmed bookings remain 100% honored and viewable by guest and host.
  - No documents, photos, or reviews are deleted.

---

## 7. Razorpay Subscription & Webhook Architecture

1. **Separation of Concerns**:
   - Subscription payments use a dedicated prefix/collection (`sub_...` / `subscriptionPayments`), strictly separated from guest booking payments (`pay_...` / `payments`).
2. **Server-Side Checkout Initiation**:
   - Cloud Function `createSubscriptionCheckout` computes verified price + GST server-side, creating a Razorpay customer and subscription or payment link.
3. **Server-Side Verification**:
   - Razorpay HMAC SHA-256 signature verification in `verifySubscriptionPayment`.
   - Webhook endpoint `razorpaySubscriptionWebhook` handles `subscription.authenticated`, `subscription.charged`, `subscription.cancelled`, `payment.failed`.
   - Webhook processing is idempotent: stores `subscriptionEvents/{id}` and deduplicates by event ID.

---

## 8. Firestore Data Schema Additions

### Collections:
1. `subscriptionPlans/{planId}`: Centrally managed plans and prices.
2. `hostSubscriptions/{subscriptionId}`: Active subscription document per host/billing scope.
3. `subscriptionPayments/{paymentId}`: Recorded transactions, invoices, and tax breakdowns.
4. `subscriptionEvents/{eventId}`: Idempotent audit logs of webhook and lifecycle events.
5. `settings/trialPolicy`: Global default trial period and reminder configuration.
6. `trialAdjustments/{adjustmentId}`: Audit trail for trial extensions/reductions.

---

## 9. Security & Safety Controls

1. **No Client Trust**:
   - Clients cannot activate subscriptions, extend trials, change prices, or alter unit limits.
2. **Firestore Security Rules**:
   - Enforce read-only for hosts on their own subscriptions and payments (`isSelf(resource.data.hostId)`).
   - Prevent write access to `hostSubscriptions` and `subscriptionPayments` from the client (`allow write: if false;`).
   - Guard property visibility with `subscriptionRestrictionActive != true`.
3. **Staging Environment Protection**:
   - Razorpay test keys only (`rzp_test_...`).
   - Notification delivery blocked or restricted to allowlisted developers.
   - Zero production writes.

---

## 10. Execution Plan & Next Phases

1. **Phase 1**: Backend Foundation (Plan configuration, Firestore schemas, state machine, entitlement evaluator, trial service).
2. **Phase 2**: Razorpay Subscription Integration (Callable functions, HMAC verification, webhook handler, idempotency).
3. **Phase 3**: Frontend Experience (Pricing page, onboarding flow, host subscription dashboard, billing history).
4. **Phase 4**: Booking Integration (0% commission policy, unit limit enforcement).
5. **Phase 5**: Admin Dashboard (Subscription overview, trial management queue, trial adjustment modals, deactivation/reactivation).
6. **Phase 6**: Notifications & Reminder Schedulers.
7. **Phase 7**: Automated Testing (Unit, Emulator, Vitest, Playwright E2E).
8. **Phase 8**: Documentation & Release Readiness.

---
*Phase 0 Audit Complete. Proceeding directly to Phase 1.*

