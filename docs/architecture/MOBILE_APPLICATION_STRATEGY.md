# Mobile Application Strategy — StayCo Guest & Host Apps

---

## 1. Current Capacitor Implementation Audit

- **Framework:** Capacitor 8 (`@capacitor/core ^8.6.3`, `@capacitor/android ^8.6.3`, `@capacitor/ios ^8.6.3`).
- **Existing App ID:** `app.stayco.mobile` (Staging flavor: `app.stayco.mobile.staging`).
- **Installed Native Plugins (`package.json`):**
  - `@capacitor-firebase/authentication` (`skipNativeAuth: true`, providers `["google.com", "phone"]`)
  - `@capacitor/app` (App Links / hardware back button)
  - `@capacitor/browser`, `@capacitor/camera`, `@capacitor/filesystem`, `@capacitor/geolocation`, `@capacitor/network`, `@capacitor/preferences`, `@capacitor/push-notifications`, `@capacitor/share`, `@capacitor/splash-screen`, `@capacitor/status-bar`
  - `capacitor-razorpay ^1.3.0` (native Android/iOS Razorpay SDK + UPI intents)
- **Existing Native UI (`src/mobile/`):** `MobileAppShell`, `MobileHomePage`, `MobilePropertyCard`, `MobilePropertyDetail`, `MobileSearchSheet`, `MobileAccountSheet`, `MobileBottomNav`, `MobileBookingPass`.
- **Current Limitation:** The single native app bundles Guest, Host, Supervisor, and Admin views together, exposing Host & Admin navigation entries inside `MobileAccountSheet.tsx`.

---

## 2. Target Mobile Architecture

Do **not** create separate backend services or duplicate business logic. Build **two dedicated Capacitor applications** sharing `packages/shared-*` and the single Firebase backend (`stayo-staging` / `stayco-37344`), while Admin and Support remain responsive web apps (`admin.stayco.app`, `support.stayco.app`).

| App | Production App ID | Staging App ID | Target Users | Included Features | Excluded Features |
|---|---|---|---|---|---|
| **StayCo Guest** | `app.stayco.mobile` (preserves existing Store/Firebase ID) | `app.stayco.mobile.staging` | Guests | Login/Register (Phone OTP, Email OTP, Google), Search & Map, Property Details, Wishlist, Checkout & Native Razorpay/UPI, Trips & Check-in Pass, Reviews, Push Notifications, Profile | Host property editor, Host calendar/earnings/staff, Admin console, Support desk |
| **StayCo Host** | `app.stayco.host` | `app.stayco.host.staging` | Owners & Property Supervisors | Login (Phone OTP, Email OTP, Google), Role gate (blocks plain Guests unless invited/approved, with link to Guest app or onboarding), Host Dashboard, Properties & Camera Photo Upload, Unit Controls, Calendar & Blocking, Bookings, Approval Requests, Supervisor Check-in/Check-out, Guest Chat, Earnings/Subscription (Owner only; hidden for Supervisor), Push Notifications | Public guest discovery marketplace, Admin console, Support desk |
| **Admin & Support** | Web-only (`admin.stayco.app`, `support.stayco.app`) | Staging web | Staff & Support Agents | Responsive web consoles | No native app binaries in Phase 1–3 |

---

## 3. Native Authentication & Session Persistence

- **Why Mobile Doesn't Need Cross-Domain Web Handoff:** Capacitor apps run inside local WebView origins (`https://localhost` on Android, `capacitor://localhost` on iOS) and talk directly to Firebase Auth + Cloud Functions SDKs (`httpsCallable`).
- **Auth Adapters (`src/platform/authAdapter.ts`):**
  - Already implements native Google Sign-In (`FirebaseAuthentication.signInWithGoogle`) and native Phone OTP (`FirebaseAuthentication.signInWithPhoneNumber`) without WebView popup issues or web reCAPTCHA failures.
  - Email OTP calls `requestEmailOtp` / `verifyEmailOtp` and signs in via `signInWithCustomToken`.
- **Host App Role Enforcement:**
  - After login in **StayCo Host**, verify `roles` contains `owner` or `supervisor` (via server `resolveAuthorizedSession`).
  - If a plain Guest signs into StayCo Host, show a clear onboarding/status screen (`"Host or Supervisor access required"`) with deep link to open StayCo Guest (`https://stayco.app`) or resume host onboarding, without exposing any operational routes.
- **Session Refresh & Revocation:**
  - On app `appStateChange` (resume from background), force `getIdTokenResult(false)` check and validate against `users/{uid}.sessionRevokedAt` so suspended accounts or revoked supervisors lose access immediately.

---

## 4. Deep Links, Universal Links & App Links

