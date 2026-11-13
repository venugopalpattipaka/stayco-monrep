# StayCo External Credentials & Operational Launch Requirements

This document outlines the external configuration items, third-party credentials, and operational considerations necessary prior to deploying StayCo to live production.

---

## 1. External Third-Party Production Credentials

The application is fully stabilized and verified using the staging test suite. For live commercial production, the following credentials must be provisioned and set in the Google Cloud Secret Manager / Cloudflare Pages environment:

### A. Razorpay Live Production Keys
- **Current State:** Staging mode uses test keys (`rzp_test_*`).
- **Production Requirement:**
  - `VITE_RAZORPAY_KEY_ID`: Must be set to `rzp_live_*` in production `.env.production`.
  - `RAZORPAY_KEY_SECRET`: Configured in Firebase Secret Manager for Cloud Functions (`verifyBookingPayment`, `createBookingOrder`, `initiateBookingRefund`).
  - `RAZORPAY_WEBHOOK_SECRET`: Configured for `processPaymentWebhook`.
- **Action Required:** Obtain live verified merchant credentials from the Razorpay Dashboard after KYC completion, and run `pnpm build:production`.

### B. Brevo (Sendinblue) Transactional Email
- **Current State:** Staging environment bypasses or mocks email dispatch when API keys are omitted.
- **Production Requirement:**
  - `BREVO_API_KEY`: Required in Firebase Secret Manager to dispatch reservation confirmation emails, host notification alerts, and invoice PDFs to guests.
  - Sender email domain `stayco.app` or `staycovalley.com` must have SPF, DKIM, and DMARC DNS records verified in Brevo.
- **Action Required:** Generate Brevo API key with transactional sending permissions and bind to notification functions.

### C. Cloudflare R2 Media Gateway
- **Current State:** Media upload services support fallback image URLs and local preview rendering.
- **Production Requirement:**
  - Cloudflare R2 Bucket Name: `stayco-media-production`.
  - Account ID, Access Key ID, and Secret Access Key configured for server-side presigned upload URL generation (`generatePresignedUploadUrl`).
  - Custom public CDN domain with SSL (e.g., `media.stayco.app`).
- **Action Required:** Provision R2 bucket with appropriate CORS policies (`GET`, `PUT`, `HEAD` allowed from `stayco.app`).

### D. Google Maps Platform API
- **Current State:** Embedded Google Maps iframes use location names; Leaflet OpenStreetMap tiles are used in interactive views.
- **Production Requirement:**
  - If enabling Google Places Autocomplete API or advanced Map tiles, restrict API key to HTTP referrers: `https://stayco.app/*` and `https://*.stayco.app/*`.

---

## 2. Test Emulator Configuration

- **Firestore and Storage Security Rule Tests:**
  - `functions/tests/storageRules.test.ts` and `src/services/firestore.rules.test.ts` are configured to skip when the local Firebase security rules emulator (`localhost:8080`) is offline.
  - To execute them in a local Docker or emulator environment:
    ```bash
    firebase emulators:start --only firestore,storage
    pnpm test
    ```

---

## 3. Maintenance & Operational Recommendations

1. **Firestore Composite Indexes:**
   - As production data scales, verify that composite queries in `bookings` (such as `ownerId` + `createdAt` desc, or `propertyId` + `checkIn` + `status`) have corresponding composite indexes created in Cloud Firestore console if indexed warning links are generated.
2. **Periodic Stale Hold Cleanup:**
   - The Cloud Function `cleanupExpiredHolds` runs on a scheduled pub/sub trigger to release reservations whose payment window has expired. Ensure Cloud Scheduler is enabled on the Google Cloud project.
3. **Log Monitoring & Alerting:**
   - Set up Cloud Logging alerts for `Recoverable individual confirmation notification error` and webhook signature verification failures.

