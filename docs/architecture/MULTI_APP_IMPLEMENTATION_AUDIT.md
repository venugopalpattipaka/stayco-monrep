# StayCo Multi-Application Implementation Audit (Phase 0)

**Workspace Audited:** `c:\Users\lgane\stayco-monrep`  
**Audit Date:** 2026-12-13  
**Scope:** Multi-domain web applications, independent Firebase Hosting deployments, role-based authentication & routing, 4 mobile applications, performance baseline, CI/CD, and regression safety.

---

## Summary Classification of the 22 Required Areas

| # | Requirement Area | Classification | Verified Evidence / Actual Paths |
|---|---|---|---|
| 1 | Common / default Guest website (`stayco.app`) | **Already implemented and verified** | `apps/guest-web/index.html`, `apps/guest-web/main.tsx`, `src/apps/guestRouter.tsx`, `src/pages/HomePage.tsx`, `src/App.tsx`; live on `https://stayo-staging.web.app` (HTTP 200) |
| 2 | Independent Guest frontend | **Already implemented and verified** | `apps/guest-web/*` builds to `dist/guest-web/` via `vite.config.ts` (`STAYCO_WEB_APP=guest-web`) and `scripts/build-web-app.mjs` |
| 3 | Independent Host frontend | **Already implemented and verified** | `apps/host-web/*` builds to `dist/host-web/`, `src/apps/hostRouter.tsx`, `OwnerRoute` (`allowSupervisor`), live on `https://stayo-staging-host.web.app` |
| 4 | Independent Admin frontend | **Already implemented and verified** | `apps/admin-web/*` builds to `dist/admin-web/`, `src/apps/adminRouter.tsx`, `AdminRoute` (denies `support_agent`), live on `https://stayo-staging-admin.web.app` |
| 5 | Independent Support frontend | **Already implemented and verified** | `apps/support-web/*` builds to `dist/support-web/`, `src/apps/supportRouter.tsx`, `SupportRoute`, `SupportDashboardPage.tsx`, live on `https://stayo-staging-support.web.app` |
| 6 | Independent Firebase Hosting targets (`guest`, `host`, `admin`, `support`) | **Implemented but incomplete** | `.firebaserc` & `firebase.json` use `guest-staging`, `host-staging`, `admin-staging`, `support-staging` and `*-production`; missing short target aliases `guest`, `host`, `admin`, `support` required by Section 2/3 |
| 7 | Independent build scripts (`pnpm build:guest`, `build:host`, `build:admin`, `build:support`) | **Implemented but incomplete** | `package.json` has `build:<app>:staging` and `build:<app>:production`, missing `build:guest`, `build:host`, `build:admin`, `build:support` |
| 8 | Independent deployment scripts (`firebase deploy --only hosting:<app>`) | **Implemented but incomplete** | `.firebaserc` lacks `guest`, `host`, `admin`, `support` target aliases and `package.json` lacks per-app deploy scripts |
| 9 | Cross-domain authentication & handoff | **Already implemented and verified** | `functions/src/auth/sessionHandoff.ts` (`resolveAuthorizedSession`, `createAuthHandoff`, `exchangeAuthHandoff`, `signOutSession`), `src/pages/AuthCallbackPage.tsx`, `src/pages/LogoutPage.tsx`, `src/services/sessionService.ts` |
| 10 | Role-based redirect (`stayco.app` entry routing) | **Already implemented and verified** | `src/lib/domainConfig.ts`, `src/lib/postLoginRouting.ts`, `src/pages/LoginPage.tsx`, `src/apps/PortalLoginGate.tsx` |
| 11 | Multi-role account support & switching | **Already implemented and verified** | `functions/src/auth/rolePolicy.ts` (`normalizeRoleSet`, `authorizedAppsForRoles`), `src/features/auth/AuthProvider.tsx`, `firestore.rules` multi-role token checks |
| 12 | Supervisor authorization & financial isolation | **Already implemented and verified** | `src/features/auth/OwnerRoute.tsx`, `src/apps/hostRouter.tsx`, `functions/tests/rolePolicy.test.ts`, `firestore.rules` |
| 13 | Guest mobile app (`app.stayco.mobile`) | **Already implemented and verified (config + sync)** | `capacitor.config.ts`, `android/app/build.gradle` (`guest` flavor `app.stayco.mobile`), `apps/guest-web/well-known/*`, `src/platform/*`; native binary blocked by missing `gradle-wrapper.jar` |
| 14 | Host mobile app (`app.stayco.host`) | **Already implemented and verified (config + sync)** | `capacitor.config.ts`, `android/app/build.gradle` (`host` flavor `app.stayco.host`), `apps/host-web/well-known/*`, `src/apps/hostRouter.tsx` (`useMobileAppIntegration`); native binary blocked by missing `gradle-wrapper.jar` |
| 15 | Admin mobile app (`app.stayco.admin`) | **Not implemented** | Missing in `capacitor.config.ts`, `scripts/build-mobile-app.mjs`, `android/app/build.gradle`, `firestore.rules` `devices` `appRole`, `pushAdapter.ts`, `AdminRootShell`, `apps/admin-web/well-known/*` |
| 16 | Support mobile app (`app.stayco.support`) | **Not implemented** | Missing in `capacitor.config.ts`, `scripts/build-mobile-app.mjs`, `android/app/build.gradle`, `firestore.rules` `devices` `appRole`, `pushAdapter.ts`, `SupportRootShell`, `apps/support-web/well-known/*` |
| 17 | Independent mobile builds (`pnpm build:mobile:<app>`) | **Implemented but incomplete** | `package.json` lacks `build:mobile:guest`, `build:mobile:host`, `build:mobile:admin`, `build:mobile:support`; `gradle-wrapper.jar` missing for local APK build |
| 18 | Deep links / App Links / Universal Links | **Implemented but incomplete** | Implemented for Guest & Host (`apps/{guest,host}-web/well-known/*`, `android/app/src/main/AndroidManifest.xml`, `src/mobile/`); missing for Admin & Support and real SHA-256 / Team ID placeholders |
| 19 | Performance optimization & isolation | **Implemented but incomplete** | Route lazy loading works, but `guest-web` preloads `schemas-*.js` (`78.5 KB`), `admin-web` pulls `leaflet-vendor` (`145.2 KB`), Google Fonts block initial paint, and `support-web` lacks dedicated service chunking |
| 20 | CI/CD workflows (selective per-app web + mobile) | **Implemented but incomplete** | `.github/workflows/ci.yml` runs monolithic single-job build (`pnpm build:staging` only); `.github/workflows/android-apk.yml` lacks per-role `guest|host|admin|support` target matrix |
| 21 | Independent frontend testing & E2E | **Exists but broken (offline multi-domain)** | `e2e/multi-app-separation.spec.ts` failed `12/22` in offline sandbox once `.env` enabled `VITE_ENABLE_MULTI_DOMAIN_ROUTING=true`, because unauthenticated `PortalLoginGate` redirects externally to `stayo-staging.web.app`; `e2e/performance.spec.ts` `/` failed 8s DCL threshold during cold parallel dev-server run |
| 22 | Deployment & performance baseline documentation | **Implemented but incomplete** | `docs/architecture/HOSTING_AND_DNS_DEPLOYMENT.md` exists; missing exact target alias docs, `FINAL_TARGET_STRUCTURE.md`, `BASELINE_PERFORMANCE_REPORT.md`, `POST_IMPLEMENTATION_PERFORMANCE_REPORT.md`, `APP_BUNDLE_COMPARISON.md`, `DEPLOYMENT_AND_ROLLBACK_GUIDE.md` |

---

## Verified Firebase Project & Hosting Inventory

- **Staging project (`stayo-staging`):** Verified live via `firebase hosting:sites:list --project stayo-staging`:
  - `stayo-staging` (`https://stayo-staging.web.app`)
  - `stayo-staging-host` (`https://stayo-staging-host.web.app`)
  - `stayo-staging-admin` (`https://stayo-staging-admin.web.app`)
  - `stayo-staging-support` (`https://stayo-staging-support.web.app`)
- **Production project (`stayco-37344`):** `firebase hosting:sites:list --project stayco-37344` returned `HTTP 403` for the current CLI credentials (`requires external project-owner verification before production Hosting changes`). Configured aliases in `.firebaserc` preserve `stayco-37344`, `stayco-host`, `stayco-admin`, `stayco-support` without modifying production.
