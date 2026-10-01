# Individual-unit staging smoke test

## Current status: blocked before deployment

Local preflight on 2026-09-17 found the old staging alias pointed to production `stayoweb`.
It has been renamed to `production`; no new staging alias or Firebase project was invented.
The local frontend .env.local also targets production and must never be copied into a staging build.
No dedicated staging project ID or staging configuration has been confirmed.
Razorpay key ID, API secret and webhook secret are absent from the process environment and the inspected
Functions dotenv files. Their presence in any remote staging secret store has not been checked.

No Firebase deployment, cloud data access, payment, refund, webhook change or flag activation occurred.
The exact global expiry query needs bookingHolds(status ASC, expiresAt ASC); that index is now declared
locally alongside the existing property-scoped index. Emulator success does not establish cloud index readiness.

## Separate Firebase account setup

A separate Google/Firebase login isolates ownership, but it does not remove Firebase's Blaze requirement
for Cloud Functions. Use a private browser profile for the staging account and keep the production account
session for `stayoweb` unchanged.

1. Create or use a dedicated StayCo Google account with 2-Step Verification and approved recovery storage.
2. Sign in to Firebase Console with that account. The CLI already shows `stayo-staging` under the current
   account, so confirm its owner. Add the dedicated account as project Owner, transfer the project, or create
   a new unique staging project ID if ownership cannot be changed. Do not create an ambiguous duplicate.
3. In the staging project, create a staging Web App, enable only staging Auth providers, create the default
   Firestore database, and enable Hosting. Do not import production Auth, Firestore, Storage, Brevo or payment data.
4. Create staging-only Razorpay Test Mode credentials and webhook secret separately. A new Firebase account
   does not create Razorpay credentials.
5. Authenticate the CLI as the staging account and verify identity/project before state-changing commands:

```powershell
npx firebase-tools logout
npx firebase-tools login
npx firebase-tools projects:list
npx firebase-tools use --add
# Select stayo-staging and use alias staging.
npx firebase-tools use staging
npx firebase-tools use
```

If `stayo-staging` does not appear, add the account as a project Owner/Editor or create the project while
logged into that account. Never point an alias at `stayoweb`; `.firebaserc` reserves that project as `production`.

6. If Cloud Functions are required, upgrade only `stayo-staging` to Blaze. A new Firebase account does not
   bypass billing. Without Blaze, use Hosting/rules/indexes only and keep booking functions/payment tests in
   the emulator; the hosted booking MVP cannot operate without Functions.

The previous staging deployment stopped at the Blaze-plan check before completion. Verify the staging
console for any partially initialized APIs/database before retrying. No production target was used.

## Preflight gates

1. Confirm a dedicated Firebase project ID, explicitly different from stayoweb. Check project ownership,
   billing for Functions/schedulers, required APIs and a staging `(default)` Firestore database.
2. Use a clean isolated staging source copy without .env.local, Functions .env, .env.stayoweb,
   production credentials, .firebase cache, imported data or old dist output. The frontend must use a
   staging Firebase web app and staging Auth authorized domain; do not reuse the current build artifact.
3. Configure staging-only Razorpay test credentials through a private local dotenv file or a secure
   secret workflow. Never paste secrets in chat. The current Functions implementation consumes
   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET from its runtime environment.
   Creating secret versions alone does not bind them to these functions.
4. Run scripts/Test-StagingPreflight.ps1 against staging-only configuration. It rejects the known production
   project, mismatched frontend targets, live-mode keys and conflicting process overrides without printing values.
   This is a local check, not proof of remote resource identity or provider authentication.
5. Build Functions and the frontend in the clean copy. Verify the built frontend has the staging project
   identity and no production endpoints or server secrets. Record a source SHA256 manifest because this
   workspace currently has no HEAD commit. Do not create a commit automatically for deployment.
6. Deploy with an explicit verified project ID and limited --only targets. Keep email delivery disabled;
   do not copy production Brevo credentials. For the booking smoke test deploy individualBooking,
   verifyBookingPayment, razorpayWebhook, expireBookingHolds and processIndividualRefunds, plus legacy
   createBooking/decideBookingRequest if testing that journey. Do not deploy unrelated email functions
   that require production sender secrets. Deploy Firestore rules and indexes; wait for index readiness.
7. Register the deployed webhook URL in Razorpay TEST mode using the separate staging webhook secret.
   Subscribe to payment.captured/payment.failed. Confirm signature validation and provider delivery logs.
   Hosting is required for a hosted checkout test unless a separately verified local staging frontend is used.

