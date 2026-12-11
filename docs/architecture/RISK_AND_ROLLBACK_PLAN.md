# Risk and Rollback Plan

---

## 1. Critical Architectural & Operational Risks

| ID | Risk | Severity | Impact | Mitigation |
|---|---|---|---|---|
| **R1** | **Cross-domain auth breaks existing `stayco.app` or Capacitor login** | High | Users locked out or stuck in redirect loops | Keep `stayco.app` as primary login origin; `createAuthHandoff` is additive; feature-flag cross-domain redirects (`VITE_ENABLE_MULTI_DOMAIN_ROUTING`) so Phase 1 can be tested in staging while single-domain fallback remains intact. |
| **R2** | **Custom claims overwrite wipes multi-role access** | High | Owner who is also a Supervisor (or Guest) loses access when `setCustomUserClaims` overwrites `roles` | Centralize all claim writes in one `syncUserClaims` helper; backfill existing users via an idempotent admin migration script before enforcing strict `roles` checks. |
| **R3** | **Booking / Payment regression during backend refactor** | Critical | Double bookings, missed Razorpay confirmations, or broken refunds | **Zero edits** to `IndividualBookingService`, `InventoryService`, `confirmPayment`, or `razorpayWebhook` state machines in Phases 1–3; run `bookingRegression.test.ts`, `individualBooking.test.ts`, and `booking.compatibility.test.ts` on every PR. |
| **R4** | **Hardcoded `stayo-staging` locks block Production V2 unit bookings** | High | `unitBookingControl.ts` and `unitInventorySetup.ts` reject `stayco-37344` | Replace project-ID hardcodes with configurable Firestore/env flag (`ENABLE_INDIVIDUAL_UNIT_BOOKING`) gated by staging verification sign-off. |
| **R5** | **Firebase Auth Authorized Domains & OAuth Redirect URIs missing for subdomains** | Medium | Google Sign-In or Phone reCAPTCHA fails on `host.stayco.app` / `admin.stayco.app` / `support.stayco.app` | Keep interactive login centralized on `stayco.app` AND register all 4 subdomains in Firebase Auth Authorized Domains + Google Cloud OAuth authorized origins before staging/prod cutover. |
| **R6** | **Email / Invitation links point to wrong domain or fail `renderTemplate` origin check** | Medium | `mailTemplates.ts` throws `"Invalid email destination"` when URL origin !== `emailSite()` | Update `environmentSafety.ts` and `mailTemplates.ts` to validate against the full allowlist (`GUEST_APP_URL`, `HOST_APP_URL`, `ADMIN_APP_URL`, `SUPPORT_APP_URL`). |
| **R7** | **Admin/Directory `listUsers` & full collection scans hit scale limits** | Medium | Slow Admin dashboard or Cloud Function timeouts under growth | Paginate `directory_list`, `payouts`, and `payments` in Phase 4 without changing API contracts prematurely. |
| **R8** | **Mobile App Store rejection / broken existing Guest installs** | Medium | Breaking `app.stayco.mobile` breaks existing Guest users | Preserve `app.stayco.mobile` for Guest Mobile; launch Host Mobile under a new ID (`app.stayco.host`). |

---

## 2. Rollback Strategy per Phase

### Phase 1 Rollback (Auth & Role Routing)
- **Feature Toggle Rollback:** Set `VITE_ENABLE_MULTI_DOMAIN_ROUTING=false` in frontend env and redeploy Hosting—immediately reverts `loginDestination` to same-origin routing on `stayco.app` without touching backend auth or Firestore data.
- **Claims Compatibility:** `firestore.rules` and `storage.rules` continue reading `request.auth.token.role` as fallback alongside `request.auth.token.roles`, so older tokens remain valid during rollback.
- **New Collections:** `authHandoffs` is ephemeral (60s TTL); disabling it leaves zero orphaned state in core collections.

### Phase 2 Rollback (Independent Web Apps)
- **Hosting Rollback:** Because the original monolithic SPA (`dist/`) remains deployable to the main `stayco.app` Hosting target until Phase 2 staging & production cutover is verified, rolling back requires only `firebase hosting:clone` (instant Firebase Hosting release rollback) on `stayco.app` and pointing DNS/redirects back to `stayco.app/host/*`, `stayco.app/admin/*`.
- **Zero Database Schema Changes:** Phase 2 requires no Firestore collection renames or migrations.

### Phase 3 Rollback (Mobile Apps)
- **Store Track Safety:** Use Google Play Internal/Closed Testing and Apple TestFlight before production track rollout. Keep `app.stayco.mobile` v1.x available if a staged rollout encounters device issues.

### Phase 4 Rollback (Cloud Tasks & Backend Optimizations)
- **Notification Outbox Safety:** Keep the `deliverNotificationOutboxJob` (`onSchedule` every 5m) active as a fallback alongside Cloud Tasks; if a Cloud Task queue fails, items remain `PENDING` in `notificationOutbox` and are automatically picked up by the scheduler.
- **Cloud Functions Rollback:** Deploy previous tagged commit from Git (`git checkout <tag>` + `firebase deploy --only functions`).
