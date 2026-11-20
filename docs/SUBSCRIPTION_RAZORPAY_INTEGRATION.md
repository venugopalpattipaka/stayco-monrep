# StayCo Razorpay Subscription Integration Architecture

## 1. Gateway Isolation & Separation of Concerns

Guest booking payments and host subscription payments are completely segregated in StayCo:
- **Guest Bookings**: Charged per stay through `functions/src/razorpay.ts` and stored in `payments/{paymentId}`. Subject to booking cancellation policies.
- **Host Subscriptions**: Managed through `functions/src/subscriptions/subscriptionApi.ts` and stored in `subscriptionPayments/{paymentId}`. Subject to commercial GST invoicing and subscription lifecycle rules.

---

## 2. Server-Controlled Order Creation

Client applications never compute or submit checkout amounts to Razorpay. All amounts, tax calculations, and currency codes are determined authoritatively on the backend:

1. Host selects plan and cycle on the frontend.
2. `subscriptionCheckout` Cloud Function is invoked with `planId` and `billingCycle`.
3. Backend fetches plan configuration from `SUBSCRIPTION_PLANS`, calculates 18% GST:
   $$\text{Tax Amount} = \text{round}(\text{Base Price} \times 0.18)$$
   $$\text{Total Amount} = \text{Base Price} + \text{Tax Amount}$$
4. Backend creates an order via Razorpay Orders API:
   ```json
   {
     "amount": 176900,
     "currency": "INR",
     "receipt": "STY-SUB-2026-00012",
     "notes": {
       "type": "host_subscription",
       "hostId": "host_uid_123",
       "planId": "growth",
       "billingCycle": "monthly"
     }
   }
   ```
5. Backend creates a corresponding `subscriptionPayments` record with status `created`.

---

## 3. Cryptographic Signature Verification (HMAC SHA-256)

When the host completes payment in the Razorpay Checkout modal, Razorpay returns:
- `razorpay_order_id`
- `razorpay_payment_id`
- `razorpay_signature`

Client passes these to `verifySubscriptionPayment`. Verification is executed strictly on the server:

```ts
const body = `${orderId}|${paymentId}`;
const expectedSignature = crypto
  .createHmac("sha256", razorpayKeySecret)
  .update(body.toString())
  .digest("hex");

if (expectedSignature !== razorpaySignature) {
  throw new HttpsError("permission-denied", "Cryptographic signature validation failed.");
}
```

Upon signature match:
1. Capture status is confirmed against Razorpay REST API (`https://api.razorpay.com/v1/payments/{paymentId}`).
2. `subscriptionPayments` status is marked `captured`.
3. `hostSubscriptions` record is updated to `active` with new `currentPeriodEnd`.
4. Any active `subscriptionRestrictionActive` on the host's properties is set to `false`.
5. An audit record is written to `subscriptionEvents`.

---

## 4. Webhook Ingestion & Idempotency Guarantee

Webhooks arriving from Razorpay (`razorpaySubscriptionWebhook`) are guarded against replay attacks:
1. **Signature Verification**: Verified against `X-Razorpay-Signature` using `RAZORPAY_SUBSCRIPTION_WEBHOOK_SECRET`.
2. **Idempotency Check**: Uses a Firestore transaction on `subscriptionEvents/{eventId}`. If `eventId` has already been processed, the webhook returns HTTP 200 immediately without duplicating side effects.

### Handled Webhook Events:
- `payment.captured`: Activates or renews subscription.
- `payment.failed`: Places subscription into `past_due` state and triggers notifications.
- `subscription.cancelled`: Marks subscription `cancel_scheduled` or `canceled`.

---

## 5. Environment Variables & Secret Separation

- Staging: Uses test credentials `RAZORPAY_KEY_ID_TEST` and `RAZORPAY_KEY_SECRET_TEST`.
- Production: Uses live credentials securely retrieved via Google Cloud Secret Manager / Firebase Functions Secrets:
  - `RAZORPAY_KEY_ID`
  - `RAZORPAY_KEY_SECRET`
  - `RAZORPAY_WEBHOOK_SECRET`

