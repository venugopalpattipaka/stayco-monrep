# StayCo Mobile Application Audit (Phase 0)

**Audited Files:** `capacitor.config.ts`, `android/app/build.gradle`, `android/app/src/main/AndroidManifest.xml`, `ios/App/App.xcodeproj/project.pbxproj`, `scripts/build-mobile-app.mjs`, `scripts/setup-android-firebase.mjs`, `scripts/setup-android-live.mjs`, `src/platform/*`, `firestore.rules`

---

## 1. Existing Native Identity Inventory (Do Not Overwrite Published IDs)

| Platform | Existing Configured Identifier | Notes |
|---|---|---|
| **Android (Default / Guest)** | `app.stayco.mobile` (`.staging` suffix in staging flavor) | `android/app/build.gradle` `defaultConfig.applicationId` & `guest` productFlavor — **preserve** to protect published Guest identity |
| **Android (Host)** | `app.stayco.host` (`.staging` suffix in staging flavor) | `android/app/build.gradle` `host` productFlavor |
| **iOS (Xcode base)** | `app.stayco.mobile` | `ios/App/App.xcodeproj/project.pbxproj` (`PRODUCT_BUNDLE_IDENTIFIER`) |

---

## 2. Target Four-App Mobile Strategy

Using a single shared Capacitor 8 native shell with role-parameterized `STAYCO_MOBILE_APP=guest|host|admin|support` (`capacitor.config.ts`) and 2D Android Gradle flavors (`(guest|host|admin|support)` x `(staging|production)`) avoids duplicating the React codebase 4 times while producing **4 completely independent mobile apps**:

| Role Mobile App | Android Package ID (Prod / Staging) | iOS Bundle ID Target | App Name | Web Output Bundled | Audit Status |
|---|---|---|---|---|---|
| **StayCo Guest** | `app.stayco.mobile` / `app.stayco.mobile.staging` *(preserved)* | `app.stayco.mobile` | `StayCo` | `dist/guest-web` | Config implemented; binary blocked on missing `gradle-wrapper.jar` |
| **StayCo Host** | `app.stayco.host` / `app.stayco.host.staging` | `app.stayco.host` | `StayCo Host` | `dist/host-web` | Config implemented; binary blocked on missing `gradle-wrapper.jar` |
| **StayCo Admin** | `app.stayco.admin` / `app.stayco.admin.staging` | `app.stayco.admin` | `StayCo Admin` | `dist/admin-web` | **Missing — to be implemented in Phase 3** |
| **StayCo Support** | `app.stayco.support` / `app.stayco.support.staging` | `app.stayco.support` | `StayCo Support` | `dist/support-web` | **Missing — to be implemented in Phase 3** |

---

## 3. Environment & Toolchain Findings on Windows Host

- `java`: **OpenJDK 21.0.13 LTS** (`[OK]`)
- `ANDROID_HOME`: `C:\Users\lgane\AppData\Local\Android\Sdk` (`adb.exe` & Android API 36 installed `[OK]`)
- `gradle` / `gradle-wrapper.jar`: **Missing** (`android/gradle/wrapper/gradle-wrapper.jar` is absent and `gradle` is not on `PATH`), preventing local `.apk` / `.aab` compilation until `gradle-wrapper.jar` or global Gradle is installed.
- `google-services.json`: **Not checked in** (generated per flavor via `scripts/setup-android-firebase.mjs`).
- `iOS / Xcode`: Cannot compile `.ipa` on Windows; requires macOS + Xcode + CocoaPods + role schemes/targets or xcconfig overrides.

---

## 4. Code Gaps Found for Admin & Support Mobile
1. `firestore.rules` line 92 allows `appRole in ['guest', 'host']` — must expand to `['guest', 'host', 'admin', 'support']`.
2. `src/platform/pushAdapter.ts` only distinguishes `"host"` vs `"guest"` — must use `getCurrentAppKey()`.
3. `src/apps/adminRouter.tsx` & `src/apps/supportRouter.tsx` do not invoke `useMobileAppIntegration()` or provide mobile-friendly auth/login navigation (currently `PortalLoginGate` checks `!isNativePlatform()`, which works if mobile deep links/auth states stay consistent).
4. `scripts/build-mobile-app.mjs`, `capacitor.config.ts`, `android/app/build.gradle`, `scripts/setup-android-firebase.mjs`, `scripts/setup-android-live.mjs`, and `package.json` need `admin` and `support` support plus `build:mobile:guest|host|admin|support` scripts.
