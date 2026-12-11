# StayCo — Production Readiness Report

> **Production Readiness Verdict: NOT READY FOR PRODUCTION CUTOVER (External & Runtime Verification Blockers Remain)**
>
> All code-level architecture separation, cross-domain session handoff, role authorization, dual Capacitor configs, Cloud Tasks notification dispatch, and unit/local QA checks pass cleanly in this workspace. However, per strict engineering sign-off rules, **production deployment must wait until every external configuration, native binary build, and live staging verification blocker listed below is completed and signed off.**

---

## 1. Critical Blockers Before Production Deployment

1. **External Domain, Firebase Hosting Sites, DNS & SSL Setup (`host.stayco.app`, `admin.stayco.app`, `support.stayco.app`)**
   - Additional Firebase Hosting sites (`stayco-host`, `stayco-admin`, `stayco-support` and staging equivalents) have not been provisioned or linked in DNS yet.
   - Managed SSL certificates, Firebase Auth Authorized Domains, and Google OAuth 2.0 JavaScript origins must be added for each subdomain before multi-domain login/handoff runs in live environments.
   - See [HOSTING_AND_DNS_DEPLOYMENT.md](file:///c:/Users/lgane/stayco-monrep/docs/architecture/HOSTING_AND_DNS_DEPLOYMENT.md).

2. **Environment Variables, Secrets & GCP IAM Permissions**
   - No `.env.staging` / `.env.production` or `functions/.env.*` files are present in this repository checkout.
   - Production requires:
     - Frontend: `VITE_FIREBASE_*`, `VITE_GUEST_APP_URL`, `VITE_HOST_APP_URL`, `VITE_ADMIN_APP_URL`, `VITE_SUPPORT_APP_URL`, `VITE_ENABLE_MULTI_DOMAIN_ROUTING=true`, and live `VITE_RAZORPAY_KEY_ID`.
     - Cloud Functions: `GUEST_APP_URL`, `HOST_APP_URL`, `ADMIN_APP_URL`, `SUPPORT_APP_URL`, `SUPER_ADMIN_EMAIL` (if bootstrapping), `ENABLE_UNIT_INVENTORY=true` (after staging sign-off), Razorpay & notification secrets, and IAM `roles/cloudtasks.enqueuer` on the runtime service account.
   - New composite indexes in [firestore.indexes.json](file:///c:/Users/lgane/stayco-monrep/firestore.indexes.json) have not yet been deployed to staging/production (`firebase deploy --only firestore:indexes`).

3. **Authenticated Playwright E2E Flows & Storage Emulator Rules**
   - Unauthenticated dev-server runs of `e2e/auth-flows.spec.ts` (`6` passed / `8` failed) and `e2e/public-flow.spec.ts` (`2` passed / `3` failed on checkout & desktop Axe context reset) failed because `ProtectedRoute` intentionally fails closed with `"Accounts are not configured"` when `VITE_FIREBASE_*` env vars are absent.
   - Authenticated end-to-end flows (`auth-flows`, `host-flows`, `admin-flows`, `supervisor-flows`, `guest-flows`, `calendar-bookings-flows`, `communication-flows`, `subscriptions`) have **not** been executed against a configured staging environment with live test users.
   - `functions/tests/storageRules.test.ts` (`10` tests) and emulator-mode `functions/tests/individualBooking.test.ts` (`27` tests) require running loopback Storage (`127.0.0.1:19199`) and Firestore (`127.0.0.1:18088`) emulators and were skipped during standard unit runs.

4. **Staging Load & Concurrency Testing Under Live Firebase Infrastructure**
   - Local in-memory transactional concurrency (`10` simultaneous hold requests on the same unit -> `1` hold / `9` clean rejections, `8` concurrent payment confirmations -> idempotent) passed in `functions/tests/phase5QaAndLoad.test.ts`.
   - Live staging load tests (100–200 properties, real Firestore contention, Cloud Functions cold starts, and Razorpay test webhook bursts) have **not** been executed yet against deployed `stayo-staging`.

5. **Native Mobile Binaries & Physical Device Validation**
   - **Android:** Local environment check confirms Java 21 and Android SDK API 36, but `android/gradle/wrapper/gradle-wrapper.jar` is missing from this checkout (and global `gradle` is not on PATH), so debug/release APKs (`assembleGuestStagingDebug`, `assembleHostStagingDebug`, `assembleGuestProductionRelease`, `assembleHostProductionRelease`) were **not compiled**. Native Android Firebase configs (`google-services.json` per flavor) and Play App Signing SHA-256 fingerprints (`assetlinks.json`) are also not present in this checkout.
   - **iOS:** Cannot be built or tested on Windows (requires macOS, Xcode 15/16+, CocoaPods, two Xcode targets/Associated Domains entitlements for `app.stayco.mobile` and `app.stayco.host`, APNs keys, and physical iPhone testing).

---

## 2. Recommended Cutover Checklist (In Exact Order)

1. Provision staging Hosting sites (`stayo-staging-host`, `stayo-staging-admin`, `stayo-staging-support`), deploy `firestore:indexes`, `firestore:rules`, `storage`, `functions`, and all 4 `dist/*-web` staging Hosting targets (`hosting:guest-staging`, `host-staging`, `admin-staging`, `support-staging`).
2. Configure `.env.staging` + Cloud Functions staging env/secrets and run the full Playwright E2E + staging load tests (`100–200` property scale & Razorpay test webhooks) against `stayo-staging`.
3. Initialize Gradle wrapper (`gradle wrapper` or Android Studio sync), generate `google-services.json` for `guestStaging` & `hostStaging`, compile both staging APKs, and validate Google Sign-In, Phone/Email OTP, Razorpay UPI app-switch, App Links (`adb shell pm get-app-links`), Camera upload, and `${platform}_${appRole}` FCM push notifications on a physical Android device (and repeat iOS verification on macOS/physical iPhone).
4. Repeat DNS (`stayco.app`, `host.stayco.app`, `admin.stayco.app`, `support.stayco.app`), Managed SSL, Authorized Domains, OAuth origins, production secrets, and Play/App Store `.well-known` fingerprints for production ONLY after explicit approval.
