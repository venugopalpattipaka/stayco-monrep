# Post-Implementation Performance Report (Phase 6)

**Measured Date:** 2026-12-13  
**Artifacts Measured:** `dist/guest-web`, `dist/host-web`, `dist/admin-web`, `dist/support-web` (`vite build --mode staging`), plus Playwright Chromium runtime against built static `dist/guest-web` (`STAYCO_PREVIEW=1 pnpm exec playwright test e2e/performance.spec.ts`).

---

## 1. Optimizations Applied in Phase 4
1. **Eliminated Eager `zod` & Validation Preload on Public Guest Entry:**
   - Updated [useHostWorkspace.ts](file:///c:/Users/lgane/stayco-monrep/src/features/auth/useHostWorkspace.ts) to dynamic-import `@/services/ownerService` only when a signed-in user without owner/staff claims is present.
   - Updated [WishlistIntentHandler.tsx](file:///c:/Users/lgane/stayco-monrep/src/features/wishlist/WishlistIntentHandler.tsx) to dynamic-import `@/services/wishlistService` only when `stayco:wishlist-intent` exists in `sessionStorage`.
   - Split `zod` into its own `zod-vendor` chunk in [vite.config.ts](file:///c:/Users/lgane/stayco-monrep/vite.config.ts), removing `zod-vendor` (`78.5–80.5 KB`) and `validation` from `<head>` `<link rel="modulepreload">` on `dist/guest-web/index.html` (`17` -> `14` preloaded modules).
2. **Deferred Native Mobile Shell & Home Chunks off Web Browsers:**
   - Switched `MobileAppShell` in [AppLayout.tsx](file:///c:/Users/lgane/stayco-monrep/src/layouts/AppLayout.tsx) and `MobileHomePage` in [HomePage.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/HomePage.tsx) to `React.lazy(...)` rendered only when `isNativePlatform()` is `true`.
3. **Non-Blocking Google Fonts & Responsive Hero Image:**
   - Converted Google Fonts `<link>` tags across `apps/{guest,host,admin,support}-web/index.html` to `rel="preload" as="style"` + `onload` with `<noscript>` fallback.
   - Added responsive `srcSet` (`800w`, `1400w`, `2000w`), `sizes="100vw"`, and `decoding="async"` on the hero `<img>` in [HomePage.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/HomePage.tsx).
4. **Removed Duplicate Meta Injection:**
   - Updated `figmaSiteConfiguration` in [vite.config.ts](file:///c:/Users/lgane/stayco-monrep/vite.config.ts) so existing per-app `<title>` / `og:title` / `description` tags are never duplicated (`dupOg=False` across all 4 built apps).

---

## 2. Built Production-Mode Runtime Metrics (`dist/guest-web`, Offline Chromium)

| Route | Desktop FCP | Desktop DCL | Desktop Load | Mobile FCP | Mobile DCL | Mobile Load | Resources | Transfer Size |
|---|---|---|---|---|---|---|---|---|
| **Storefront Home (`/`)** | `992 ms` | `784 ms` | `795 ms` | `984 ms` | `784 ms` | `795 ms` | `28–29` | `398.3–399.3 KB` |
| **Search & Discovery (`/search?location=Hyderabad`)** | `0 ms` *(cached paint)* | `732 ms` | `738 ms` | `844 ms` | `776 ms` | `783 ms` | `17` | `367.7 KB` |
| **Public Pricing Tiers (`/pricing`)** | `0 ms` | `334 ms` | `340 ms` | `400 ms` | `328 ms` | `335 ms` | `20` | `374.9 KB` |
| **Auth / Login (`/login`)** | `428 ms` | `351 ms` | `357 ms` | `420 ms` | `347 ms` | `355 ms` | `20` | `377.4 KB` |
| **Help & Support (`/help`)** | `424 ms` | `339 ms` | `346 ms` | `416 ms` | `342 ms` | `352 ms` | `19` | `375.0 KB` |
| **Cancellation Policy (`/cancellation-policy`)** | `448 ms` | `359 ms` | `366 ms` | `436 ms` | `354 ms` | `362 ms` | `19` | `372.7 KB` |

*(Unbundled dev-server Storefront Home baseline was `FCP 5632 ms`, `DCL 5330 ms`, `79` resources, `20,232.8 KB`.)*

---

## 3. SLA Verification Status
- **Verified locally (offline Chromium on `dist/guest-web`):** All 6 measured routes load cleanly under `1.0s` FCP / `800ms` Load (`367.7–399.3 KB` transferred).
- **External / Live Staging Targets (Not Yet Executed Under Live Load):** Live Firebase CDN TTFB, real LCP p75 (`<= 2.5s`), Search/Availability p95 (`<= 500ms`), Booking hold p95 (`<= 1s`), and Lighthouse mobile scores on `stayo-staging` at `100–200` property scale require live staging load runs and cannot be claimed from offline measurements alone.
