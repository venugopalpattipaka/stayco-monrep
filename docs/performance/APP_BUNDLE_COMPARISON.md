# StayCo Application Bundle Comparison (Before vs. After Phase 4)

All measurements reflect `vite build --mode staging` across `dist/{guest,host,admin,support}-web`.

| App | Baseline Preloads | Post Preloads | Baseline JS (Uncompressed) | Post JS (Uncompressed) | Baseline CSS | Post CSS | Largest Non-Firebase Chunk Isolation |
|---|---|---|---|---|---|---|---|
| **guest-web** | `17` *(included `schemas` + `validation` eagerly)* | **`14`** *(removed eager `zod-vendor`, `validation`, native `MobileAppShell`)* | `2041.2 KB` | `2044.8 KB` *(+split lazy native & zodiac chunks -> `91` files)* | `163.6 KB` | `163.6 KB` | `zod-vendor` (`80.5 KB`) & `leaflet-vendor` (`145.2 KB`) deferred to form/map routes only |
| **host-web** | `12` | `12` | `1842.6 KB` | `1842.9 KB` (`64` files) | `163.6 KB` | `163.6 KB` | Zero Guest home/search/checkout pages; Leaflet loads only on property location editor |
| **admin-web** | `14` | `14` | `1782.4 KB` | `1786.4 KB` (`62` files) | `163.6 KB` | `163.6 KB` | `leaflet-vendor` (`148.7 KB`) stays behind lazy `/admin/properties/:id/edit`; `dupOg=False` |
| **support-web** | `8` | `8` | `1229.0 KB` | `1232.9 KB` (`29` files) | `148.8 KB` | `148.8 KB` | Smallest total JS (`1232.9 KB`), **zero** Leaflet JS/CSS, **zero** Zod vendor chunk |

### Key Isolation Confirmations
- `support-web` (`29` assets, `1232.9 KB` total JS, `148.8 KB` CSS) omits Guest storefront, Owner onboarding/calendar/earnings, Razorpay checkout chunks, and Leaflet map libraries completely.
- `guest-web` no longer preloads `zod-vendor` or `validation` in `dist/guest-web/index.html` (`<head>` preload reduction `17 -> 14`).
- `dupOg` (`<meta property="og:title" content="Figma Make App">`) eliminated across all 4 built `index.html` documents.
