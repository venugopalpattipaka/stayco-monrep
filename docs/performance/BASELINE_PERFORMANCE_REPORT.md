# Baseline Performance Report (Phase 0)

**Measurement Date:** 2026-12-13  
**Build Mode Measured:** `vite build --mode staging` (`dist/*-web`) + Playwright Chromium (`e2e/performance.spec.ts`)  
**Targets Check:** Phase 1 capacity `100–200` properties; SLA targets (`LCP p75 <= 2.5s`, `Search/Availability p95 <= 500ms`, `Booking hold p95 <= 1s`) remain unverified on live staging until runtime telemetry / staging load tests run.

---

## 1. Per-Application Built Bundle Baseline (`dist/*-web`)

| Web App | Entry HTML Size | `<head>` Preloaded Modules | Total JS (uncompressed) | Total CSS (uncompressed) | Largest Chunks (uncompressed) | Asset Files |
|---|---|---|---|---|---|---|
| **guest-web** | `3.16 KB` | `17` modules (`schemas`, `validation`, `firebase-*`, `ui-vendor`, `react-vendor`, `platform`) | `2041.2 KB` | `163.6 KB` (`148.8 KB` index + Leaflet CSS) | `firebase-firestore` `509.6 KB`, `react-vendor` `276.7 KB`, `index.css` `148.8 KB`, `leaflet-vendor` `145.2 KB`, `firebase-auth` `122.3 KB`, `PropertyPage` `111.4 KB`, `schemas` `78.5 KB` | `87` |
| **host-web** | `2.05 KB` | `12` modules | `1842.6 KB` | `163.6 KB` | `firebase-firestore` `508.7 KB`, `react-vendor` `276.7 KB`, `index.css` `148.8 KB`, `leaflet-vendor` `145.2 KB`, `firebase-auth` `122.4 KB`, `schemas` `78.6 KB` | `64` |
| **admin-web** | `2.17 KB` | `14` modules | `1782.4 KB` | `163.6 KB` | `firebase-firestore` `508.1 KB`, `react-vendor` `276.7 KB`, `index.css` `148.8 KB`, `leaflet-vendor` `145.2 KB`, `firebase-auth` `122.4 KB`, `AdminOperationsPages` `79.5 KB`, `schemas` `78.6 KB` | `62` |
| **support-web** | `1.74 KB` | `8` modules | `1229.0 KB` | `148.8 KB` | `firebase-firestore` `506.1 KB`, `react-vendor` `276.7 KB`, `index.css` `148.8 KB`, `firebase-auth` `122.4 KB`, `AdminOperationsPages` `116.9 KB`, `index.js` `70.4 KB` | `29` |

---

## 2. Runtime Playwright Benchmark (`e2e/performance.spec.ts` against local Vite Dev Server)

Measured in offline Chromium (`127.0.0.1:4173`, `desktop` + `mobile` projects):

| Route | Desktop FCP | Desktop DCL | Desktop Load | Mobile FCP | Mobile DCL | Mobile Load | Resources | Transfer Size (unbundled dev) |
|---|---|---|---|---|---|---|---|---|
| **Storefront Home (`/`)** | `5632 ms` | `5330 ms` | `5481 ms` | `5620 ms` | `5330 ms` | `5480 ms` | `79` | `20,232.8 KB` |
| **Search & Discovery (`/search?location=Hyderabad`)** | `1812 ms` | `1645 ms` | `1715 ms` | `1804 ms` | `1653 ms` | `1723 ms` | `100–107` | `20,757.2–21,088.3 KB` |
| **Public Pricing Tiers (`/pricing`)** | `1728 ms` | `1576 ms` | `1645 ms` | `1860 ms` | `1661 ms` | `1778 ms` | `80–81` | `20,283.6 KB` |
| **Auth / Login (`/login`)** | `1664 ms` | `1501 ms` | `1570 ms` | `1728 ms` | `1529 ms` | `1652 ms` | `82–83` | `20,315.9 KB` |
| **Help & Support (`/help`)** | `1664 ms` | `1448 ms` | `1575 ms` | `1748 ms` | `1516 ms` | `1648 ms` | `79` | `20,229.8 KB` |
| **Cancellation Policy (`/cancellation-policy`)** | `1332 ms` | `1144 ms` | `1251 ms` | `1392 ms` | `1226 ms` | `1319 ms` | `79` | `20,212.7 KB` |

*Note: On an earlier 4-worker parallel run with `e2e/multi-app-separation.spec.ts`, cold `/` hit `FCP 9340ms` / `DCL 9020ms` (`Load 9191ms`) and failed the `<= 8000ms` dev assertion.*

---

## 3. Concrete Optimization Opportunities Identified
1. **`dist/guest-web` eagerly preloads `schemas-*.js` (`78.5 KB`) & `validation-*.js` on entry `/`:** Inspect shared eager imports (`Header`, `AppLayout`, `HomePage`, `authService`, `propertyService`) so Zod write/admin/booking schemas only load on routes that use them.
2. **Duplicate `<meta property="og:title" content="Figma Make App">` in all 4 built HTML shells:** Clean up `vite.config.ts` `figmaSiteConfiguration` plugin so it does not append a second conflicting `og:title` tag.
3. **Render-blocking Google Fonts stylesheet in `apps/*/index.html`:** Switch to non-blocking `rel="preload" as="style"` + `onload` pattern (with `<noscript>` fallback) so fonts never delay First Contentful Paint on slow mobile networks.
4. **`admin-web` pulls Leaflet (`145.2 KB` JS + `14.8 KB` CSS) & `support-web` inlines a `70.4 KB` entry chunk:** Check route lazy boundaries and shared chunk splitting (`vite.config.ts`) so non-map routes never preload map code and `support-web` splits cleanly.
5. **Measure built static bundles directly (`dist/guest-web`, `host-web`, `admin-web`, `support-web`):** Add production-bundle Playwright verification alongside `e2e/performance.spec.ts` so real minified/gzipped initial JS transferred, FCP, DCL, and CLS are measured per app!
