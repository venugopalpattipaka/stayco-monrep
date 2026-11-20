# StayCo Host Subscription System Architecture

## 1. Domain Boundary & Core Philosophy

StayCo has transitioned from an 8% guest/host booking commission marketplace to a **0% Booking Commission, Fixed Subscription Model**. Under this model:
- **Zero Commission**: Property hosts retain 100% of their room revenue on all confirmed bookings.
- **Predictable Fixed Pricing**: Hosts subscribe to Starter (₹999/mo), Growth (₹1,499/mo), or Premium (₹2,299/mo) plans, with ~16% discount on annual billing.
- **Introductory 60-Day Trial**: Every newly onboarded property receives a complimentary 60-day trial with full access to standard listing and booking features.
- **Confirmed Booking Safety Guarantee**: Even if a trial or subscription expires, existing confirmed reservations are never canceled. Hosts can continue servicing guests, processing check-ins, and managing existing guests. Only new search placement and new booking creation are restricted until payment renewal.

---

## 2. Subscription Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> TRIALING : Property Onboarding (60 Days Free)
    TRIALING --> ACTIVE : Successful Razorpay Payment
    TRIALING --> GRACE_PERIOD : Trial Ends without Payment
    GRACE_PERIOD --> EXPIRED : Grace Buffer (3 days) Passed
    EXPIRED --> ACTIVE : Payment Completed
    
    ACTIVE --> ACTIVE : Successful Renewal
    ACTIVE --> PAST_DUE : Renewal Payment Failed
    PAST_DUE --> ACTIVE : Payment Retry Succeeded
    PAST_DUE --> GRACE_PERIOD : Retry Window Exhausted
    
    ACTIVE --> CANCEL_SCHEDULED : Host Requests Cancellation
    CANCEL_SCHEDULED --> CANCELED : Period Ends
    CANCEL_SCHEDULED --> ACTIVE : Host Resumes Plan
    
    EXPIRED --> [*]
    CANCELED --> [*]
```

### Deterministic State Definitions
1. **TRIALING**: Active 60-day complimentary period. All basic features active; 0% commission applied; bookable units capped by Starter/initial plan.
2. **ACTIVE**: Verified paid plan via Razorpay. Full entitlements active based on tier.
3. **PAST_DUE**: Automated webhook detected invoice payment failure. Grace retry active for up to 3 days.
4. **GRACE_PERIOD**: Expiration buffer (default 3 days). Host warned via high-priority dashboard banners and email.
5. **CANCEL_SCHEDULED**: Host requested cancellation. Subscription remains fully active until `currentPeriodEnd`.
6. **CANCELED**: Billing cycle elapsed following cancellation request. Listing paused from public search.
7. **EXPIRED**: Trial or subscription period concluded without renewal. Flag `subscriptionRestrictionActive: true` applied to all associated properties.
8. **SUSPENDED**: Administrative action triggered by platform policy compliance.

---

## 3. High-Level Component Architecture

```mermaid
graph TD
    Client[StayCo Web Client / Host Dashboard]
    RzpSDK[Razorpay Checkout SDK]
    Firestore[(Cloud Firestore)]
    CF[Firebase Cloud Functions]
    RzpAPI[Razorpay Subscription / Orders API]

    Client -->|1. Request Checkout Order| CF
    CF -->|2. Create Order + 18% GST| RzpAPI
    RzpAPI -->|3. Return Order ID| CF
    CF -->|4. Store Pending Payment| Firestore
    Client -->|5. Open Modal Checkout| RzpSDK
    RzpSDK -->|6. Payment Completed| Client
    Client -->|7. Verify HMAC Signature| CF
    CF -->|8. Activate Subscription & Clear Restrictions| Firestore
```

---

## 4. Subsystem Responsibilities

### 4.1 Frontend Tier (`src/`)
- `src/pages/PricingPage.tsx`: Public pricing showcase with monthly/annual billing toggle, GST disclosure, feature comparison matrix, and 60-day trial initiation.
- `src/pages/HostSubscriptionPage.tsx`: Host extranet hub displaying active plan status, real-time unit allocation meter, trial countdown banner, plan change modals, and official GST billing history.
- `src/pages/AdminSubscriptionsPage.tsx`: Super admin portfolio overview showing total active hosts, trialing properties, MRR/ARR run-rate, and filterable subscriptions.
- `src/pages/AdminTrialsPage.tsx`: Trial governance queue providing compliant extension, reduction, custom expiration, and manual deactivation with mandatory audit reason logging.
- `src/services/subscriptionService.ts`: Client-side interface for callable Cloud Functions and reactive Firestore subscription streams.

### 4.2 Backend Cloud Functions (`functions/src/subscriptions/`)
- `subscriptionCheckout`: Computes deterministic server-side pricing including 18% GST, validates Razorpay configuration, creates Razorpay Order, and stages a `pending` payment document.
- `verifySubscriptionPayment`: Validates cryptographic HMAC SHA-256 signature, validates payment capture against Razorpay REST API, transitions `hostSubscriptions` to `active`, un-restricts properties, and records an immutable `subscriptionEvents` audit log.
- `cancelHostSubscription`: Sets `cancelAtPeriodEnd: true` with effective cancellation scheduled at `currentPeriodEnd`.
- `subscriptionAdminOperation`: RBAC-protected endpoint for trial extensions, reductions, custom expiration dates, global policy updates, and immediate deactivation.
- `razorpaySubscriptionWebhook`: Webhook processor with idempotent replay protection using `subscriptionEvents/{eventId}` transaction checks.

### 4.3 Search Suppression & Booking Protection
- **Search Protection**: In `firestore.rules`, all public property queries filter out documents where `subscriptionRestrictionActive == true`.
- **Booking Gate**: In `functions/src/individualBooking.ts`, unit checkout and reservation requests are blocked if `property.subscriptionRestrictionActive === true`.
- **Confirmed Booking Invariance**: Confirmed reservations remain fully queryable, serviceable, and intact regardless of host subscription status.

