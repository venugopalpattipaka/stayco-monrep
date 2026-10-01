# Multi-unit booking: architecture audit and implementation plan

Date: 2026-09-16. Status: Phase 1 complete; proposed implementation not yet applied.

## 1. Scope and evidence

Repository-wide file inventory and cross-reference inspection covered the first-party frontend, services, types, backend, routing, authorization, rules, indexes, seed script, test configuration, tests and operational documentation. Detailed review concentrated on the reservation, ownership, inventory, payment and notification execution paths. Dependencies, generated bundles, caches, binary assets and private environment values were not audited as application source.

This is a source audit, not a production Firestore export or a verification of deployed rules, external provider configuration, live document counts or all historical document shapes. No production reads/writes, migration, deployment, payment or email was performed for this analysis. Existing documentation includes outdated descriptions; executable code takes precedence. Existing test reports are historical evidence, not new concurrency or payment-test results.

## 2. Architecture summary

| Area          | Existing implementation                                                                                                                                          |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website       | React 19, TypeScript, Vite 8, Tailwind CSS v4; no Next.js or separate web API server                                                                             |
| Routing       | React Router 7 `createBrowserRouter` in `src/router.tsx`; `App.tsx` composes error boundary, AuthProvider and RouterProvider                                     |
| Layout        | `AppLayout`, `AdminLayout`, `OwnerShell`; public, account, owner and staff routes share the application                                                          |
| Firebase      | Web SDK in `src/lib/firebase.ts`; Auth, Firestore, Storage and callable Functions; region `asia-south1`                                                          |
| Deployment    | Firebase Hosting serves `dist` with SPA rewrites; `.firebaserc` maps alias `staging` to `stayoweb` (not evidence of a separate staging project)                  |
| Backend       | Firebase Functions v2, TypeScript compiled into `functions/lib`; configured Node 20; most booking operations are in `functions/src/index.ts`                     |
| Auth          | Email/password, Google feature flag, reserved phone OTP capability; browser-local persistence; custom claims determine privileges                                |
| Payments      | Razorpay order creation, signature verification, captured-payment fetch and HTTP webhook in backend; browser checkout adapter in `bookingService.ts`             |
| Notifications | Firestore notifications plus Brevo transactional outbox, editable templates, scheduled reminders and delivery worker                                             |
| Admin         | `adminOperation`, `adminWorkspace`, property review/edit, directories/roles, booking read/notes, support, reports, audit, email templates, health                |
| Mobile        | Responsive web tests exist. No native mobile project, shared SDK package, versioned mobile API contract, native Razorpay adapter or app-link configuration found |
| Testing       | Vitest, Node backend tests, four conditional Firestore rules tests, desktop/mobile Chromium public-flow/Axe tests; no multi-unit or booking concurrency suite    |

Configuration correction required before integration tests: web SDK connects Firestore emulator at 8080, while `firebase.json` configures 8088. README also documents older emulator ports. Test processes must explicitly use an isolated project and consistent emulator endpoints, never the `stayoweb` alias by accident.

### Design system to preserve

`src/index.css` defines Fraunces headings, Outfit body text, navy `#1b2e4b`, cream surfaces, amber accents, rounded cards, subtle borders, focus rings and reduced-motion handling. Reuse `FormField`, `Modal`, `LoadingSkeleton`, `ErrorState`, `EmptyState`, `PropertyCard`, `SearchBar`, icons and the existing layouts. New unit selectors should be responsive cards/rows within this system, not a replacement visual framework. Existing Modal supports Escape/outside close but needs focus containment/restore and viewport scrolling before use for large unit editors. Guest stepper logic currently lives separately in SearchBar and PropertyPage; consolidate without losing outside-click or URL-retention behavior.

## 3. Firestore inventory observed in source

Document IDs are usually mapped into client `id` fields; they are not consistently stored inside documents. Do not add redundant ID fields indiscriminately.

