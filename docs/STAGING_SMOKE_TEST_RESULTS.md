# Staging smoke test results

## 2026-09-21: disabled-unit guest visibility fix

Published only Hosting and `unitDetails` to `stayo-staging`. Guest previews now
use the server-filtered inventory catalogue instead of submitted unit metadata.
Maintenance/blocked/inactive units and disabled properties/types are excluded.
Admin/host management remains unchanged. Functions build, frontend typecheck/build,
and 12 focused tests passed. Live anonymous catalogue returned HTTP 200 with only
`Kerala`; `A frame` was absent. Published `/assets/index-Cykjiug6.js` matched the
local artifact at `2026-09-21T03:25:41.142Z`. No status changes, booking/payment
mutations, other resource deployments, or production access occurred.

## 2026-09-21: unit-management release published

Deployed Hosting and only `adminOperation`, `ownerUnitBookingControl`, and
`unitDetails` to explicit project `stayo-staging`. CLI completed successfully.
Verified all three ACTIVE in asia-south1 at `2026-09-21T03:05:16.672Z`; each
uses the staging APP_BASE_URL, disabled email delivery and zero secret injections.
Live Hosting asset `/assets/index-DVx6brRO.js` exactly matches the staging build
and has no production project reference. Frontend/Functions typechecks and builds
passed. Full Vitest: 206 passed, 42 skipped (emulator/environment-gated checks were
not executed). Updated the stale secret-scope test export count from 24 to 30,
explicitly checking the six new exports and retaining per-Function secret checks.

Published unit cards, gallery/editor, search/reset/sign-in flow, date display and
styled maintenance confirmation. No authenticated save, booking, payment or
maintenance mutation was invoked as part of deployment verification. No data
backfill, rules/indexes deployment, or production access occurred. The separate
booking/guest reference triggers and ID backfill remain pending. Existing Node 20,
SDK version, and frontend chunk-size warnings remain.

## Staging administrator account assignment

At the user's explicit request, the existing verified staging account
`venugopalpattipaka@gmail.com` (UID `60DrgEUGoLNXRdpUFVywOYS8Vrb2`) was assigned
the `super_admin` Auth claim and matching Firestore staff profile. Both were
read back and verified, and an audit record was created. No other accounts
were changed. Email delivery remained disabled; production was untouched.

The local `functions/.env.stayo-staging` bootstrap email was updated as well.
No Functions redeployment was necessary for the direct account-role assignment;
the deployed bootstrap-email environment value has not been changed in this
step. Sign out and sign in again to refresh the account's role. This explicitly
authorized administrator account is not a synthetic payment-test identity.

## Merged onboarding units, capacity and pricing

Combined the unit choice, capacity fields, and pricing into one dedicated
"Units, capacity and pricing" section. The description section now contains
only description and amenities. Whole-property mode retains its capacity and
base-price inputs. Multi-unit mode collects bedrooms, bathrooms, guests, and
nightly price per unit; shared booking settings appear once. Switching modes
preserves draft inputs. Submission validates units and derives legacy property
totals and the starting price from unit data. No live inventory is activated.

The focused UI regression covers duplicate field removal, mode switching,
retained values, and saved aggregate data. It passed, along with frontend
typecheck and staging build. Hosting-only deployment to `stayo-staging`
completed successfully with bundle `index-CT4uRD2R.js`. No backend, rules,
application data, payments, emails, or production resources were changed.

## Onboarding multi-unit question: placement corrected and Hosting verified

Moved the existing multiple-bookable-units section into "Tell guests about your
place", immediately after Description and before Capacity. The previous move
attempt had failed and had not changed that placement.

Synced the current onboarding source, Firebase frontend source, and staging
environment into the isolated build. Frontend typecheck and staging build passed.
The generated bundle contains the question and staging Firebase configuration;
the production-reference scan passed.

Confirmed the active project as `stayo-staging` and successfully deployed Hosting
only. The live `/host/onboarding` HTML was fetched after deployment and references
`/assets/index-DDlyrYyH.js`, matching the verified build. Fetching that live bundle
confirmed the question and "Yes, add separate units" option are present.
Authenticated browser interaction was not exercised in this verification.

The form records individual-unit details in the review application; this release
does not activate bookable inventory. Functions, rules, indexes, application data,
and production were unchanged. No payment or email was sent.

## 2026-09-18: Notification-menu Hosting release

Frontend verification passed locally in the isolated staging environment:

- Frontend typecheck passed.
- Vite staging build passed.
- The generated bundle contains the notification-menu navigation change.
- The generated bundle scan found no `stayoweb`, production project number, or
  `rzp_live_` runtime references.
- Staging Firebase configuration and Storage bucket references were retained.

Immediately before release, the active Firebase target was confirmed as
`stayo-staging`. Hosting-only deployment completed successfully to:
`https://stayo-staging.web.app`.

No Functions, Firestore rules/indexes, Storage rules, application data, or
production resources were deployed or modified. The deployment did not send
email or create accounts, bookings, payments, or refunds.

Live browser verification remains pending because the host computer-use approval
quota was unavailable. Consequently, guest/host menu opening, unread count,
click-through, read-state behavior, mobile layout, and unauthorized visibility
were not claimed as passed. The live HTML/JavaScript fetch verification was also
not completed for the same approval limit. The next safe step is to open the
staging site in an approved browser session and verify those UI behaviors.

Razorpay test-mode success/failure, signed webhook replay, ambiguous provider
response, expiry, late payment, cancellation, refund, concurrency, and complete
payment-fixture cleanup were not started in this step. No Razorpay test IDs exist
from this run. Email delivery remains disabled and production `stayoweb` remains
untouched.

## 2026-09-18: Notification defect fixed, staging Functions deployed, lightweight test passed

This section supersedes the notification blocker below. Production `stayoweb`
was not accessed or modified. No real payment, refund, email, or inventory
allocation was created. Quantity booking and production feature flags were not
enabled.

### Root cause and implementation

Individual-unit confirmation bypassed the legacy notification helper and wrote
only a booking event. The booking email trigger also returned immediately when
email was disabled, so no independent in-app delivery path existed.

The legacy helper is now shared in `functions/src/notifications.ts`, preserving
its fields and behavior. Individual confirmation uses the same notification
record shape with additive booking metadata and a deterministic SHA-256 ID of
booking ID, event type, recipient ID, and notification type. Callback, webhook
worker, and booking-trigger retries create only missing notifications, without
resetting read status or timestamps.

