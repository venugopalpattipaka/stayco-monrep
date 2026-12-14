# StayCo Multi-App Deployment and Rollback Guide

> **Safety Policy:** Never deploy to production (`stayco-37344`) or alter DNS records without explicit owner approval, verified production project permissions, and completed external secrets/domains configuration.

---

## 1. Staging Independent Build & Deploy Commands

Use `--project staging` (`stayo-staging`) — verified live Hosting sites:
- `guest` -> `stayo-staging` (`https://stayo-staging.web.app`)
- `host` -> `stayo-staging-host` (`https://stayo-staging-host.web.app`)
- `admin` -> `stayo-staging-admin` (`https://stayo-staging-admin.web.app`)
- `support` -> `stayo-staging-support` (`https://stayo-staging-support.web.app`)

```powershell
# Build & deploy Guest only (Common Entry)
pnpm build:guest
pnpm exec firebase deploy --project staging --only hosting:guest

# Build & deploy Host only
pnpm build:host
pnpm exec firebase deploy --project staging --only hosting:host

# Build & deploy Admin only
pnpm build:admin
pnpm exec firebase deploy --project staging --only hosting:admin

# Build & deploy Support only
pnpm build:support
pnpm exec firebase deploy --project staging --only hosting:support
```

*(Note: After recent updates in this session, `firestore.rules`, `functions:requestMobileOtp/verifyMobileOtp`, and updated `dist/*-web` builds with Phase 3/4 mobile/performance changes should be redeployed to `staging` once you confirm OTP secrets.)*

---

## 2. Production Preparation Checklist (Blocked Pending External Steps)

Before any production deploy (`--project production` / `stayco-37344`):
1. Confirm owner IAM access on `stayco-37344` (`firebase hosting:sites:list --project stayco-37344`).
2. Verify/create production Hosting sites (`stayco-37344`, `stayco-host`, `stayco-admin`, `stayco-support`) mapped in `.firebaserc`.
3. Configure custom domains & Managed SSL (`stayco.app`, `host.stayco.app`, `admin.stayco.app`, `support.stayco.app`) and Firebase Auth Authorized Domains + Google OAuth JavaScript origins.
4. Configure production secrets (`BREVO_API_KEY`, `AISENSY_API_KEY` + `AISENSY_OTP_CAMPAIGN` or `MSG91_*`/`TWILIO_*`, Razorpay live keys, R2 keys) and `.env.production` / `functions/.env.stayco-37344`.
5. Run production-mode builds (`STAYCO_BUILD_MODE=production pnpm build:guest` etc. or `pnpm build:web:production`) with `STRICT_PROD_KEYS=true` verified.

---

## 3. Independent Mobile Builds

```powershell
# Staging Capacitor sync (all 4 role apps)
pnpm build:mobile:guest
pnpm build:mobile:host
pnpm build:mobile:admin
pnpm build:mobile:support

# Android APK builds (once gradle-wrapper.jar and per-flavor google-services.json exist)
cd android
.\gradlew.bat assembleGuestStagingDebug assembleHostStagingDebug assembleAdminStagingDebug assembleSupportStagingDebug
```

For production APK/AAB signing, populate `android/keystore.properties` (from `keystore.properties.example`), run `node scripts/setup-android-firebase.mjs --env=production --app=<role>`, and upload Play App Signing SHA-256 fingerprints into `apps/<role>-web/well-known/assetlinks.json`.

---

## 4. Rollback Procedures

1. **Per-App Hosting Instant Rollback:** In Firebase Console -> Hosting -> `<site>` (`stayo-staging`, `stayo-staging-host`, `stayo-staging-admin`, `stayo-staging-support`, or production equivalent) -> **Release History -> Rollback**. Because each app deploys independently to its own site, rolling back Host/Admin/Support never affects Guest (`stayco.app`).
2. **CLI Re-deploy Rollback:** Check out the last known good git commit, run `pnpm build:<app>`, and execute `pnpm exec firebase deploy --project <env> --only hosting:<app>`.
3. **Single-Domain Fallback:** Set `VITE_ENABLE_MULTI_DOMAIN_ROUTING=false` in the env config and redeploy `hosting:guest` to keep all authenticated flows within `stayco.app`.
4. **Cloud Functions Rollback:** Re-deploy from the previous release tag (`pnpm --filter stayco-functions build && pnpm exec firebase deploy --project <env> --only functions:<name>`).