| Collection/path                        | Observed purpose and fields                                                                                                                                    | Access / writer                                                      |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `users/{uid}`                          | profile, email, displayName, role mirror, accountCategory, status, profileComplete, timestamps                                                                 | self-profile fields; server role/directory actions; Super Admin read |
| `roleDefinitions/{role}`               | configured permissions, name/status metadata                                                                                                                   | staff reads; server writes                                           |
| `ownerApplications/{id}`               | userId, pending/approved/rejected, message, propertyProfile, linkedPropertyId, review attribution                                                              | applicant pending edits; Admin approval                              |
| `properties/{id}`                      | ownerId, name/title/slug, flat location/address fields, category, images, property-wide capacity/rates, status + approvalStatus + publishedAt                  | public approved/published read; owner drafts; Admin review/publish   |
| `propertyUnits/{id}`                   | scaffold type: propertyId, ownerId, name, maxGuests, status                                                                                                    | rules exist; no active unit reservation/management integration found |
| `availabilityDays/{propertyId}_{date}` | propertyId, date string, unitId, available/held/booked, bookingId, price, minimumStay, optional blockReason                                                    | server reservation paths AND owner calendar AND Admin block action   |
| `bookingRequests/{id}`                 | declared legacy/scaffold guest/property/unit/date/status type                                                                                                  | read rules/index; active createBooking instead writes `bookings`     |
| `bookings/{id}`                        | guestId, ownerId, propertyId, status, date strings, numeric guestCount, guestDetails, quote, totalAmount, currency, paymentStatus, holdExpiresAt, Razorpay IDs | callable/backend writes; guest/owner/authorized staff read           |
| `bookingHolds/{bookingId}`             | propertyId, guestId, unitId default, bookingId/bookingRequestId, checkIn/checkOut strings, held/confirmed/expired, expiresAt                                   | backend writes; guest/operations read                                |
| `bookingEvents/{id}`                   | bookingId, propertyId, guestId, actorId, eventType, fromStatus, toStatus, metadata, timestamps                                                                 | backend writes; scoped reads                                         |
| `payments/{bookingId}`                 | guestId, bookingId, amount in paise, amountRupees, currency, status, Razorpay order/payment IDs                                                                | backend writes; guest/finance read                                   |
| `paymentWebhooks/{event}_{paymentId}`  | provider event receipt, paymentId, orderId, createdAt                                                                                                          | backend only                                                         |
| `adminBookingNotes/{id}`               | bookingId, note, actor attribution and createdAt                                                                                                               | Admin callable only; implicit client denial                          |
| `wishlists/{id}`                       | userId, propertyId, propertySlug, timestamps                                                                                                                   | self create/read/delete                                              |
| `reviews/{id}`                         | authorId, propertyId, bookingId, status, body                                                                                                                  | public read; authenticated self-authored create                      |
| `notifications/{id}`                   | userId, title/body, read/unread, timestamps                                                                                                                    | server create; recipient read/mark read                              |
| `supportCases/{id}`                    | requester/name/email, subject/message/category, status, priority, assigneeId, version, publicReply, resolution                                                 | contact/Admin callables; support reads                               |
| `supportCases/{id}/history/{event}`    | staff attribution, before/after status, internal note, public reply                                                                                            | Admin callable only                                                  |
| `settings/commission`                  | commissionPercent and audit metadata                                                                                                                           | server writes; authorized staff reads                                |
| `auditLogs/{id}`                       | action, actor, target, summary/reason, timestamps                                                                                                              | server writes; audit staff read                                      |
| `emailTemplates/{templateId}`          | editable template and update attribution                                                                                                                       | Admin callable only                                                  |
| `emailConfiguration/workflows`         | enabled, enabledSinceMs, update attribution                                                                                                                    | Super Admin callable writes                                          |
| `emailOutbox/{hash}`                   | type, uid, bookingId/data, status, attempts, retry time, provider message ID                                                                                   | server queue and dispatcher only                                     |
| `emailTestState/brevo`                 | protected test throttle state                                                                                                                                  | server only                                                          |
| `emailTestAttempts/{id}`               | test attempt and provider acceptance diagnostics                                                                                                               | server only                                                          |
| `systemJobHealth/{job}`                | email scheduler start/completion timestamps and status                                                                                                         | server only; health callable reads                                   |

`StaffProfileDocument` is a declared type, not evidence of an active staffProfiles collection. No unitTypes, quantity inventory, cancellation-policy registry, refund ledger or inventory migration ledger exists in the inspected implementation.

Storage: property image objects use `property-images/{ownerId}/{propertyId}/{fileName}`, with public reads and owner/reviewer writes. User uploads use a user-scoped prefix. Extend existing image services rather than discard upload paths or media metadata.

## 4. Current capability assessment