The notification transaction rereads the current confirmed/paid individual
booking, property owner, and recipient profiles. It sends only to the booking
guest and the matching property owner. Missing profiles or mismatched ownership
are skipped with recoverable structured warnings; later retries can fill a
missing notification. Payment confirmation and InventoryService logic are
unchanged. Notification failures cannot roll back a verified payment, and the
existing retry-enabled booking trigger provides an independent delivery path.
That path runs before the email gate without enqueueing email.

Guest and host copy includes the reference (existing reference or booking ID),
property and unit names, dates, and a link built from `APP_BASE_URL`. Host copy
also contains guest name/count, not contact details. Both use the existing
`/booking/:bookingId` details route, which permits the guest and property owner.
The existing notification rules were not changed; recipient access and the
existing authorized platform-administrator exception remain intact.

Files changed:

- `functions/src/notifications.ts` (shared legacy and idempotent individual writer)
- `functions/src/index.ts` (imports the unchanged legacy helper)
- `functions/src/individualBooking.ts` (post-confirmation notification delivery)
- `functions/src/workflowEmails.ts` (independent in-app booking-trigger delivery)
- `functions/tests/notifications.test.ts`
- `functions/tests/individualBooking.test.ts`
- `src/services/firestore.rules.test.ts`
- `src/components/NotificationCenter.tsx`
- `src/utils/notificationLink.ts` and `src/utils/notificationLink.test.ts`
- `scripts/staging-notification-smoke.cjs`

The notification-menu link handling is implemented and verified locally, but is
**not deployed**: Hosting deployment was explicitly outside this task's scope.
The deployed backend stores the correct links; the current hosted menu may still
only mark notifications read until a separately authorized Hosting release.

### Local verification

Portable Node 24 and Java 21 were used in `C:\Temp\stayo-phase3-verify`, with
Firestore emulation at `127.0.0.1:18088` and project `demo-stayo-rules-test`.
No global runtime or machine settings were changed.

- Final full Vitest: **179 passed, 10 skipped**, zero failures. The skipped tests
  are unrelated Storage emulator cases; Storage rules were unchanged.
- Individual booking/confirmation/webhook-worker replay: **38 passed**, including
  emulator concurrency coverage. This is not a live Razorpay webhook replay.
- InventoryService: **31 passed**.
- Firestore rules: **8 passed**, including anonymous/cross-user notification-read
  denial, recipient read/mark-read, and forbidden recipient changes/forgery.
- Backend tests: **15 passed**.
- Email-isolation and secret-scope/configuration tests passed in the full suite.
- Functions typecheck/build and frontend typecheck/staging build passed.
- Existing legacy notification shape and booking regressions passed.

Verification script:
`scripts/Invoke-StagingRemediationVerification.ps1`.
Build and initial suite evidence:
`C:\Temp\stayo-phase3-verify\remediation-checks-20260918-163241\results.json`.
The final full-suite rerun included the subsequently added webhook-worker test
and completed at local start time `2026-09-18 16:40:01` with the totals above.

### Deployment and live verification

Immediately before deployment, `firebase use` returned exactly `stayo-staging`.
The isolated copy contained only `.env.stayo-staging` for Functions. Deployment
used explicit `--project stayo-staging` and only these four Functions:

- `individualBooking`: ACTIVE, update time `2026-09-18T11:09:59.262538419Z`
- `razorpayWebhook`: ACTIVE, update time `2026-09-18T11:10:06.090133339Z`
- `queueBookingEmails`: ACTIVE, update time `2026-09-18T11:10:04.602057441Z`
- `verifyBookingPayment`: ACTIVE, update time `2026-09-18T11:10:07.976929465Z`

Deployment completed successfully. No Hosting, Firestore rules/indexes, Storage
rules, or other Functions were deployed. Post-deployment verification confirmed
all 24 expected Functions ACTIVE, staging links/bucket, disabled email, a safely
blocked admin test-email endpoint, payment-only Razorpay secret bindings, and the
unchanged Storage rules release. Evidence:
`docs/STAGING_FUNCTIONS_RELEASE_RESULTS.json`.

The lightweight test ran from `2026-09-18T11:10:57.426Z` to
`2026-09-18T11:11:42.757Z`. Fixture booking/property ID:
`notification-smoke-639a53fd-9c5b-4ceb-8ed7-76932a56593f`.
Synthetic profile IDs used the same prefix with `-guest` and `-host` suffixes.
No Auth accounts were needed or created. A minimal diagnostic confirmed/paid
booking snapshot exercised the deployed write trigger directly; no payment
provider transaction or allocation occurred. This does **not** prove payment
verification or full booking confirmation end-to-end.

Live assertions passed: exactly one notification per intended recipient,
reference/unit/property/date snapshots and staging links, no duplicates after
booking-write replay, preserved read status, and no matching email-outbox entry.
The authoritative booking was deleted first to make delayed trigger retries
no-ops, followed by both notifications, both synthetic profiles, and the draft
property. All six deletions and absence of remaining fixture notifications were
verified. Evidence: `docs/STAGING_NOTIFICATION_SMOKE_RESULTS.json`.

Remaining work: real Razorpay test-mode success/failure, signed webhook replay,
expiry/delayed-payment reconciliation, paid cancellation/refund, and full booking
smoke testing remain pending. Node 20 deprecation, Firebase Functions dependency,
shared-service-account IAM, and frontend bundle-size warnings remain unchanged.

## 2026-09-18: Remaining unpaid booking cleaned; notification gate blocked

### Live staging cleanup

The active project check returned `stayo-staging`. Cleanup ran only against
`projects/stayo-staging/databases/(default)` from
`2026-09-18T10:44:54.577Z` to `2026-09-18T10:45:11.497Z`.
Evidence: `docs/STAGING_SMOKE_CLEANUP_RESULTS.json`.

The exact synthetic booking `iu_0f34f1108c990d8ceea36f059077db27` was
cancelled and unpaid, with no successful payment, Razorpay order, refund, or
confirmed allocation. The other attempted booking
`iu_673f375a10544998aea4bb3a6445a309` did not exist.

Deleted eight exact synthetic documents: the unpaid booking, its booking hold,
inventory hold, two released allocations, cancellation event, and two empty
inventory-day records. Deletion used document update-time preconditions.
Follow-up reads verified deletion and no remaining hold/allocation for these
booking IDs. This supersedes the earlier remaining-booking cleanup blocker.
It is not a claim that every historical staging audit record was deleted.

Command (successful, exit 0):

```powershell
& C:\Temp\stayo-phase3-verify\.runtime\node.exe scripts/cleanup-staging-smoke.cjs --execute-stayo-staging
```

### Notification regression failure; payment phase stopped

