# StayCo Firestore Subscription Data Models & Security Rules

## 1. Schema Specifications

### 1.1 `subscriptionPlans/{planId}`
Stores centrally managed subscription plan tiers and entitlements. Read access is public; write access is restricted to super admins.

| Field Name | Type | Description |
|---|---|---|
| `id` | string | `starter`, `growth`, or `premium` |
| `name` | string | Display name (e.g., "Growth") |
| `monthlyPrice` | number | Rate in INR excluding GST (e.g., 1499) |
| `annualPrice` | number | Rate in INR for 12 months (~16% savings, e.g., 15110) |
| `currency` | string | ISO currency code (`INR`) |
| `maximumUnits` | number | Max bookable units allowed (1, 5, or 15) |
| `features` | map | Feature entitlements map (booleans and tier levels) |
| `active` | boolean | Whether new signups are allowed on this plan |
| `version` | number | Plan version number for backward compatibility |
| `updatedAt` | timestamp | Server timestamp |

---

### 1.2 `hostSubscriptions/{subscriptionId}`
Represents the host's binding to an active subscription or trial. Server-managed; read-accessible by the host or staff.

| Field Name | Type | Description |
|---|---|---|
| `id` | string | Firestore auto-ID or UUID |
| `hostId` | string | Firebase Auth UID of the property host |
| `propertyId` | string (optional) | Scope ID if bound to single property |
| `planId` | string | Plan ID (`starter`, `growth`, `premium`) |
| `planVersion` | number | Version of plan at time of subscription |
| `billingCycle` | string | `monthly` or `annual` |
| `status` | string | `trialing`, `payment_pending`, `active`, `past_due`, `grace_period`, `cancel_scheduled`, `canceled`, `expired`, `suspended` |
| `trialStart` | ISO string / timestamp | When 60-day trial began |
| `trialEnd` | ISO string / timestamp | Expiration of complimentary trial |
| `currentPeriodStart`| ISO string / timestamp | Current billing period start |
| `currentPeriodEnd` | ISO string / timestamp | Current billing period end |
| `cancelAtPeriodEnd` | boolean | True if cancellation has been scheduled |
| `razorpaySubscriptionId` | string (optional) | Razorpay Subscription ID or Order ID |
| `createdAt` | ISO string / timestamp | Server creation timestamp |
| `updatedAt` | ISO string / timestamp | Server update timestamp |

---

### 1.3 `subscriptionPayments/{paymentId}`
Immutable audit and tax records for each subscription charge and invoice.

| Field Name | Type | Description |
|---|---|---|
| `id` | string | Payment record identifier |
| `invoiceNumber` | string | GST Tax invoice format: `STY-SUB-YYYY-XXXXX` |
| `subscriptionId`| string | Foreign key referencing `hostSubscriptions` |
| `hostId` | string | Host UID |
| `amount` | number | Base subscription charge in INR |
| `currency` | string | `INR` |
| `taxAmount` | number | 18% GST in INR |
| `taxRate` | number | 0.18 |
| `totalAmount` | number | Gross amount charged to host |
| `razorpayOrderId` | string | Razorpay Order ID |
| `razorpayPaymentId`| string (optional) | Razorpay Payment ID after capture |
| `status` | string | `created`, `authorized`, `captured`, `failed`, `refunded` |
| `paidAt` | ISO string (optional) | Timestamp when payment was verified |
| `createdAt` | timestamp | Server creation timestamp |

---

### 1.4 `subscriptionEvents/{eventId}`
Cryptographic and operational audit log for every subscription transition and webhook callback.

| Field Name | Type | Description |
|---|---|---|
| `eventId` | string | Unique event ID / Razorpay event ID |
| `subscriptionId`| string | Associated subscription ID |
| `eventType` | string | e.g. `payment.captured`, `trial.extended`, `property.deactivated` |
| `source` | string | `razorpay_webhook`, `admin_operation`, `user_checkout` |
| `previousStatus`| string | Prior status |
| `newStatus` | string | Resulting status |
| `processedAt` | timestamp | Server timestamp |
| `metadata` | map | Contextual operational metadata |

---

### 1.5 `trialAdjustments/{adjustmentId}`
Permanent compliance audit trail for administrative trial overrides.

| Field Name | Type | Description |
|---|---|---|
| `id` | string | Auto-ID |
| `propertyId` | string | Target property ID |
| `adminId` | string | Auth UID of staff member performing override |
| `action` | string | `extend`, `reduce`, `custom_date`, `deactivate`, `reactivate` |
| `previousExpiry`| ISO string | Expiration prior to adjustment |
| `newExpiry` | ISO string | New expiration after adjustment |
| `reason` | string | Mandatory business justification |
| `createdAt` | timestamp | Timestamp of override |

---

## 2. Security Rules Implementation

In `firestore.rules`:
1. `subscriptionPlans`: `read: if true; write: if isSuperAdmin();`
2. `hostSubscriptions`: `read: if isOwner(resource.data.hostId) || isStaff(); write: if false;` (Cloud Functions write only)
3. `subscriptionPayments`: `read: if isOwner(resource.data.hostId) || isStaff(); write: if false;`
4. `subscriptionEvents`: `read: if isStaff(); write: if false;`
5. `trialAdjustments`: `read: if isStaff(); write: if false;`
6. `properties`: Public read requires `resource.data.subscriptionRestrictionActive != true`.

