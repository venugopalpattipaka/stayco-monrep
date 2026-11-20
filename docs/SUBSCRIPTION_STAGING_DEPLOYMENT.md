# StayCo Subscription Staging Deployment Guide

## 1. Staging Target Architecture
- **Hosting URL**: `https://stayo-staging.web.app`
- **Firebase Project**: `stayo-staging`
- **Razorpay Environment**: Sandbox / Test Mode
- **Zero Real Deliveries**: Real guest WhatsApp messages and transactional emails are silenced or diverted to testing sinks in staging.

---

## 2. Deployment Prerequisites
Before initiating deployment to staging:
1. Verify clean typecheck:
   ```bash
   pnpm typecheck
   ```
2. Verify Cloud Functions compilation:
   ```bash
   npm --prefix functions run build
   ```
3. Run automated unit test suite:
   ```bash
   pnpm test
   ```
4. Verify environment safety:
   Confirm that `.env.staging` contains test credentials and `VITE_FIREBASE_PROJECT_ID=stayo-staging`.

---

## 3. Step-by-Step Staging Deployment

### Step 1: Deploy Firestore Security Rules
```bash
firebase deploy --project stayo-staging --only firestore:rules
```
Ensures that collections `subscriptionPlans`, `hostSubscriptions`, `subscriptionPayments`, and `subscriptionEvents` are secured before application code goes live.

### Step 2: Seed Subscription Plans in Staging Firestore
Deploy or verify `subscriptionPlans` document creation for `starter`, `growth`, and `premium`:
- Starter: ₹999/mo, ₹10,070/yr
- Growth: ₹1,499/mo, ₹15,110/yr
- Premium: ₹2,299/mo, ₹23,174/yr

### Step 3: Deploy Cloud Functions
```bash
firebase deploy --project stayo-staging --only functions:subscriptionCheckout,functions:verifySubscriptionPayment,functions:cancelHostSubscription,functions:subscriptionAdminOperation,functions:razorpaySubscriptionWebhook
```

### Step 4: Deploy Web Hosting Application
```bash
pnpm run build:staging
firebase deploy --project stayo-staging --only hosting
```

---

## 4. Post-Deployment Smoke Verification
1. Visit `https://stayo-staging.web.app/pricing` and toggle between Monthly and Annual billing.
2. Sign in as test host account and navigate to `https://stayo-staging.web.app/host/subscription`.
3. Verify trial countdown (e.g. 60 days) and bookable units allowance.
4. Initiate a test checkout via Razorpay Test mode using Razorpay dummy card.
5. Verify that payment transitions subscription to `active` and generates a `STY-SUB-...` invoice in billing history.
6. Verify as admin at `https://stayo-staging.web.app/admin/trials` that the trial queue displays properties with working override controls.