Before creating fresh payment fixtures, source inspection found that both
`verifyBookingPayment` and the individual-unit captured-payment webhook call
`IndividualBookingService.confirm` directly. That service writes a booking event
but does not create guest/host `notifications` documents. No backend booking-event
handler fills this gap; the legacy confirmation notification path is bypassed.

Added a regression test in `functions/tests/individualBooking.test.ts` requiring
guest and owner notifications exactly once after confirmation and a duplicate
confirmation. Copied the test to the isolated verification environment and ran:

```powershell
# Working directory: C:\Temp\stayo-phase3-verify
& C:\Temp\stayo-phase3-verify\.runtime\node.exe C:\Temp\stayo-phase3-verify\node_modules\vitest\vitest.mjs run functions/tests/individualBooking.test.ts
```

Result: exit 1; **14 passed, 1 failed, 21 skipped**. Exact failure:
`AssertionError: expected [] to deeply equal [ 'guest', 'owner' ]`.
The new regression is intentionally failing until the missing behavior is fixed.
This run used the in-memory test gateway, not Razorpay or live Firestore; it is
not a live payment result. Emulator-only scenarios were not run in this command.

Following the stop-on-notification-failure gate, no fresh accounts, properties,
units, orders, payments, or refunds were created. Live Razorpay success/failure,
webhook replay, timed expiry, delayed-payment reconciliation, paid cancellation,
and refund checks remain **not executed**. No provider IDs exist for this run.
Email delivery configuration was not changed and no email was sent; no new live
email-isolation test was performed during this cleanup/regression step.

Remaining blocker: implement idempotent individual-unit in-app confirmation
notifications, verify locally, and obtain staging deployment authorization before
resuming live payment smoke tests. No application implementation was changed or
deployed in this step. Production `stayoweb` was not accessed or modified.
Existing Node runtime and shared-service-account IAM warnings remain unchanged.

## 2026-09-18: Individual-unit staging smoke test pre-payment phase passed

The active Firebase project check returned `stayo-staging`. The deployed backend
safety verification passed before the run: email delivery was disabled, the
individual-unit path was enabled only by the synthetic fixture, and quantity
booking was not exposed.

Run: `2026-09-18T08:53:14.281Z` to `2026-09-18T08:55:29.337Z`.
Synthetic run ID and property ID:
`smoke-1092fdb4-2898-4a4d-a17e-8b6b9d0c5f8c`.
Synthetic UIDs:

- `smoke-1092fdb4-2898-4a4d-a17e-8b6b9d0c5f8c-guest` (`guest`)
- `smoke-1092fdb4-2898-4a4d-a17e-8b6b9d0c5f8c-owner` (`owner`)
- `smoke-1092fdb4-2898-4a4d-a17e-8b6b9d0c5f8c-super_admin` (`super_admin`)

Synthetic unit type: `0XYR916FufSxTFdxKKZl`.
Units: `emW2SQ15Zq0ofrD7pU3i` (Unit A) and `SiQ5phGPmv2LlfHPBBt3` (Unit B).
Dates: `2026-10-18` through `2026-10-20`.

Passed checks:

- No previous synthetic accounts or named test property existed.
- Host created the synthetic property; guest read the published property.
- Guest saw both individual units.
- Valid dates and server-side pricing were accepted.
- Equal check-in/check-out was rejected.
- Capacity over the unit limit was rejected.
- Quantity input was rejected by the individual-unit guest API.
- Concurrent requests produced exactly one hold; the competing request returned `ABORTED`.
- The server hold duration was approximately 15 minutes (`892918` ms).
- The unpaid booking remained unconfirmed.
- Duplicate booking creation returned the existing booking idempotently.
- The held unit became unavailable while the other unit remained available.
- Host and admin booking reads succeeded.
- Unpaid cancellation released the hold; repeated cancellation was harmless.
- The cancelled unit became available again.

Booking IDs observed: `iu_0f34f1108c990d8ceea36f059077db27` and
`iu_673f375a10544998aea4bb3a6445a309`. No Razorpay order, payment, or refund ID
was created. No email was sent.

Cleanup completed for the property feature flag, inventory reservations, unit
catalogue, and all three synthetic Auth users. The harness retained one exact
unpaid booking document as evidence. A follow-up deletion of the two exact
synthetic booking IDs and related hold/payment/refund/event documents was blocked
by the host command-approval usage limit. No cleanup retry or workaround was
attempted. This leaves a known staging-only cleanup item; no paid booking,
payment, refund, active hold, or production record is involved.

The Razorpay success, failed-payment, duplicate-webhook, expiry, refund,
notification, and email-blocking scenarios remain pending. They were not marked
passed without a real test-mode provider transaction. The full smoke-test gate is
therefore incomplete. Production `stayoweb` was not accessed or modified.

## 2026-09-18: Corrected staging Functions deployed and verified

Project: `stayo-staging` (number `280797930818`), region `asia-south1`.
Deployment completed successfully; all 24 Functions reported successful updates.
Deployed Function update timestamps range from `2026-09-18T04:21:47.138330866Z`
through `2026-09-18T04:22:05.347309490Z`. Post-deployment verification completed
at `2026-09-18T04:22:48.126Z`.

### Pre-deployment evidence

- Current Functions source matched the previously verified isolated copy.
- Portable Node 24 Functions typecheck/build passed again; all 11 email-isolation,
  staging configuration and secret-binding assertions passed again.
- The reviewed Functions dotenv file contains only staging APP_BASE_URL,
  disabled email, and synthetic admin/test-recipient configuration; no payment or
  Brevo credentials. Only this reviewed file was copied into the isolated
  Functions directory; no ambient production dotenv files were included.
- Source and compiled Functions code: 30 files scanned, no `stayoweb`, production
  project number, or `rzp_live_` references. Combined relative-path/content SHA256:
  `901952012a16f492bb40481921c6c5bc58c3299f155ba9e9a7a00b59286b20a1`.
- Earlier 163-test Vitest, inventory, Firestore rules and frontend evidence remains
  recorded below; those suites were not rerun in this deployment-only task.
- The isolated directory initially had no active project. `firebase use
stayo-staging` selected staging there, and an exact `firebase use` output check
  immediately before deployment confirmed `stayo-staging`.

Deployment command, from `C:\Temp\stayo-phase3-verify`, with portable Node on the
process-local PATH and staging-only process configuration:

```powershell
& .\.runtime\node.exe node_modules/firebase-tools/lib/bin/firebase.js deploy --project stayo-staging --only functions --non-interactive
```

### Functions deployed