| Capability                             | Actual support                                                                                                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Single-unit / entire-property bookings | Implemented: one reservation slot per property-night                                                                                                              |
| Several rooms as descriptive fields    | Bedrooms/beds/bathrooms counts only; these are not bookable inventory                                                                                             |
| Named units                            | Scaffold type/rules only; unitId is not accepted by the active booking API                                                                                        |
| Room type with quantity                | Not implemented                                                                                                                                                   |
| Date-range availability                | Date-only, check-out-exclusive; property-wide held/booked checks                                                                                                  |
| Booking holds                          | 15-minute holds, transactionally created, scheduled expiry every five minutes; correctness gaps below                                                             |
| Owner approval                         | Request flow implemented; acceptance acquires property inventory and creates a payment order                                                                      |
| Online payment                         | Razorpay create/capture verification/webhook implemented; needs race/retry hardening and isolated end-to-end tests                                                |
| Guest payment after host acceptance    | Server creates an order, but guest booking detail has no resume-payment action; Host UI ignores returned order data                                               |
| Cancellation / refunds                 | Status names, policy copy, templates and Admin display exist; no complete cancellation command, refund execution/reconciliation or policy snapshot workflow found |
| Completed / no-show                    | Not a complete lifecycle; email code references completed, but central BookingStatus lacks it and no completion transition job exists                             |

## 5. Conflicting logic and production blockers

These findings are from code inspection; exploit/concurrency tests are required before claiming runtime verification.

1. **Property-wide inventory cannot support units.** `inventoryReference` in `functions/src/index.ts` uses only propertyId + date. Creation, owner acceptance, payment confirmation and expiry all use it. Changing only createBooking would leave payment and expiry mutating the wrong inventory. `unitId` is default in backend but propertyId in `calendarService.ts`.
2. **Three pricing implementations drift.** `quoteStay`, `calculateBookingQuote` and `src/services/pricing.ts` overlap. Client taxes apply before discount; backend taxes apply after discount. Client caps discounts; backend does not. Advance-window validation is present in quoteStay but missing from creation's helper. PropertyPage calls the client estimator, not quoteStay. Owner calendar price/minimumStay values are not used by these quote calculations. `weekendPremium` and flat serviceFee in owner forms do not directly match backend rate/percentage fields.
3. **Owner calendar can release a payment hold.** It directly writes held/available and clears bookingId. Rules lock only an already-booked day, not a payment-held day. Owner blocks and payment holds share the same status with different meanings.
4. **Admin block can overwrite a confirmed reservation.** `adminOperation` block_inventory performs a merge write without a transaction or an existing booked/held check.
5. **Owner decision is not fully atomic.** Booking requested status is read outside the acceptance transaction; rejection is a standalone update. Acceptance and rejection can race. Property publication/rates/expiry also need revalidation at decision time.
6. **Expiry does not verify allocation ownership.** It uses an earlier hold snapshot and clears each date without reading its current bookingId. Expiry must only release allocations still owned by that exact hold/booking.
7. **Creation/payment retry gaps.** createBooking generates a new ID per call; no caller idempotency key. startPayment makes an external order before safely claiming the transition and can create competing orders. Errors can leave a held booking with no resumable UI.
8. **Webhook processing receipt is premature.** Receipt is written before booking lookup/confirmation succeeds. An unknown order or processing failure can then be considered duplicate on retry. Payment.failed can overwrite a later confirmed booking. confirmPayment avoids a second state update but still emits events/notifications outside the transaction on duplicate callbacks.
9. **Late captures need financial reconciliation.** A captured payment after hold expiry is rejected; there is no complete refund/reconciliation workflow. Do not silently reacquire sold inventory or ignore collected money.
10. **Response/type drift.** verifyBookingPayment returns payment_processing after confirmPayment persisted confirmed. Numeric guestCount and contact guestDetails omit the adults/children/infants selected in checkout. Booking reference is variously full ID or a shortened display prefix, not a consistent durable bookingReference.
11. **Date validation and query scale.** Regex-only dates can normalize invalid calendar dates. No bounded stay length protects transaction size/abuse. Search fetches 24 properties then filters client-side and performs per-property availability reads; the hook does not consume subsequent cursors. A property must remain discoverable when any eligible unit inventory remains available.
12. **Fixtures/docs drift.** Seed script writes the public Property shape rather than the owner/backend storage shape. README mentions refund handling not found in the webhook code. Prior test/known-issues documents do not establish present production readiness.

## 6. Rules and authorization findings

