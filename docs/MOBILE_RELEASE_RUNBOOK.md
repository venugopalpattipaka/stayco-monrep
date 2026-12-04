# StayCo Mobile (Android & iOS) Build & Release Runbook

StayCo mobile apps wrap the existing React + TypeScript + Vite web bundle (`dist/`) inside **Capacitor 8** while reusing the single Firebase + Razorpay + Cloudflare R2 backend.

Web deployments (`pnpm deploy:staging`, `pnpm deploy:production`) remain 100% independent from mobile builds.

---

## 1. Bundle Identifiers & Environments

| Environment    | Web Mode     | Android Application ID      | iOS Bundle Identifier                              |
| :------------- | :----------- | :-------------------------- | :------------------------------------------------- |
| **Staging**    | `staging`    | `app.stayco.mobile.staging` | `app.stayco.mobile.staging` (Xcode Staging scheme) |
| **Production** | `production` | `app.stayco.mobile`         | `app.stayco.mobile`                                |

> **Never ship a staging mobile build with production credentials or vice versa.** Always build the matching Vite mode before syncing Capacitor.

---

## 2. Firebase Native Credentials Checklist (One-Time Console Setup)

1. **Android (`android/app/`):**
   - Register `app.stayco.mobile.staging` and `app.stayco.mobile` Android apps in the respective Staging / Production Firebase projects.
   - Add debug & release SHA-1 / SHA-256 fingerprints in Firebase Console (required for Google Sign-In & Phone Auth).
   - Place environment-specific `google-services.json` files inside `android/app/src/staging/google-services.json` and `android/app/src/production/google-services.json` (excluded from Git).
2. **iOS (`ios/App/App/`):**
   - Register `app.stayco.mobile` in Firebase Console and download `GoogleService-Info.plist`.
   - Add `GoogleService-Info.plist` to the Xcode `App` target.
   - Add the `REVERSED_CLIENT_ID` from `GoogleService-Info.plist` into `ios/App/App/Info.plist` -> `CFBundleURLTypes` so Google Sign-In returns to the app cleanly.
   - In Xcode -> Signing & Capabilities, enable **Push Notifications** and **Associated Domains** (`applinks:stayco.app`, `applinks:www.stayco.app`).
3. **Cloudflare R2 CORS (`functions/src/mediaGateway.ts`):**
   - Already includes `https://localhost` (Android) and `capacitor://localhost` (iOS) in `defaultOrigins`. Deploy updated functions before testing native property photo uploads.

---

## 3. Android Build Commands (Local & Cloud GitHub Actions)

### Option A: Local Windows / macOS / Linux (Android Studio)

Prerequisites: **Java JDK 21** + **Android Studio / Android SDK** (`ANDROID_HOME` configured).

Check readiness or auto-install Android Studio via winget:
```powershell
pnpm android:check
# To install Android Studio via winget:
pnpm android:check -- -InstallStudio
# After Android Studio downloads the SDK, set ANDROID_HOME & platform-tools automatically:
pnpm run android:check -- -ConfigureEnv
```

Build APK / AAB locally:
```powershell
# 1. Staging APK for QA/Emulator/Client Demo testing
pnpm build:mobile:staging
cd android
.\gradlew.bat assembleStagingDebug
# Output: android/app/build/outputs/apk/staging/debug/app-staging-debug.apk

# 2. Production Signed AAB for Google Play Store
$env:STRICT_PROD_KEYS = "true"
pnpm build:mobile:production
cd android
.\gradlew.bat bundleProductionRelease
# Output: android/app/build/outputs/bundle/productionRelease/app-production-release.aab
```

### Option B: Cloud APK Build without Local Android Studio (GitHub Actions)

Workflow file: [`.github/workflows/android-apk.yml`](file:///c:/Users/lgane/stayco-web/.github/workflows/android-apk.yml)
1. Push your repo to GitHub and add GitHub Repository Secrets:
   - `STAGING_ENV_FILE` (contents of `.env`) and/or `PRODUCTION_ENV_FILE` (contents of `.env.production`)
   - `STAGING_GOOGLE_SERVICES_JSON_B64` / `PRODUCTION_GOOGLE_SERVICES_JSON_B64` (base64 of `google-services.json`)
   - For signed Play Store AAB only: `ANDROID_KEYSTORE_B64` & `ANDROID_KEYSTORE_PROPERTIES`
2. Open **GitHub → Actions → Android Mobile Build (APK / AAB) → Run workflow** → choose `staging` + `debug_apk` and download the generated `.apk` artifact onto your phone.

Configure release signing using `android/keystore.properties.example` -> `android/keystore.properties` (never commit `.jks`/passwords). For production web/Firebase keys, copy `.env.production.example` -> `.env.production` and fill in your live `stayco-37344` & `rzp_live_` values.

---

## 4. iOS Build Commands (macOS Only)

Prerequisites: **macOS**, **Xcode 15/16+**, **CocoaPods**.

```bash
# 1. Build web assets & sync Capacitor
pnpm build:mobile:production

# 2. Install CocoaPods dependencies & open Xcode
cd ios/App
pod install
cd ../..
pnpm ios:open
```

- Test on **iOS Simulator** in Xcode for layout, safe areas, navigation, and guest/owner flows.
- Test on a **physical iPhone** (via Xcode or TestFlight) for Razorpay checkout, APNs push notifications, Google Sign-In, Camera/Photo Library, and Universal Links before App Store submission.

---

## 5. Deep Links Verification (Universal Links / App Links)

Deep-link verification templates are already committed at:

- [public/.well-known/assetlinks.json](file:///c:/Users/lgane/stayco-web/public/.well-known/assetlinks.json) (Android App Links)
- [public/.well-known/apple-app-site-association](file:///c:/Users/lgane/stayco-web/public/.well-known/apple-app-site-association) (iOS Universal Links — `firebase.json` serves this with `Content-Type: application/json`)

Before shipping mobile builds:

1. Replace `REPLACE_WITH_PLAY_APP_SIGNING_SHA256_FINGERPRINT` and `REPLACE_WITH_STAGING_DEBUG_OR_QA_SHA256_FINGERPRINT` in `public/.well-known/assetlinks.json`.
2. Replace `REPLACE_WITH_APPLE_TEAM_ID` in `public/.well-known/apple-app-site-association`.
3. Deploy hosting (`pnpm deploy:staging` / `pnpm deploy:production`) so `https://stayco.app/.well-known/*` is live.

---

## 6. Push Notifications & Rules Deployment Checklist

- **Device Token Security Rules (`firestore.rules`):** `users/{userId}/devices/{deviceId}` allows authenticated self registration for `android_*` / `ios_*` device tokens.
- **FCM Push Cloud Function (`sendMobilePushOnNotificationCreate`):** Triggered on `notifications/{notificationId}` creation (`asia-south1`), sends high-priority FCM/APNs alerts to all saved user devices, passes normalized `/...` deep-link routes in `data.url`, and cleans up unregistered tokens.
- Deploy updated rules and functions before testing native push notifications:
  `pnpm deploy:staging` (or `pnpm deploy:production`).