```text
adminOperation             adminWorkspace
createBooking              createSupportCase
decideBookingRequest       deliverWorkflowEmails
expireBookingHolds         individualBooking
inventoryCommand           manageEmailTemplates
manageUnitCatalogue        processIndividualRefunds
queueAdminHostEmails       queueAdminPropertyEmails
queueAdminSupportEmails    queueBookingEmails
queuePaymentEmails         queueWelcomeEmails
quoteStay                  razorpayWebhook
scheduleStayEmails         sendAdminTestEmail
setUserRole                verifyBookingPayment
```

### Post-deployment safety results

`scripts/verify-staging-functions-release.cjs` PASSED. Sanitized per-Function
evidence: `docs/STAGING_FUNCTIONS_RELEASE_RESULTS.json`.

- All expected 24 Functions are ACTIVE in staging and `asia-south1`.
- Every Function's Firebase configuration uses project `stayo-staging` and bucket
  `stayo-staging.firebasestorage.app`.
- Every Function uses `APP_BASE_URL=https://stayo-staging.web.app`,
  `EMAIL_DELIVERY_DISABLED=true`, and synthetic identity configuration.
- No plaintext Razorpay/Brevo credentials, production project references, live-key
  prefixes, or production URLs were found in deployed environment variables.
- Only `createBooking`, `decideBookingRequest`, `verifyBookingPayment`,
  `individualBooking`, `processIndividualRefunds`, and `razorpayWebhook` receive
  Razorpay key ID/secret bindings. Only `razorpayWebhook` receives the webhook
  secret. All references target staging Secret Manager. The other 18 Functions
  have no secret bindings; no Function has a Brevo binding or secret volume.
- One empty, unauthenticated `sendAdminTestEmail` probe returned HTTP 400,
  `FAILED_PRECONDITION`, and exactly `Email delivery is disabled in this
environment.` The reviewed guard runs before auth lookup, input handling,
  writes and provider calls. No email was sent and no account was needed.
- Storage rules release ID and timestamp are unchanged:
  `projects/stayo-staging/rulesets/2ced59b1-40fd-4c79-a8fe-db7611a0fa5f`,
  `2026-09-17T19:13:29.315888Z`.
- Quantity inventory remains unavailable in the deployed individual-unit guest
  booking path: source requires `inventoryMode === "individual_units"`, sets
  quantity to 1, and requires the per-property opt-in flag. No property flags
  were enabled. Booking mutations were deliberately not exercised in this task.

### Warnings and resolved checks

An additional backend test invocation initially omitted process-local Firebase
configuration and returned 12 passed / 3 failed with `Firebase project is not
configured.` This was a test invocation error, not a code defect. The same command
with `GCLOUD_PROJECT=stayo-staging`, staging `APP_BASE_URL`, and
`EMAIL_DELIVERY_DISABLED=true` passed all 15 tests; no code changes were needed.

Firebase warned that the deployed Node 20 runtime is deprecated and will be
decommissioned on 2026-10-30, and that the Functions SDK is outdated. Runtime/SDK
upgrades were not included in this deployment scope. Portable Node 24 was used
for local tooling; the deployed runtime remains the existing Node 20 setting.

Secret isolation verified here means per-Function secret injection, not separate
IAM identities. The runtime service account is shared; the CLI granted it access
to the three staging Razorpay secrets as part of deployment. Do not interpret
this report as proof that unrelated Functions cannot explicitly call Secret
Manager using that shared identity. No separate-service-account hardening was
performed in this task, and no secret values were printed or inspected.

No blocking deployment or requested post-deployment verification failures remain.
Only Functions and their deployment-managed supporting resources were updated.
No Hosting, Firestore rules/indexes, Storage rules, or application data were
deployed or changed. No accounts, properties, bookings, payments, refunds, or
emails were created. Production was not accessed or modified. Stop here; the
controlled booking/Razorpay smoke test has not started.

## 2026-09-18: Authenticated live Storage verification PASSED

Scope: `stayo-staging` only, bucket `stayo-staging.firebasestorage.app`.
Firebase CLI `use` returned exactly `stayo-staging` before mutations. Bucket
metadata confirmed project number `280797930818`. The staging Web App SDK
configuration was fetched from the staging project, and each signed-in ID token
was verified for the staging audience, fixture UID, and assigned test role.

Run: `2026-09-18T04:04:25.727Z` to `2026-09-18T04:05:30.264Z`.
Command (portable Node 24):

```powershell
& C:\Temp\stayo-phase3-verify\.runtime\node.exe scripts/verify-live-staging-storage.cjs --execute-stayo-staging-storage-only
```

Preflight found no deployed Auth/Storage event-triggered Functions, no Auth
blocking hooks, and no enabled workflow-email configuration. Only Auth records
and temporary Storage fixtures were created; no Firestore user/profile documents
or property records were created. Random temporary passwords and tokens remained
in memory and are not included in the report.

Synthetic UIDs and test roles (all deleted after verification):

| UID                                                             | Test role     |
| --------------------------------------------------------------- | ------------- |
| `storage-test-f2de1b06-c978-475c-ad65-a5c5d0fa5a37-guest`       | `guest`       |
| `storage-test-f2de1b06-c978-475c-ad65-a5c5d0fa5a37-owner`       | `owner`       |
| `storage-test-f2de1b06-c978-475c-ad65-a5c5d0fa5a37-super_admin` | `super_admin` |

All 11 live assertions passed. Permission checks used Firebase Storage HTTP
requests with end-user ID tokens or no token, not privileged IAM access.

| Check                                      | Live result                   |
| ------------------------------------------ | ----------------------------- |
| Valid owner private-file upload            | HTTP 200                      |
| Owner reads own private file               | HTTP 200; bytes match fixture |
| Anonymous private-file read                | HTTP 403                      |
| Cross-user private-file read               | HTTP 403                      |
| Unauthorized super-admin private-file read | HTTP 403                      |
| Oversized private upload (5 MiB + 1 byte)  | HTTP 403                      |
| Valid owner public-image upload            | HTTP 200                      |
| Anonymous public-image access              | HTTP 200; bytes match fixture |
| Unmatched-path anonymous read              | HTTP 403                      |
| Unmatched-path owner read                  | HTTP 403                      |
| Unmatched-path admin write                 | HTTP 403                      |

Cleanup PASSED: both uploaded objects were deleted using generation-matched,
exact-path privileged cleanup requests; subsequent metadata reads returned 404.
The two denied-upload paths were also confirmed absent. All three synthetic Auth
users were deleted and subsequent UID lookups confirmed `auth/user-not-found`.
Privileged cleanup was not used as evidence of Storage rules enforcement.
Sanitized machine-readable evidence: `docs/STAGING_STORAGE_LIVE_RESULTS.json`.