| Area                        | Gap and required direction                                                                                                                                                                                                                                                                                                             |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| propertyUnits               | Any signed-in account can read every unit, including unpublished-property data. Update checks ownership of the proposed propertyId, not immutable existing parentage: changing another unit's propertyId to one's own is not sufficiently prevented. Enforce immutable parent and scoped access, preferably server-mediated mutations. |
| availabilityDays            | All signed-in users may read all days. Owner update/delete protection only tests old status != booked; it allows payment-hold changes and does not restrict new fields/status/parentage. Separate public availability projection from private allocations; server-only reservation counters.                                           |
| properties                  | Draft/submitted updates lack a field allowlist and immutable ownerId checks. Protect ownerId, approval attribution, approvalStatus, publication fields, schema/migration markers and future unit-inventory configuration. Keep ordinary host draft editing working.                                                                    |
| ownerApplications           | Create checks owner and pending status but does not prohibit server-only fields such as linkedPropertyId/review attribution. Restrict create/update shapes; validate propertyProfile server-side before producing a bookable property.                                                                                                 |
| users                       | Create permits arbitrary extra fields provided role is guest; enforce valid profile shape and server-only directory/verification metadata. Existing Google profile merge can conflict with update rules when emailVerified/status changes.                                                                                             |
| custom staff                | Frontend and Admin callables use roleDefinitions, while most Firestore/Storage permissions use fixed role lists. Unify effective permission behavior without making client-written profile roles authoritative.                                                                                                                        |
| auth freshness              | New Admin callables check live account state, but setUserRole and owner decision use token claims differently. Normalize live role/disabled/revocation checks for privileged booking mutations.                                                                                                                                        |
| reviews                     | Self authorId is insufficient proof of a completed stay. Require eligible booking ownership and uniqueness before creating a review.                                                                                                                                                                                                   |
| new operational collections | Explicitly deny direct writes to inventory allocations/counters, idempotency records, immutable policy/pricing snapshots and refund ledger. Add scoped reads or public projections intentionally. Existing server-only email collections are implicitly denied, not accidentally public.                                               |
| Storage                     | Ownership is based on path ownerId, not verified property ownership/publication. Draft property images are publicly readable. New unit image paths require parent verification, validation and an explicit publication/privacy policy.                                                                                                 |
| API abuse                   | Booking/quote/contact callables do not show App Check enforcement or general abuse controls. Add compatible web/mobile attestation, bounded inputs and rate limits with a staged rollout. App Check does not replace authorization.                                                                                                    |

Indexes declared in source do not include the exact ownerId + createdAt booking-list index or the status + expiresAt hold-expiry index. Deployed indexes may differ; verify rather than assume they exist. Add all new inventory, unit-type and owner queries with their rules/query tests.

## 7. Compatible interpretation of the requested model

Keep Firebase as source of truth. The requested model is the target domain/API shape, not a safe instruction to replace existing same-named fields immediately.