| Domain / Path | Target Mobile App | Behavior |
|---|---|---|
| `https://stayco.app/properties/*`, `/search*`, `/booking/*` | **StayCo Guest** (`app.stayco.mobile`) | Opens property detail, search, or trip details directly in Guest app |
| `https://host.stayco.app/host/*`, `/invitation/*` | **StayCo Host** (`app.stayco.host`) | Opens Host dashboard, booking approval, or supervisor invitation acceptance directly in Host app |
| `https://stayco.app/invitation/*` | **StayCo Host** (or web fallback) | Ideally move new staff invitation links to `https://host.stayco.app/invitation/accept?...` while keeping `https://stayco.app/invitation/accept` working for backward compatibility |

**Required `.well-known` Files:**
- `stayco.app/.well-known/assetlinks.json` and `apple-app-site-association` → lists `app.stayco.mobile` (+ `.staging`).
- `host.stayco.app/.well-known/assetlinks.json` and `apple-app-site-association` → lists `app.stayco.host` (+ `.staging`).

---

## 5. Push Notifications Architecture

- Existing `src/platform/pushAdapter.ts` registers tokens at `users/{uid}/devices/{android|ios}_primary` (note: if a user uses both Guest and Host apps on the same device, the doc ID should include app flavor, e.g., `android_guest_<hash>` vs `android_host_<hash>`, and `users/{uid}/devices/{deviceId}` rules in `firestore.rules` updated to permit `^(android|ios)_(guest|host)?_?[a-zA-Z0-9_-]{1,40}$`, plus storing `appType: "guest" | "host"` so host alerts only wake the Host app and guest trip alerts only wake the Guest app!).
- `functions/src/notifications/pushProvider.ts` already normalizes `data.url` to relative `/...` paths and prunes unregistered tokens.

---

## 6. Offline Behavior & Device Capabilities

- **Offline Behavior:**
  - `src/lib/firebase.ts` enables Firestore `persistentLocalCache({ tabManager: persistentMultipleTabManager() })`, caching previously viewed bookings, trips, and properties.
  - `src/layouts/AppLayout.tsx` + `@capacitor/network` updates TanStack Query `onlineManager.setOnline(connected)` and surfaces online/offline toasts.
  - **Explicit Rule:** Read-only viewing of cached trip passes (`MobileBookingPass`) works offline; bookings, payments, cancellations, and supervisor check-in/out require active network connectivity and show a clear offline guard instead of silently failing.
- **Camera & Media:** `@capacitor/camera` + `src/platform/mediaAdapter.ts` + Cloudflare R2 signed PUT URLs (`mediaGateway.ts`). Note `mediaGateway.ts` already allows `https://localhost` and `capacitor://localhost` in CORS.

---

## 7. Android & iOS Build / Testing Matrix

- **Android (Windows/Linux/CI Supported):**
  - Dual Capacitor build orchestration (`scripts/build-mobile-app.mjs`) drives `capacitor.config.ts` (`STAYCO_MOBILE_APP=guest|host`) with two Gradle `app` product flavors (`guest` -> `app.stayco.mobile`, `host` -> `app.stayco.host`) crossed with `environment` flavors (`staging`, `production`) in `android/app/build.gradle`.
  - Per-app Android resources live in `android/app/src/guest/res/` and `android/app/src/host/res/` (app names, custom URL schemes, Host launcher background tint, and `${appLinkHost}` Android App Links placeholders).
  - Domain-specific App Link / Universal Link verification files (`apps/guest-web/well-known/*` and `apps/host-web/well-known/*`) are copied into `dist/<app>/.well-known/` during `scripts/build-web-app.mjs`.
  - **Physical Device Validation Required:** Razorpay UPI app-switch intents (`com.google.android.apps.nbu.paisa.user`, `com.phonepe.app`, `net.one97.paytm`), Phone OTP SMS auto-retrieval, Google Credential Manager sign-in, FCM push notifications (`${platform}_${appRole}` token isolation), App Links (`adb shell pm get-app-links`), and Camera upload.
- **iOS Build & Testing Limitations (Documented):**
  - **macOS + Xcode 15/16+ + CocoaPods + Apple Developer Account required.** iOS binaries (`.ipa`) cannot be compiled or signed on Windows.
  - Configure two Xcode targets / schemes (`StayCo` bundle ID `app.stayco.mobile` and `StayCo Host` bundle ID `app.stayco.host`) pointing Associated Domains to `applinks:stayco.app` and `applinks:host.stayco.app` respectively.
  - APNs push notifications, Universal Links, Razorpay UPI app-switch, and Camera hardware **cannot be fully tested on iOS Simulator**—they require a physical iPhone (via Xcode USB debug or TestFlight) and Apple Developer entitlements (`Push Notifications`, `Associated Domains`).
