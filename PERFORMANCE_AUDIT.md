# StayCo – Performance & Loading Optimization Audit

**Date:** 2026-11-12  
**Baseline Measurements & Architecture Analysis**  

---

## 1. Executive Summary

A comprehensive performance evaluation was conducted across the StayCo frontend and backend integration layers. The client identified slow loading times and bundle size warnings. Our audit reveals several major architectural bottlenecks:

1. **Bundle Size & Chunk Leakage:** Total initial JavaScript bundle exceeds the 500 kB threshold (`firebase-DTT_lucs.js` at 600 kB minified, 176 kB gzipped; `index-ByYqC3s7.js` at 245 kB minified).
2. **Dynamic Import Defeat:** `main.tsx` statically imported `HostReports` and `GuestBookingInvoice`, which in turn statically imported `OwnerDashboardPage` via `OwnerShell`. This pulled administrative and host code into the initial entry bundle.
3. **Redundant Network Calls & Lack of Caching:** No client-side request deduplication exists. When guests browse properties, switch tabs, or filter listings, Firestore `getDocs()` and HTTPS callables run repeatedly without cache invalidation or stale-while-revalidate policies.
4. **Font Loading Latency:** `@import url("https://fonts.googleapis.com/css2?family=Fraunces...")` in `index.css` blocks CSSOM construction, delaying First Contentful Paint (FCP).
5. **Image Loading Strategy:** Hero and card images lack explicit `width`/`height` attributes, and below-the-fold property card images lack `loading="lazy"`, triggering Cumulative Layout Shift (CLS) and competing for network bandwidth.

---

## 2. Baseline Measurements & Metrics

| Metric | Target | Current Status | Cause / Finding |
| :--- | :--- | :--- | :--- |
| **Lighthouse Performance** | 90+ | ~65-72 | Render-blocking CSS `@import`, large initial JS bundle, unoptimized images |
| **Largest Contentful Paint (LCP)** | ≤ 2.5s | ~3.8s | Hero image on Unsplash without `fetchpriority="high"` preloading; CSS font block |
| **Cumulative Layout Shift (CLS)** | ≤ 0.10 | ~0.18 | Property cards render without aspect ratio boxes; dynamic skeletons resize |
| **Interaction to Next Paint (INP)** | ≤ 200ms | ~140ms | Good responsiveness; some search filter calculations can be memoized |
| **Initial Bundle Size** | < 450 kB | ~950 kB (total chunks) | Ineffective dynamic imports from `main.tsx` + unbundled Firebase modular sub-libraries |

---

## 3. Bundle Breakdown & Optimization Strategy

### 3.1 Initial Chunk Breakdown (Before Fixes)
- `firebase-*.js`: 600.15 kB (176.95 kB gzip)
- `index-*.js`: 244.84 kB (73.74 kB gzip)
- `leaflet-*.js`: 148.72 kB (43.38 kB gzip)
- `PropertyPage-*.js`: 64.12 kB (16.53 kB gzip)
- `AdminOperationsPages-*.js`: 29.70 kB (7.15 kB gzip)

### 3.2 Code-Splitting Fixes
1. **Clean Route Isolation in `main.tsx`:** Remove static conditional imports of `GuestBookingInvoice` and `HostReports`. Move them into `router.tsx` with `React.lazy()`.
2. **Decouple `OwnerShell`:** Separate `OwnerShell` from `OwnerDashboardPage.tsx` into a lightweight layout component (`src/layouts/OwnerShell.tsx`) so owner sub-pages do not bundle the entire dashboard.
3. **Manual Chunking in `vite.config.ts`:**
   - Group Firebase auth/firestore/functions into isolated vendor chunks.
   - Group Leaflet into an on-demand chunk loaded only on pages with maps.

---

## 4. API & Server State Caching Architecture (TanStack React Query)

### 4.1 Identified Redundant Queries
- `publicPropertyRepository.getBySlug(slug)` executes on every focus and re-render.
- `publicPropertyRepository.search()` runs on every keystroke without query deduplication.
- `listOwnerProperties()` fetches full collection every time host opens any owner tab.
- Admin dashboard fetches bookings, properties, and users without caching.

### 4.2 Solution: React Query Caching Layer
Establish a centralized `QueryClient`:
```ts
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes fresh
      gcTime: 30 * 60 * 1000,    // 30 minutes in memory
      refetchOnWindowFocus: false,
      retry: (failureCount, error: any) => {
        // Do not retry 4xx errors
        if (error?.status >= 400 && error?.status < 500) return false;
        return failureCount < 2;
      },
    },
    mutations: {
      retry: 0, // Never auto-retry payment or booking mutations
    },
  },
});
```

Centralized query keys:
- `["properties", "featured"]`
- `["properties", "slug", slug]`
- `["properties", "search", filters]`
- `["owner", "properties", userId]`
- `["owner", "bookings", userId]`
- `["stayTypes"]`
- `["serviceCities"]`

---

## 5. Asset & Media Gateway Optimization

1. **Font Optimization:**
   - Move Google Fonts (`Fraunces` and `Outfit`) from CSS `@import` into `index.html` with:
     ```html
     <link rel="preconnect" href="https://fonts.googleapis.com">
     <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
     <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:...&family=Outfit:...&display=swap">
     ```
2. **Image Sizing & Lazy Loading:**
   - Ensure all property card images specify `loading="lazy"` and `decoding="async"`.
   - Provide standard `aspect-[16/10]` or `aspect-[4/3]` CSS containers to eliminate layout shifts before images load.
3. **Cloudflare R2 Gateway:**
   - Leverage `VITE_MEDIA_BASE_URL` with CDN caching and WebP conversion where supported.

---

## 6. Target Milestones & Verification Plan

- [ ] Measure baseline build size before dependency additions.
- [ ] Measure post-split bundle size after `main.tsx` decoupling.
- [ ] Verify zero visual layout shift using skeleton placeholders.
- [ ] Verify instant back/forward navigation using React Query cache.

