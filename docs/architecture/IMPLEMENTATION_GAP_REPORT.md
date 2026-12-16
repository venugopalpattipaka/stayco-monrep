# StayCo Implementation Gap Report (Phase 0)

Derived from [MULTI_APP_IMPLEMENTATION_AUDIT.md](./MULTI_APP_IMPLEMENTATION_AUDIT.md).

## Critical & High-Priority Gaps Closed in This Initiative

### 1. Firebase Hosting Target Aliases (`guest`, `host`, `admin`, `support`) & Package Scripts
- **Current state:** `.firebaserc` maps `guest-staging`, `host-staging`, `admin-staging`, `support-staging` and `*-production`; `package.json` uses `build:<app>:staging|production`.
- **Gap:** Commands specified by operations (`pnpm build:guest|host|admin|support` and `firebase deploy --only hosting:guest|host|admin|support`) fail today because those target aliases and scripts do not exist.
- **Resolution plan:** Add canonical targets `guest`, `host`, `admin`, `support` in `.firebaserc` and `firebase.json` (preserving all existing `*-staging` and `*-production` targets for backward compatibility) plus `build:guest|host|admin|support` and `deploy:guest|host|admin|support` scripts in `package.json`.

### 2. Four Independent Mobile Applications (`guest`, `host`, `admin`, `support`)
- **Current state:** Capacitor + Android Gradle only support `guest` (`app.stayco.mobile`) and `host` (`app.stayco.host`).
- **Gap:**
  - Missing `admin` (`app.stayco.admin`, "StayCo Admin") and `support` (`app.stayco.support`, "StayCo Support") in `capacitor.config.ts`, `scripts/build-mobile-app.mjs`, `scripts/setup-android-firebase.mjs`, `scripts/setup-android-live.mjs`, `package.json`, and `android/app/build.gradle`.
  - `firestore.rules` limits `users/{uid}/devices/{deviceId}` `appRole` to `['guest', 'host']`, blocking Admin/Support mobile push registration.
  - `src/platform/pushAdapter.ts` collapses non-host apps to `"guest"`; `functions/src/notifications/pushProvider.ts` should recognize `admin` and `support` targets.
  - `AdminRootShell` and `SupportRootShell` omit `useMobileAppIntegration()`.
  - `apps/admin-web/well-known/` and `apps/support-web/well-known/` are absent.
  - `android/gradle/wrapper/gradle-wrapper.jar` is absent from the checkout (external Gradle runtime or wrapper download needed for APK compilation; documented accurately).

### 3. Per-App Bundle & Load Performance
- **Current state:** `dist/guest-web/index.html` preloads `schemas-*.js` (`78.5 KB`), `firebase-cloud`, `firebase-firestore`, `firebase-auth`, and `admin-web` emits `leaflet-vendor` (`145.2 KB`). Render-blocking Google Fonts `<link>` slows FCP.
- **Resolution plan:** Measure baseline first (`BASELINE_PERFORMANCE_REPORT.md`), defer non-critical schema/Leaflet/map loads behind lazy boundaries where safe, optimize font loading and image lazy loading without altering core routes, and re-measure (`POST_IMPLEMENTATION_PERFORMANCE_REPORT.md`).

### 4. Selective Multi-App CI/CD Workflows
- **Current state:** `.github/workflows/ci.yml` only validates one monolithic build; `.github/workflows/android-apk.yml` only builds root `dist/` for generic staging/production.
- **Resolution plan:** Add path-filtered, matrixed GitHub Actions workflows for all 4 web apps (`guest`, `host`, `admin`, `support`) and all 4 mobile apps (`guest`, `host`, `admin`, `support`) where shared-module changes trigger all dependent builds/tests and app-specific changes isolate cleanly.

### 5. Offline Multi-App E2E Guard & Authentication Parity
- **Current state:** `e2e/multi-app-separation.spec.ts` fails when `.env` sets `VITE_ENABLE_MULTI_DOMAIN_ROUTING=true` because unauthenticated `host-web`/`admin-web`/`support-web` redirect off-origin to `https://stayo-staging.web.app/login`.
- **Resolution plan:** Update `e2e/multi-app-separation.spec.ts` to verify cross-domain login redirects cleanly in offline mode without external DNS requests. (Email OTP, Server-side Mobile OTP, and Google Redirect/Popup login are already implemented in `functions/src/authOtp.ts` and `src/services/authService.ts`; missing external staging secrets like Brevo key rotation and SMS/WhatsApp OTP campaign are tracked as external configuration.)