No live Storage defect was found. Storage rules were not modified or redeployed.
No Functions, Hosting, or Firestore resources were deployed. No bookings,
properties, payments, refunds, email verification, password reset, notification,
or application Function calls were made. Production was not accessed or modified.

The authenticated live Storage blocker is resolved. Functions deployment remains
NOT ATTEMPTED, as explicitly requested. This run stops after Storage verification;
it does not claim post-deployment Functions safety verification is complete.

## 2026-09-18: Live read-only verification resumed; authenticated gate blocked

- Firebase CLI `use` confirmed the active project is exactly `stayo-staging`.
- `verify-staging-storage-release.cjs` succeeded: deployed rules exactly match
  local `storage.rules`, SHA256
  `7dde6b9124724229848832f63e750c667f63f2eee292c5668e042d2e36289082`.
  Ruleset: `projects/stayo-staging/rulesets/2ced59b1-40fd-4c79-a8fe-db7611a0fa5f`.
  Release timestamp: `2026-09-17T19:13:29.315888Z`.
- `verify-staging-readiness.cjs` succeeded: bucket
  `stayo-staging.firebasestorage.app` belongs to project number `280797930818`,
  is the Firebase default bucket, and has no public IAM grants.
- Live anonymous request to the unmatched connectivity path returned HTTP 403.
  This does not establish authenticated private-file or upload behavior.
- Staging Secret Manager metadata confirms enabled latest versions for
  `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
  No secret payload was accessed; this does not prove deployed function binding
  or per-function IAM isolation.
- Read-only staging Auth lookup found none of the three requested fixtures:
  `staging-guest@example.invalid`, `staging-host@example.invalid`, and
  `staging-admin@example.invalid`. No accounts were created.

Live owner, cross-user, unauthorized-admin private reads, valid/oversized uploads,
and public-image reads remain NOT EXECUTED. The user prohibits account creation;
without existing authenticated synthetic fixtures these checks cannot proceed.
Privileged bucket access is not a substitute for end-user rules evaluation.

Local evidence reviewed, not rerun in this attempt: isolated report
`C:\Temp\stayo-phase3-verify\remediation-checks-20260917-234329\results.json`
records successful Functions/frontend typechecks and builds, backend tests, full
Vitest, inventory tests, and Firestore rules tests. Prior totals are 163 Vitest,
31 inventory, 7 Firestore rules, and 15 backend tests passed. The subsequent
`storage-rules-fix-final.log` confirms 10 Storage tests passed. Current Functions
source file hashes match the isolated verified copy. Earlier email-isolation and
configuration evidence remains local evidence, not post-deployment verification.

Functions deployment: NOT ATTEMPTED because the live Storage gate is incomplete.
Post-deployment Functions checks: NOT EXECUTED. Required next decision: provide
existing synthetic staging fixtures or explicitly authorize their narrowly scoped
creation before the deployment gate can be completed. Do not provide credentials
in chat.

Only read-only staging cloud checks and this documentation update were performed.
No rules or code deployed; no accounts, objects, bookings, payments, refunds, or
emails created. Production was not accessed or modified.

## 2026-09-18: Functions deployment gate paused

The requested live Storage verification could not start. The authorized read-only
command was rejected by the host automatic approval system because the usage limit
was exhausted. Since the live gate did not run, the Functions-only deployment was
not attempted.

No Storage rules, Functions, Hosting, Firestore resources, application data,
accounts, bookings, payments, emails or production resources were changed in this
attempt. The prior local evidence remains: 10 Storage tests and 15 backend tests
passed, and the corrected Storage rules were deployed to `stayo-staging`.

## 2026-09-18: corrected Storage rules deployed

The user-provided Firebase CLI output confirms a Storage-only deployment to
`stayo-staging` completed successfully. The CLI compiled and released
`storage.rules`; no Functions, Hosting, Firestore rules/indexes, application data,
accounts, bookings, payments, emails or production resources were targeted.

Command used:

```powershell
& C:\Temp\stayo-phase3-verify.runtime\node.exe C:\Temp\stayo-phase3-verify\node_modules\firebase-tools\lib\bin\firebase.js deploy --project stayo-staging --only storage --non-interactive
```

CLI result: `firebase.storage: rules file storage.rules compiled successfully`,
`storage: released rules storage.rules to firebase.storage`, `Deploy complete!`.
The Firebase project console reported by the CLI is `stayo-staging`.

The corrected source was previously verified locally with 10 Storage tests and 15
backend tests. A follow-up live bucket/rules readback was attempted by the agent
but blocked by the host approval usage limit, so this record relies on the user's
successful CLI output for deployment confirmation. No credentials were printed.

## 2026-09-18: private upload read fix verified; deployment blocked

The Storage rule was corrected so private-upload reads use only the authenticated
user ID. Upload and update operations retain the 5 MiB `request.resource.size`
limit. Anonymous, cross-user and admin reads remain denied; unmatched paths remain
deny-by-default. Property image read/write/delete rules are unchanged.

Local rule change:

```text
match /user-uploads/{userId}/{fileName} {
  allow read: if signedIn() && request.auth.uid == userId;
  allow create, update: if signedIn() && request.auth.uid == userId
    && request.resource.size < 5 * 1024 * 1024;
}
```

Portable Node 24 and Java 21 Storage emulator verification completed in the isolated
copy. Storage rules tests: **10 passed, 0 failed**. Coverage includes owner read
success, anonymous/cross-user/admin read denial with HTTP 403, valid upload/update,
oversized upload/update rejection, public property image reads, owner/reviewer
permissions, cross-owner denial, invalid content type, delete restrictions and
deny-by-default unmatched paths. Existing backend tests: **15 passed, 0 failed**.

The active Firebase project was confirmed as `stayo-staging`. The existing rules file
was fingerprinted after the fix; SHA256:
`7DDE6B9124724229848832F63E750C667F63F2EEE292C5668E042D2E36289082`.

Required deployment command:

```powershell
& C:\Temp\stayo-phase3-verify\.runtime\node.exe C:\Temp\stayo-phase3-verify\node_modules\firebase-tools\lib\bin\firebase.js deploy --project stayo-staging --only storage --non-interactive
```

Deployment result: **not executed**. The host automatic approval system rejected
the authorized command because the usage limit was exhausted. No workaround was
attempted. Therefore the corrected rule is verified locally but is not yet released
to staging. No Functions, Hosting, Firestore rules/indexes, production resources,
accounts, bookings, payments or emails were touched.

## 2026-09-18: unchanged Storage rules deployed to staging only

The user explicitly authorized only staging Storage rules deployment. Before
deployment, `firebase use` returned `stayo-staging`, and the complete existing
`storage.rules` was shown to the user. The file was not edited.

Command run from the source workspace:

```powershell
& C:\Temp\stayo-phase3-verify\.runtime\node.exe C:\Temp\stayo-phase3-verify\node_modules\firebase-tools\lib\bin\firebase.js deploy --project stayo-staging --only storage --non-interactive
```

Result: compilation succeeded, Storage rules release succeeded, exit code 0.
Release timestamp: `2026-09-17T18:37:38.082444Z` (2026-09-18 00:07:38 IST).
Release: `projects/stayo-staging/releases/firebase.storage/stayo-staging.firebasestorage.app`.
Ruleset: `projects/stayo-staging/rulesets/6d8b9d02-a2ac-4d45-8f31-7e64116be482`.
Read-only retrieval confirmed the deployed rules exactly match the reviewed file.
Before/after/deployed SHA256:
`44d06452b050b1ea98c5268dea40b5d35ddeeefd92e7ccf3403698b0ca983fd8`.

### Live connectivity passed

`scripts/verify-staging-readiness.cjs` now exits 0. The expected bucket
`stayo-staging.firebasestorage.app` belongs to staging project number `280797930818`,
is linked as its Firebase default bucket, and has no public bucket IAM grants.
The anonymous GET for a nonexistent unmatched private object now returns HTTP 403,
resolving the earlier HTTP 400 missing-rules-release error. No cloud objects were
uploaded, changed or deleted. `scripts/verify-staging-storage-release.cjs` exits 0
and records the release/source identity above.

### Storage rules tests: 7 passed, 1 existing defect

Portable Node 24 and Java 21 ran the Storage emulator for demo project
`demo-stayo-storage-test`, bound to `127.0.0.1:19199`. Only simulated authenticated
contexts and temporary emulator objects were used; no Firebase Auth accounts were
created. Emulator downloads stayed in the isolated `.runtime/emulators` directory.
PATH changes were process-local only. The emulator shut down after the test run.

Working directory: `C:\Temp\stayo-phase3-verify`. Command:

```powershell
.\.runtime\node.exe node_modules/firebase-tools/lib/bin/firebase.js emulators:exec --only storage --project demo-stayo-storage-test --config firebase.storage-test.json "C:/Temp/stayo-phase3-verify/.runtime/node.exe node_modules/vitest/vitest.mjs run functions/tests/storageRules.test.ts --maxWorkers=1 --testTimeout=15000 --hookTimeout=30000"
```

Evidence: `C:\Temp\stayo-phase3-verify\storage-rules-verification.log`.
Passed coverage: unmatched paths deny read/write/delete even to an admin; public
property images remain readable; anonymous property writes/deletes are denied;
owners and reviewers can manage authorized images; cross-owner/guest writes are
denied; content-type and 10 MiB property-image limits are enforced; private uploads
require the matching user and remain below 5 MiB.

Failed test: `allows the matching user to read their private upload`.
Exact error: `storage/unauthorized` for `user-uploads/guest-a/private.png`.
Rules runtime: `storage.rules line [8], column [113]. Null value error.`
Root cause: the existing combined `allow read, write` condition accesses
`request.resource.size`, which is unavailable during a read. The rule denies a
legitimate private-file read. This is a functional restriction, not a public-access
leak; deny-by-default remains intact. The test remains failing to document it.
No fix was applied because the user prohibited rule changes except for compilation,
and compilation succeeded. A separately authorized change should split reads from
write-size validation and regression-test it before publishing another release.

No Functions, Hosting, Firestore rules/indexes, production resources, property flags,
bookings or payments were changed. No emails were sent. The Functions deployment
from the earlier task remains unperformed under this Storage-only authorization.

## 2026-09-17: isolated verification passed; Storage gate blocks deployment

No deployment was performed. The Functions-only deployment gate remains closed
because the staging application's Storage connectivity test fails. Publishing a
Storage rules release is outside the current Functions-only deployment scope.

Runtime: portable Node `v24.19.0`, portable Temurin Java `21.0.12.1`, isolated root
`C:\Temp\stayo-phase3-verify`. No global PATH, npm, Java or OneDrive settings changed.
The loopback Firestore emulator used `demo-stayo-rules-test` on `127.0.0.1:18088`
and was stopped after verification. No production resources were accessed.

Passing final command (run from the source workspace):

```powershell
.\scripts\Invoke-StagingRemediationVerification.ps1
```

Exact underlying commands, exit codes and output are recorded in
`C:\Temp\stayo-phase3-verify\remediation-checks-20260917-234329\results.json`
and adjacent logs. Results:

- Functions typecheck and build passed.
- Node backend tests: 15 passed, none skipped.
- Full Vitest: 163 passed across 20 files, none skipped, including individual-unit
  concurrency/quantity-rejection tests and the 11 isolation/configuration checks.
- Separate InventoryService run: 31 passed.
- Separate Firestore rules run: 7 passed.
- Frontend typecheck and staging build passed; existing large-chunk warning only.
- Staging dotenv confirms synthetic identities, `EMAIL_DELIVERY_DISABLED=true`,
  `APP_BASE_URL=https://stayo-staging.web.app` and the expected staging Storage bucket.
