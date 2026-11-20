# StayCo Subscription Feature Entitlements & Commercial Policy

## 1. Official Plan Matrix & Pricing

| Feature / Capability | Starter | Growth | Premium |
|---|---|---|---|
| **Monthly Rate** | ₹999 + 18% GST | ₹1,499 + 18% GST | ₹2,299 + 18% GST |
| **Annual Rate (~16% discount)** | ₹10,070 + 18% GST | ₹15,110 + 18% GST | ₹23,174 + 18% GST |
| **StayCo Booking Commission** | **0%** | **0%** | **0%** |
| **Bookable Units Included** | 1 Unit | Up to 5 Units | Up to 15 Units |
| **Unlimited Confirmed Bookings** | Yes | Yes | Yes |
| **Availability Calendar & Blocks**| Yes | Yes | Yes |
| **Rate Management & Overrides** | Basic | Advanced Dynamic | Advanced Dynamic |
| **WhatsApp Automation** | Add-on | Limited Alerts | Extended Automated Notifications |
| **Revenue Analytics** | Basic | Advanced | Advanced |
| **Guest CRM & Guest History** | None | Basic Directory | Advanced Guest Profiles & History |
| **Marketing & Promo Coupons** | None | Yes | Yes |
| **Promotional Search Placement** | Standard | Eligible | Priority Placement |
| **Multi-Property Management** | Single property | Optional Add-on | Included |
| **Dedicated Support Manager** | None | None | Yes |
| **Monthly Performance Review** | None | None | Yes |

---

## 2. Zero-Commission Commercial Policy

### 2.1 The 0% Commission Invariant
Hosts with an active subscription or an introductory 60-day trial are billed **0% StayCo booking commission** on gross room revenue.

### 2.2 Payout Calculation
In `src/services/payoutService.ts`, `functions/src/payouts.ts`, and `functions/src/adminWorkspace.ts`:
```ts
const isZeroCommission =
  booking.subscriptionCovered === true ||
  property.subscriptionStatus === "active" ||
  property.subscriptionStatus === "trialing" ||
  property.commissionPercent === 0;

const commissionPercent = isZeroCommission ? 0 : Number(property.commissionPercent ?? 8);
const commission = Math.round((gross * commissionPercent) / 100);
const netPayout = gross - commission; // Host keeps 100% room revenue
```

Historical bookings created prior to subscription enrollment preserve their recorded snapshot to protect financial reconciliation.

---

## 3. Unit Capacity Enforcement

Each plan defines a maximum capacity for bookable units:
- **Starter**: 1 bookable unit
- **Growth**: 5 bookable units
- **Premium**: 15 bookable units

### Backend Enforcement:
In `functions/src/domain/subscriptionEntitlements.ts`:
```ts
export function canHostPublishUnit(
  currentPublishedUnits: number,
  plan: SubscriptionPlan
): { allowed: boolean; remaining: number } {
  const allowed = currentPublishedUnits < plan.maximumUnits;
  const remaining = Math.max(0, plan.maximumUnits - currentPublishedUnits);
  return { allowed, remaining };
}
```
If a host attempts to publish more units than their plan allows, the action is rejected and prompts an upgrade to Growth or Premium.

---

## 4. Grace Period and Expiration Enforcement

1. **60-Day Trial Completion**:
   - Host receives reminder notifications at 15, 7, 3, and 1 days before expiration.
   - When trial expires, a 3-day grace period allows renewal without disruption.
2. **Post-Grace Deactivation**:
   - Property flag `subscriptionRestrictionActive` is set to `true`.
   - Property is filtered from public search via `firestore.rules`.
   - Direct booking checkout requests are rejected by Cloud Functions.
   - **Confirmed bookings are preserved and fully accessible** to honor guest reservations.