| Requested field                    | Existing reality                                                                                          | Proposed compatibility strategy                                                                                                                                                                               |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Property propertyType              | category strings and a narrower public type enum                                                          | Add canonical propertyType; explicit mapping registry and retain original category. Ambiguous categories require review.                                                                                      |
| Property address object            | address string plus city/state/postcode/coordinates                                                       | Add structured addressDetails initially; expose as address in v2 DTO. Preserve legacy address string until all readers migrate. Do not invent country/postcode.                                               |
| coverImageUrl/gallery              | images objects in owner data; strings in seed/public models                                               | Preserve source images/path metadata; derive gallery/cover through adapters, honoring isCover. Flag unsupported records.                                                                                      |
| sharedAmenities                    | amenities currently property-wide                                                                         | Reuse existing amenities in legacy adapters; introduce unit-specific amenities separately.                                                                                                                    |
| checkInTime/checkOutTime           | Property checkIn/checkOut contain time strings                                                            | Map without confusing these with booking date fields.                                                                                                                                                         |
| Property status                    | draft/submitted/under_review/changes_requested/approved/published/suspended/rejected, plus approvalStatus | Preserve publication workflow. Add normalized reviewStatus/publication representation rather than treating approved as publicly bookable. pending_review maps from active review stages; keep original stage. |
| unitTypes                          | none                                                                                                      | Add `unitTypes`; validated parent ownership, inventoryMode, quantities, capacity, rates, media and lifecycle.                                                                                                 |
| individual unit                    | propertyUnits scaffold                                                                                    | Extend/reuse `propertyUnits`; link unitTypeId, keep immutable property/owner linkage and introduce normalized operational status without changing legacy records blindly.                                     |
| booking unitTypeId/unitId/quantity | missing in bookings; default unit in holds                                                                | Add versioned selection and immutable display/pricing/policy snapshots. Default existing whole-property inventory to one legacy unit only after audit.                                                        |
| booking Timestamp dates            | YYYY-MM-DD used by queries, emails and pages                                                              | Retain date-only booking keys; add checkInAt/checkOutAt and property timezone snapshots. v2 DTO exposes instants explicitly. Never calculate nights by subtracting check-in/check-out clock times.            |
| guestCount object                  | numeric guestCount; guestDetails means contact                                                            | Add guestCounts breakdown, retain numeric total for legacy readers. Historical breakdown stays unknown if absent; do not fabricate adults/children.                                                           |
| rate/breakdown fields              | totalAmount plus quote map; INR rupees and payment paise                                                  | Canonical integer minor-unit calculations with explicit adapters; retain old immutable totals. Store per-night prices because a single nightlyRate is insufficient for date overrides.                        |
| bookingStatus                      | status mixes booking/payment/refund states                                                                | Add normalized bookingStatus and centralized legacy status projection; keep consumers consistent until migrated. Cancellation actor and lifecycle fields must be real transitions, not renamed strings.       |
| payment authorized                 | existing enum spells authorised; processing used                                                          | Normalize in a versioned adapter; introduce partial-refund ledger/state rather than rewriting historical status labels.                                                                                       |
| policy/version                     | property free-text; accepted flags not snapshotted                                                        | Introduce versioned cancellationPolicies and snapshot terms at booking acceptance. Mark historical snapshot unavailable rather than attaching today's terms retrospectively.                                  |
| bookingReference                   | document ID / shortened display only                                                                      | Allocate collision-safe server reference; preserve provider receipt IDs and existing booking document IDs.                                                                                                    |

Every v2 booking includes schemaVersion and inventoryVersion. Existing HTTP/callable names remain supported through adapters. For an explicitly multi-unit property, an old request lacking unit selection must fail clearly, not reserve the whole property accidentally. For a migrated legacy single-unit property, it maps to its designated default unit.

## 8. Proposed inventory design and invariants

Use one server booking domain service for website and future mobile, not separate implementations.

- `unitTypes/{id}`: propertyId, ownerId (server-managed), requested type fields, schemaVersion and update version. quantity mode quantity is sellable stock; individual mode stock derives from eligible child units, not an unrelated editable total.
- `propertyUnits/{id}`: requested individual-unit fields, parent IDs, ownership and version. Global available means eligible for sale, not unbooked on every date. Maintenance/blocked status and dated blocks must not silently displace existing reservations.
- `unitInventoryDays/{key}`: deterministic property/type/unit/date keys, capacity, heldQuantity, bookedQuantity and blockedQuantity. Individual units have capacity one. Public responses expose availability, not guest/booking identifiers.
- `inventoryAllocations/{key}`: booking/hold-linked nightly allocation and state; release/confirm only the allocation belonging to that reservation. Required for idempotent expiry, cancellation and reconciliation.
- `bookingCommands/{key}`: caller-scoped idempotency key, request hash and result; different payload reuse fails. Payment attempts and processed provider events get separate durable state.
- `cancellationPolicies`, `refunds`, migration ledgers and optional safe public availability projections are additions, not replacements for existing bookings/payments/events.

Invariants: held + booked + blocked <= capacity for every night; counters never negative; all requested nights reserve atomically or none do. Require property/unitType/unit relationships and eligibility inside the transaction. A specific individual unit requires quantity=1 with the current single-unitId request model. Quantity-mode bookings reserve quantity across every night. Selection of multiple distinct individual units or a multi-type basket is a later request shape, not silently represented by one unitId.

Availability is advisory until reservation commit. Every reservation mutation, owner acceptance, expiry, manual block and confirmed cancellation goes through the same allocation service. Property-level closures apply across all types. Inventory decreases/mode changes fail when they conflict with existing future allocations. Physical continuity matters if named units are ever assigned to pooled bookings; do not claim that per-night free counts alone guarantee the same physical room across an entire stay.

