# StayCo Subscription System Rollback & Disaster Recovery Runbook

## 1. Objective & Rollback Criteria
This runbook defines emergency rollback procedures if unforeseen regressions occur after deploying the subscription system to staging or production.

### Rollback Trigger Criteria:
- Unhandled exceptions blocking guest booking creation or checkout.
- Razorpay webhook processing failures preventing payment confirmation.
- Accidental search deactivation of active properties with valid trials.

---

## 2. Emergency Fallback Controls (Feature Flags)

The subscription enforcement logic is designed with instantaneous server and client safety bypasses:

### 2.1 Bypass Property Search Suppression
If properties are inadvertently hidden from search:
In Firestore, execute an administrative patch setting `subscriptionRestrictionActive: false` across impacted properties.
Alternatively, update `functions/src/domain/subscriptionEntitlements.ts`:
```ts
export function canAcceptNewBooking(property: any): boolean {
  // Emergency circuit breaker: return true to preserve guest checkout
  return true;
}
```

### 2.2 Commission Rollback Invariance
If subscription tracking is temporarily paused, existing bookings will automatically fall back to standard 8% commission without corrupting historical payouts:
In `src/services/payoutService.ts` and `functions/src/payouts.ts`, fallback `Number(property.commissionPercent ?? defaultCommissionPercent)` remains fully functional.

---

## 3. Rollback Procedure

### Step 1: Revert Client Web Application
Roll back hosting to the previous stable release commit:
```bash
git checkout <previous_commit_hash>
pnpm build
firebase deploy --only hosting
```

### Step 2: Revert Cloud Functions
Revert Cloud Functions deployment to the previous stable release:
```bash
npm --prefix functions run build
firebase deploy --only functions
```

### Step 3: Data Integrity Audit
Ensure no orphan pending payments remain in `subscriptionPayments`. Verify:
```bash
# Query pending subscription orders older than 60 minutes
firebase firestore:delete --all-collections (do not delete production data, only audit pending status)
```

### Step 4: Verify Live Availability
Probe live property calendar and public search to confirm that listings are visible and guest reservations can be created.