- Email URL validation now rejects incorrect staging origins; admin test-email
  requests are blocked before authentication/provider access. Missing project
  identity also blocks delivery. Tests assert that the provider is not called.
- Endpoint metadata tests confirm Razorpay bindings only on the six payment
  Functions, the webhook secret only on razorpayWebhook, and no Brevo bindings
  for staging. Payment values are absent from staging dotenv.
- Source and freshly compiled Functions runtime scan found no `stayoweb`,
  `171626151320` or `rzp_live_` references. The verified compiled output was copied
  back to the source workspace. No runtime frontend changes were deployed.
- Functions upload exclusions now omit dotenv files/backups, node_modules and tests.

### Initial local failure, resolved

Command (working directory `C:\Temp\stayo-phase3-verify`):

```powershell
& .\.runtime\node.exe node_modules/vitest/vitest.mjs run
```

Initial result: 154 passed, 2 timed out and 7 skipped after a rules setup timeout.
Exact errors: `Test timed out in 5000ms`, `Hook timed out in 10000ms`, and cleanup
`Cannot read properties of undefined (reading 'cleanup')` following failed setup.
Evidence: `remediation-checks-20260917-233854\vitest-full.log` under the isolated root.
Cold Firebase imports and emulator setup exceeded defaults with unrestricted worker
concurrency. The runner now uses `--maxWorkers=2 --hookTimeout=30000 --testTimeout=15000`;
cleanup guards unsuccessful setup. Assertions remain unchanged, and the full rerun
passed with no skips. Staging APP_BASE_URL validation was also hardened before this run.