Guest limits require integer nonnegative counts, valid adult policy, max/base/extra-capacity relationships and per-room allocation for quantity bookings with extra guests. Preserve the current infant-not-in-occupancy convention only as an explicit policy. Tax, cleaning-fee frequency, extra-guest allocation and deposit charging semantics must be versioned and visible before acceptance; do not infer a refundable deposit is platform revenue.

## 9. API and mobile compatibility

Preserve Auth + callable Functions as the trusted boundary; Razorpay webhook remains HTTP. No Express replacement is needed. Extract SDK-independent domain schemas/DTOs and pure pricing/date logic into a shared package included by both frontend and Functions builds. Mobile clients can implement the same documented JSON contract using their Firebase SDK; they do not need React or browser modules.

Proposed versioned operations: list bookable units/types, date-range availability, quote selection, create reservation, resume payment, owner decision, cancellation quote/confirm, and authorized unit/type/calendar management. Exact endpoint names belong in the implementation contract and are not deployed yet.

Requests carry apiVersion, propertyId, unitTypeId, optional unitId, quantity, date-only dates, guest breakdown, contact details and idempotency key. Responses include stable reference, canonical state, explicit price currency/units, per-night breakdown, hold deadline, inventory version and safe display snapshots. Return structured error codes for sold-out, price-changed, stale version, hold-expired and permission-denied.

Use date-only keys for reservation nights and timezone-aware instants for check-in/out events. Transport timestamps as explicitly specified ISO UTC strings or supported SDK timestamps, never undocumented Firestore object serialization. Mobile has its own Razorpay checkout adapter; browser window/document code stays in the web adapter. Booking state must be recovered from the server after redirects, restarts or lost network responses. Add app/universal links later while preserving current web login redirect URLs. Mutations must not rely on offline Firestore client writes or localStorage as truth.

## 10. Pages/modules to extend

| Existing surface                                                                      | Required change                                                                                                                                       |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| SearchPage, usePropertySearch, propertyService, SearchBar, searchParams, PropertyCard | unit availability/quantity-aware results and minimum eligible price; preserve dates/counts/type/selection in URLs; real pagination                    |
| PropertyPage                                                                          | unit-type cards, named-unit choices, quantity/capacity details, authoritative quote and available inventory                                           |
| CheckoutPage, bookingService                                                          | immutable selection summary, validated guest distribution, server quote acceptance, idempotency and resumable native/web payment boundary             |
| BookingDetailsPage, BookingResultPage, AccountBookingsPage                            | unit/type/quantity/reference snapshots, payment resume, lifecycle, cancellation preview/confirmation, policy snapshot                                 |
| OwnerOnboardingPage, OwnerPropertyForm, OwnerPropertiesPage, AccountPropertiesPage    | one shared unit/type editor accessible from existing property workflows; retain draft/resume/submit behavior                                          |
| OwnerCalendarPage, calendarService                                                    | type/unit/date controls, inventory quantities, separate blocks/maintenance/holds/bookings, server-only commands                                       |
| OwnerBookingsPage, OwnerDashboardPage                                                 | selection-aware requests and atomic decisions; inventory-aware totals and useful detail links                                                         |
| AdminPropertyDetailPage, AdminPage, Admin property editor                             | review unit catalog, media, stock/rates, parent relationship and approval changes                                                                     |
| AdminOperationsPages                                                                  | unit-aware booking/report/support detail; safe reconciliation/refund actions with existing permission model                                           |
| workflowEmails, mailTemplates, NotificationCenter                                     | selection snapshots, quantity and correct state references; deduplicated domain events; preserve template customizations and global delivery controls |
| rules, indexes, Storage, seed/tests/types/docs                                        | explicit versioned model, ownership tests, migration fixtures and API documentation                                                                   |

Keep unrelated marketing, legal, account and wishlist features. Update policy/help claims only to accurately reflect completed functionality; no unrelated redesign.

## 11. Ordered implementation plan