## Synthetic fixture

Create new staging-only Auth users: one guest and one owner, plus an administrator if needed. Use no
customer accounts or data. Create exactly one synthetic published/approved property with a supported
cancellation policy and HH:mm check-in time, plus one individual unit type and two named cottages.

Enable property.individualUnitBookingEnabled=true only on that fixture. Set its unit type
inventoryMode=individual_units, bookingEnabled=true, status=active. Set the units' status=available,
correct propertyId/unitTypeId, capacity and a small positive test price. No security deposit.
Other properties must retain their flags; never bulk-enable records or change quantity inventory.
The first hold preserves inventoryVersion=2. The flag at property level is required in addition to
the unit-type fields shown in the request.

## Smoke matrix

Record synthetic booking/order/payment/refund IDs and timestamps, never credentials or signatures.

| Scenario                  | Required observation                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| Availability              | Only named units; correct dates, capacity and server price                                   |
| Successful test checkout  | One 15-minute hold, captured test payment, confirmed booking and allocation                  |
| Competing checkout        | Same unit/date has one winner; another unit remains independently bookable                   |
| Callback/webhook replay   | One confirmation/allocation; duplicate delivery acknowledged                                 |
| Invalid signature         | Rejected without booking/payment mutation                                                    |
| Failed payment attempt    | No confirmation; a later valid capture is not overwritten by failure                         |
| Abandoned checkout        | Cannot confirm after deadline; scheduler releases once                                       |
| Late capture              | No inventory reclamation; full test refund queued                                            |
| Cancellation              | Preview matches saved policy; confirmation releases once; provider refund ID/status recorded |
| Owner/admin authorization | Correct owner/admin allowed; another owner/guest rejected                                    |
| Flag disabled             | New unit bookings refused; existing bookings can release/refund; no legacy reopening         |
| Legacy and quantity       | Legacy unflagged journey preserved; quantity guest request rejected                          |

Stop immediately on a production project/URL, live key, unexpected customer record or duplicate charge.
On failure disable only the synthetic property's flag; do not erase the cutover marker or payment evidence.
Ambiguous external submissions require provider reconciliation, not blind retries.

## Deployment record (not executed)

| Field                   | Recorded value                                      |
| ----------------------- | --------------------------------------------------- |
| Firebase project ID     | Awaiting confirmed dedicated staging ID             |
| Deployment timestamp    | Not deployed                                        |
| Functions               | None deployed                                       |
| Firestore rules/indexes | None deployed                                       |
| Frontend URL            | Not created/verified                                |
| Source version          | No Git HEAD; SHA256 manifest required at deployment |
| Enabled property        | None                                                |
| Provider smoke results  | Not run                                             |

References: [Firebase CLI](https://firebase.google.com/docs/cli),
[Firestore index management](https://firebase.google.com/docs/firestore/query-data/indexing),
[Razorpay checkout testing](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/),
[Razorpay webhook testing](https://razorpay.com/docs/webhooks/validate-test/).

## Windows setup commands

The Firebase CLI is already declared in the root `package.json`; a global `firebase` command is not required.
From PowerShell, use the project-local CLI:

```powershell
npx firebase-tools login
npx firebase-tools projects:list
npx firebase-tools use --add
# Select stayo-staging and name the alias staging; do not select stayoweb.
```

The staging configuration paths are `.env.staging` and `functions/.env.stayo-staging`.
Fill the public values in `.env.staging` from the `stayo-staging` Web App. Fill only the three
Razorpay TEST values in `functions/.env.stayo-staging`; never put these in the frontend file. Then run:

```powershell
.\scripts\Test-StagingPreflight.ps1 `
  -ProjectId stayo-staging `
  -WebEnvPath .env.staging `
  -FunctionsEnvPath functions\.env.stayo-staging
```

The backtick is PowerShell’s line-continuation character. Do not type a backslash after it.
Use `functions\.env.stayo-staging`, the project-ID-specific filename. The CLI alias is `staging`,
which must differ from the project ID. Do not also create `functions/.env.staging`: the CLI rejects
simultaneous alias-specific and project-specific files. The previous identical alias-specific copy
is preserved as `functions/.env.staging.backup`, which Firebase does not load for this target.

Only after the preflight passes, and after confirming the CLI selected `stayo-staging`, use:

```powershell
npx firebase-tools deploy --project stayo-staging --only functions,firestore:rules,firestore:indexes,hosting
```

Do not run this deployment command yet: the project/configuration has not been confirmed and the
placeholder files intentionally contain no credentials.