### Outstanding Storage connectivity failure

Exact read-only command:

```powershell
& C:\Temp\stayo-phase3-verify\.runtime\node.exe C:\Temp\stayo-phase3-verify\scripts\verify-staging-readiness.cjs
```

Exit code: 1. Error: `Anonymous private-path check failed: HTTP 400`.
The probe GETs a nonexistent private object; it does not write/list customer files.
The Firebase response reports:

```text
Your bucket has not been set up properly for Firebase Storage. Please visit
'https://console.firebase.google.com/project/stayo-staging/storage/rules'
to set up security rules.
```

Root cause: the newly provisioned Firebase default bucket has no Storage rules
release. This is not a credential or bucket-name mismatch. Read-only checks passed
for bucket `stayo-staging.firebasestorage.app`, project number `280797930818`, Firebase
default-bucket linkage and absence of public bucket IAM bindings. The three staging
Razorpay Secret Manager latest versions are ENABLED; no payloads were accessed.

Required next action: authorize publishing the existing reviewed `storage.rules`
to staging only, rerun the connectivity gate, then deploy Functions only if all
checks pass. Deployed Functions still retain the prior configuration until then.
No accounts, properties, flags, bookings, payments or emails were created.

## 2026-09-17: remediation prepared; deployment pending

Staging-only remediation was applied locally and to staging configuration where
explicitly required:

- Firebase Storage API was enabled in `stayo-staging` and the default bucket
  `stayo-staging.firebasestorage.app` was provisioned and verified. No production
  bucket was accessed or changed.
- `SUPER_ADMIN_EMAIL=staging-admin@example.invalid`,
  `BREVO_TEST_RECIPIENT=staging-mail@example.invalid`, and
  `EMAIL_DELIVERY_DISABLED=true` are set in the project-specific staging dotenv.
- Razorpay credentials were migrated to staging Secret Manager references and
  removed from `functions/.env.stayo-staging`. Values were not printed.
- Razorpay secret bindings were added only to payment/webhook Functions.
- Staging email delivery now fails closed, including the Admin test-email action,
  and workflow action URLs derive from the active Firebase project. Automatic
  workflows remain disabled.
- Storage rules were reviewed and unchanged; they require owner/reviewer auth,
  image content type and size limits for property images, with deny-by-default
  fallback.
- Local email-isolation tests passed: 2 tests.

The Functions source and generated `functions/lib` output now need a clean compile
before deployment. The elevated compile/deploy command was rejected by the host
usage limit, so this remediation has **not** been deployed. The local non-elevated
Node runtime still fails before project loading with the known `EPERM` path error.
Do not run smoke tests or assume the deployed Functions have these fixes until a
Functions deployment completes and backend verification is rerun.

## 2026-09-17: read-only backend safety verification

Result: Firebase resource targeting verified, but overall smoke-test safety gate
not passed. No deployment or cloud configuration mutation was performed.

Read-only Cloud Functions v2 metadata returned 24 ACTIVE functions, all under
`projects/stayo-staging/locations/asia-south1/functions`, runtime `nodejs20`.
All use `280797930818-compute@developer.gserviceaccount.com` and FIREBASE_CONFIG
projectId `stayo-staging`. The backend initializes the default Admin app and uses
default `getFirestore()` / `getAuth()`; no explicit production Firebase app or
production Firestore path was found in backend source/compiled output.

- Firestore metadata: `projects/stayo-staging/databases/(default)`, FIRESTORE_NATIVE,
  location `nam5`. Firestore Eventarc triggers also use `nam5` and `(default)`.
  Functions run in `asia-south1`; this cross-region layout should be noted for latency.
- Auth configuration GET succeeded: `projects/280797930818/config`. No users were read.
- Runtime Storage target: `stayo-staging.firebasestorage.app`. Bucket listing succeeded
  but contained only the two staging Functions source/upload buckets. The configured
  application bucket is absent; application Storage readiness is not verified.
- All runtime environments contain `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
  `RAZORPAY_WEBHOOK_SECRET`, `BREVO_TEST_RECIPIENT`, `SUPER_ADMIN_EMAIL`,
  `FIREBASE_CONFIG`, `GCLOUD_PROJECT`, `FUNCTION_REGION`, `FUNCTION_TARGET`,
  `FUNCTION_SIGNATURE_TYPE`, `EVENTARC_CLOUD_EVENT_SOURCE`, `LOG_EXECUTION_ID`.
  Values were not printed. Scanning environment values found no `stayoweb`,
  production project number `171626151320`, or `rzp_live_` matches.
- All deployed Razorpay key IDs have the test prefix; payment and webhook secrets
  are present. They are ordinary runtime environment variables, not secret bindings,
  and are supplied even to unrelated email/admin functions. Limit scope in a future
  approved configuration change. No provider call or credential comparison with
  production was performed; provider validity and webhook registration remain unverified.
- Staging webhook service URL from deployed metadata:
  `https://razorpaywebhook-hydwsppr6a-el.a.run.app`.
- `sendAdminTestEmail` and `deliverWorkflowEmails` bind
  `projects/stayo-staging/secrets/BREVO_API_KEY/versions/1`. Secret contents were
  never accessed, so staging reference ownership does not prove credential isolation.
- Exact read of staging `emailConfiguration/workflows` returned 404. Source gates
  workflow delivery on `enabled === true`; automatic workflows default to disabled.
  This does NOT disable `sendAdminTestEmail`, which independently sends via Brevo.
- `BREVO_TEST_RECIPIENT` and `SUPER_ADMIN_EMAIL` are not example.invalid synthetic
  identities. Their values are withheld. Replace or isolate them before synthetic
  admin/email testing; this is not proof those accounts exist in staging Auth.
- Backend source and local compiled email output retain production-site URLs in
  `email`, `mailTemplates` and `workflowEmails`, plus real sender/reply-to addresses
  and `https://api.brevo.com/v3/smtp/email`. No safe sink or staging-wide send kill
  switch was found. Deployed source archive was not downloaded or independently
  compared; runtime metadata verification does not establish exact source equality.

Verification helper: `scripts/verify-staging-backend.cjs`, hardcoded staging target,
GET-only resource inspection using the existing CLI login; emits sanitized metadata
only. No secret payload access, user listing, payment APIs, mail function invocation,
accounts, properties, holds, bookings, payments or feature flag changes occurred.

Next approved remediation should address the absent Storage bucket, real identity
configuration and fail-closed email isolation before smoke testing. Production
resources were not accessed or modified. The requested alternate smoke-test document
remains absent; the existing `STAGING_MVP_SMOKE_TEST.md` is the available plan.

