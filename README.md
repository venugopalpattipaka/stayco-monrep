# StayCo

StayCo is an early-stage private-stay marketplace interface. With Firebase configured, public discovery reads only approved, published Firestore properties and their public day-level availability; seed data remains an explicitly local fallback when Firebase is unavailable. Booking and payment operations run only through trusted Firebase Cloud Functions.

## Setup

1. Install dependencies: `pnpm install`
2. Copy `.env.example` to `.env.local` and add the public Firebase web configuration from Firebase Console.
3. In Firebase Console, enable Email/Password authentication. Enable Google only when you also set `VITE_FIREBASE_GOOGLE_AUTH_ENABLED=true`. Phone OTP is deliberately not enabled in this build; the auth service reserves a provider capability for a future configured rollout.
4. Run `pnpm dev`.

The `VITE_FIREBASE_*` values are public web configuration, not secrets. Never commit `.env.local`, service-account JSON, payment keys, or private credentials.

## Local emulators

1. Install Firebase CLI if it is not installed: `pnpm add -D firebase-tools`.
2. Log in and initialise/select a Firebase project: `pnpm firebase login` and `pnpm firebase use --add`.
3. Set `VITE_USE_FIREBASE_EMULATORS=true` and the normal public Firebase values in `.env.local`.
4. Start emulators with `pnpm emulators`; the Emulator UI is available on port 4000.
5. Seed sample property documents with `pnpm seed`.

Rules, indexes and functions are defined in `firestore.rules`, `storage.rules`, `firestore.indexes.json`, and `functions/`. Install `functions/` dependencies before deploying functions.

## Razorpay test mode

Set only `VITE_RAZORPAY_KEY_ID` in `.env.local`; it is a public checkout key. Configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` only in the Cloud Functions environment or Firebase secret manager. Never put those values in `.env.local`, source files, or the browser bundle.

Configure a Razorpay test webhook for the deployed `razorpayWebhook` HTTPS endpoint and subscribe to `payment.captured`, `payment.failed`, and refund events. The trusted workflow creates orders, validates checkout signatures, records idempotent webhook receipts, verifies amounts in paise and INR currency, expires unpaid holds every five minutes, and stores payment/refund state plus booking events and audit logs.

## Validation

- `pnpm typecheck`
- `pnpm format:check`
- `pnpm test`
- `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 pnpm test` runs the Firestore rule assertions against a running emulator.
- `pnpm build`
- `cd functions && pnpm build`

## Testing

- `pnpm test` runs deterministic unit tests.
- `pnpm test:coverage` produces the V8 coverage summary.
- `pnpm test:e2e` runs desktop and mobile Chromium public-flow tests with Axe checks.
- `pnpm test:rules` requires JDK 21+ and runs Firestore rule tests only against the local emulator.
- `TEST_PLAN.md`, `TEST_REPORT.md`, and `KNOWN_ISSUES.md` record the scope, executed evidence, and release blockers.

## Security notes

Administrator access uses Firebase Auth custom claims set from the server-side Cloud Function. The Firestore `users.role` field cannot grant administrator permissions. Public property reads require both `published` status and `approved` approval status; private guest data is owner-scoped by rules.

## Availability and pricing

Public search filters properties client-side after a paginated Firestore query, then checks each requested India date (`Asia/Kolkata`, date-only `YYYY-MM-DD`) against `availabilityDays`. Held and confirmed nights are excluded. The callable `quoteStay` function independently rechecks publication status, capacity, minimum stays, same-day and advance-booking rules, availability documents, unexpired booking holds, date overrides, Friday/Saturday rates, fees, discounts, and taxes before returning an authoritative quote.

Deploy the indexes in `firestore.indexes.json` before using production search. Required composite indexes cover published property discovery, property slugs, public availability, and active booking holds. Firestore cannot express the full destination, amenity, capacity, price, and all-night-availability combination in one query; the repository deliberately applies those filters after the secure published-property query. For a large catalogue, move that discovery projection to a dedicated indexed search service or Cloud Function.

## Booking verification

Test Razorpay only with test-mode credentials. Exercise successful and failed test payments, replay the same webhook to verify idempotency, submit a bad signature, let a hold expire, race two checkouts for the same dates, accept and reject request bookings, submit payment after hold expiry, and send a refund event. Firebase Emulator Suite requires JDK 21 or later in this environment before Firestore rules and concurrent transaction tests can run locally.

## Owner workflow

Guests apply at `/host/onboarding`. An administrator must approve the application and assign the `owner` custom claim through the server-side `setUserRole` Cloud Function before owner routes become available. Owners can save and resume drafts, submit them for review, upload property images, and manage non-booked availability dates. Only an administrator workflow may move a submitted property through approval and publication.