1. **Safety baseline and contracts.** Establish isolated emulator/test project, align ports, snapshot existing API shapes and single-property fixtures. Write regression tests reproducing hold/block, acceptance/rejection, duplicate webhook and pricing drift findings. Extract shared validation/pricing/date and transition contracts without changing public API behavior.
2. **Additive schema and dry-run migration tool.** Introduce unitTypes, extended propertyUnits, inventory/command records, versioned adapters and DTOs. Implement validate-only/dry-run/explicit-apply modes, deterministic IDs, per-property checkpoints, before-images and conflict reports. No implicit migrations on page load or deployment.
3. **Transactional inventory engine.** Implement bounded all-night allocation, pooled and individual inventory, safe block/decrease, idempotent hold/confirm/release, version checks and ownership validation. Route every legacy and new inventory writer through it before enabling any property.
4. **Reservation/payment lifecycle.** Extend existing callable wrappers; add idempotent create/resume, atomic owner decisions, verified payment progression, retryable webhook processing, late-capture reconciliation, cancellation/policy snapshots and audited refund ledger. Provider calls stay outside retrying Firestore transactions and use durable command/attempt state.
5. **Host and Admin management.** Add shared unit-type/unit editor, quantities, media, calendar and review within existing property workflows. Inventory identity/mode/capacity changes are constrained by future commitments. Preserve staff/host isolation.
6. **Guest journey and notifications.** Add selection to search/property/checkout and booking views; preserve URLs/login redirects; use server quote and record snapshots. Extend existing editable templates and events without changing delivery enablement or overwriting saved template copy.
7. **Migration rehearsal and controlled release.** Reconcile legacy active bookings/holds/blocks into a default whole-property unit. Compare nightly inventory and monetary totals, test concurrent traffic, then enable per property under a feature flag. Roll out a controlled property first; do not deploy incomplete financial workflows as production-ready.

### Migration and rollback rules

- Export/back up before production mutation; dry run reports observed field types, published status, active allocations, payment links, duplicates and missing data. Production data access requires a separately authorized run.
- Never infer room stock from bedroom count. Existing bookings sold the whole property. Create one default entire-property unit for compatible legacy listings, not one unit per bedroom.
- Existing active whole-property bookings must block every new unit for those nights if the property later converts to multi-unit operation, or conversion must wait until those commitments end. Do not multiply existing paid reservations into new bookings.
- Preserve booking IDs, provider IDs, agreed amounts, date-only values and historical contact records. Add only verifiable guest/policy/timezone fields; missing facts stay marked unavailable.
- Backfill is checkpointed and idempotent; unknown unit relationships, orphan payments/holds, conflicting days or malformed prices go to an exception report, not auto-repair guesses.
- Prevent legacy/new independent writers during cutover using inventoryVersion/migration lock checks in every backend entrypoint. Direct calendar writes must be removed before enabling v2. Pause admission for that property briefly or use a verified single-writer transition; do not dual-write unrelated counters.
- Rollback stops new v2 bookings and keeps existing v2 allocations honored. Once v2 bookings exist, simply routing back to the property-only engine is unsafe. Rollback never erases payments or confirmed allocations.

## 12. Release acceptance tests

- Single-unit legacy property behavior and IDs remain compatible before/after migration; unknown legacy fields preserved.
- Cottage 1 and Cottage 2 can book the same dates; Cottage 1 cannot be double-booked.
- Quantity 10 accepts aggregate quantity 10 and rejects 11, including simultaneous web/mobile requests and overlapping partial date ranges.
- No partial reservation when any night is unavailable. Checkout date is exclusive; leap days/month/year boundaries and invalid dates are covered.
- Repeated idempotency key returns the same reservation/order; same key with changed payload is rejected.
- Owner accept/reject race, payment/expiry race, block/booking race and capacity-decrease race preserve invariants.
- Duplicate, delayed, reordered and failed/captured webhooks do not regress confirmed payments, double-release inventory or duplicate refunds/notifications.
- Late captured money is reconciled without overselling; cancellation uses snapshotted policy and correct cancellation actor; partial/full refund state reflects verified provider outcomes.
- Cross-owner reparent/write attacks, guest inventory writes, inactive/unpublished reads, forged role/profile metadata and stale privileged sessions are denied in emulator tests.
- Mobile-compatible request/response fixtures match the web contract; restart/payment-resume uses server state, not a success URL.
- Unit editing, selection, guest allocation and checkout work on desktop/mobile and by keyboard; dialogs remain scrollable with usable focus handling.
- Migration dry run is non-mutating; repeated apply is idempotent; interruption/resume and rollback with active bookings retain all commitments.

## 13. Phase gate

This document supplies the requested architecture summary, collections inventory, conflict/security audit, page impact map, capability assessment and implementation plan before application changes. No Phase 2 code or live-data migration has been applied. Production readiness remains gated on the tests above and verified isolated payment integration, not merely a successful TypeScript build.