## 2026-09-17: frontend redirect correction deployed

Verified at `2026-09-17T19:07:56+05:30`. Hosting-only deployment to
`stayo-staging` completed successfully. No Functions, rules, indexes, production
resources, account records, property flags, bookings or emails were modified.

- Replaced the parser-only production base in `src/lib/loginDestination.ts`
  with `https://redirect.invalid`. Returned destinations remain relative.
- Redirect regression suite: 4 tests passed, covering defaults, staff destinations,
  relative query/fragment preservation, normalization and unsafe input rejection.
- Frontend TypeScript check passed. Staging build passed (existing chunk-size warning).
- Build used an isolated temporary env directory containing only `.env.staging`;
  local preflight passed before building.
- Artifact scan found no `stayoweb`, live Razorpay key prefix, private-key marker,
  or Brevo key prefix. Staging project and Auth domain were present. This is a
  limited pattern scan, not a comprehensive credential audit.
- Deployed `/assets/index-CX22L8gv.js` was fetched from staging and matched the
  verified local artifact exactly. SHA256:
  `2A5F698659E89F1C9D219DB5B39A2734C8AA6EA4398E4908163C81DA3E1F2D2B`.

Source/output search also found production references in backend email source,
compiled backend email output, tests, operational documentation and project
configuration. Those were not changed or deployed in this frontend-only correction.
The old frontend output contained the reference; the replacement output does not.
`docs/MULTI_UNIT_MVP_STAGING_SMOKE_TEST.md` was absent; the existing
`docs/STAGING_MVP_SMOKE_TEST.md` was used instead.

The frontend-reference blocker is resolved. Backend resource identity, Razorpay
test-mode/webhook configuration and email-disablement gates remain pending before
synthetic account creation or booking smoke tests.

## 2026-09-17: environment gate incomplete

Target: `stayo-staging` / `https://stayo-staging.web.app`.
Deployment completion is confirmed by the user-provided CLI log, not by a new deployment.

Read-only HTTP inspection fetched staging HTML and its referenced JavaScript asset
`/assets/index-BbYxuJru.js`. The asset contains both `stayo-staging` and `stayoweb`.
Checks for `rzp_live_`, `BEGIN PRIVATE KEY`, and `xkeysib-` were negative. These
limited pattern checks are not a complete credential-leak audit.

Local source `src/lib/loginDestination.ts` uses `https://stayoweb.web.app` as a
hardcoded URL-parser base and origin comparison. It returns only relative paths;
this is not evidence of a production network request. It nevertheless fails the
requested no-production-reference gate. Replace this parser-only base with a
reserved non-production origin, regression-test redirects, and verify a corrected
staging artifact before resuming. No source fix or deployment was performed here.

Deployed Firebase configuration, Auth, Firestore, Storage, Functions runtime
configuration, Razorpay test credentials/webhook registration, and email delivery
disablement have not yet been fully verified. Do not infer those from deployment
success or the presence of the staging project string.

Synthetic account creation is paused pending the environment gates. No accounts,
property fixtures, holds, payments, refunds, or emails were created. No property
flags were enabled. No production resources were accessed and no deployment was run.

## 2026-09-18: admin unit details recovery

The admin property review and edit experience now preserves and displays the individual-unit details submitted during onboarding. Approval copies validated unit metadata to the property record. For older properties where approval omitted those fields, the admin screens safely recover the uniquely matching owner submission without writing or activating inventory. Ambiguous or cross-owner submissions are ignored.

- Added validated submitted-unit compatibility contracts with safe defaults for legacy room fields.
- Added individual-unit summaries to admin property detail pages, including capacity and nightly price.
- Added unit editing to the complete admin property form; active inventory records remain read-only through this form.
- Added regression coverage for preservation, validation, owner matching, ambiguity handling, and legacy compatibility.
- No payment, booking allocation, quantity inventory, production data, or production deployment was changed.
- Local verification passed: frontend and Functions typechecks, focused unit/recovery tests, full Vitest suite (161 passed, 42 skipped), and staging frontend build.
- Staging deployment is pending because the isolated Firebase CLI could not read the existing local CLI login file (`EPERM` on `C:\Users\vpatt\.config\configstore\firebase-tools.json`). No deployment workaround was attempted.

## 2026-09-20: individual-unit activation prerequisite check

Read-only inspection targeted only `stayo-staging`, property `ekycQMn8qGAyCNIOzXrO`.
The property is published and approved, with two submitted preview units, but no
`unitTypes` or `propertyUnits` records. Individual-unit booking is not enabled.
One legacy booking and its booking hold are both expired; no inventory holds were found.

Activation is blocked pending a cancellation-policy decision. The stored value is
`Cancellation policy available before booking.`, whereas the individual booking
service requires `flexible`, `moderate`, or `strict`. Changing this without an
explicit decision would invent refund terms. No cloud data, flags, accounts,
payments, emails, or deployments were changed. Production was not accessed.
Read-only diagnostic: `scripts/inspect-staging-unit-activation.cjs`.

## 2026-09-20: admin inventory setup deployment

- Deployed only `functions:adminOperation` with explicit `--project stayo-staging`.
- Firebase CLI reported successful update and deployment completion.
- Read-only Cloud Functions verification: `adminOperation`, `asia-south1`, ACTIVE;
  update timestamp `2026-09-20T12:19:36.273566315Z`.
- Deployed APP_BASE_URL matches `https://stayo-staging.web.app` and
  EMAIL_DELIVERY_DISABLED remains `true`. No secret values printed.
- Functions compilation passed; targeted setup/control tests: 18 passed.
- No Hosting, Firestore rules/indexes, Storage rules, or other Functions deployed.
- No setup action invoked: property inventory, booking flags and cancellation
  policy were not changed. No accounts, payments or emails created.
- Host callable `ownerUnitBookingControl` remains undeployed in this scope.
- Existing Node 20 deprecation and SDK-version warnings remain.
- Production was not accessed or modified.

## 2026-09-20: unitDetails deployment

Deployed only `functions:unitDetails` to explicit project `stayo-staging`.
Functions compilation and six targeted details/gallery tests passed. Verified
ACTIVE in `asia-south1`, update time `2026-09-20T17:27:00.727452276Z`, with no
secret injections. Read-only public unit-list callable returned HTTP 200 and
two units for `ekycQMn8qGAyCNIOzXrO`. Authenticated save was not invoked;
the user's unsaved editor contents were not changed. No Hosting, rules, other
Functions, application records, payments or emails changed. Production untouched.
Existing Node 20 and SDK-version warnings remain.
