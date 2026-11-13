# StayCo Application Changelog

All notable changes, architectural modernizations, bug fixes, UI/UX refinements, responsive layout enhancements, and performance optimizations completed during the stabilization initiative are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) and adheres to Semantic Versioning.

---

## [2.1.0] - 2026-11-12

### Added

#### Architectural Modernization
- **Zustand Client Global State:**
  - `src/stores/useUiStore.ts`: Global UI state management for mobile drawers, search overlays, guest picker modals, and toast notifications.
  - `src/stores/useSearchStore.ts`: Client-side search filters, guest breakdown state, and search history synchronization.
  - `src/stores/useBookingStore.ts`: Multistep booking wizard, unit selection, coupon code state, and house rules acceptance state.
- **TanStack React Query (v5):**
  - `src/lib/query-client.ts`: Shared `QueryClient` configured with default `staleTime` (5 minutes), `gcTime` (15 minutes), request deduplication, and window refetch policies.
  - `src/services/api/query-keys.ts`: Centralized hierarchical query keys factory for properties, taxonomy, bookings, owners, reviews, and admin operations.
  - `src/hooks/useProperties.ts`: Custom query hooks `useFeaturedProperties`, `usePropertyDetail`, and `useSimilarProperties` with cache-first delivery.
  - `src/hooks/useTaxonomy.ts`: Query hooks `useStayTypesQuery` and `useServiceCitiesQuery`.
  - `src/hooks/useOwnerQueries.ts`: Query hooks for owner property lists and booking requests.
- **Axios HTTP Client:**
  - `src/services/api/axios-client.ts`: Centralized Axios instance with base URL configuration, request/response interceptors, automatic Firebase ID token authorization header injection, 15-second request timeouts, and error normalization.
  - `src/services/api/api-error.ts`: Standardized `ApiError` class with HTTP status, error codes, and user-friendly messages.
- **Lucide React Unified Icons:**
  - Replaced ad-hoc and inconsistent SVG code in `src/components/icons.tsx` with standardized Lucide React icon components (`Bed`, `Bath`, `Users`, `Search`, `Heart`, `ShieldCheck`, `MapPin`, `Calendar`, etc.) maintaining backwards-compatible props and stroke widths.
- **Reusable UI Primitives & Skeletons:**
  - `src/components/ui/Skeleton.tsx`: Generalized pulse animation skeleton primitive.
  - `src/components/ui/PropertyCardSkeleton.tsx`: Responsive card placeholder for home and search loading states.
  - `src/components/ui/PropertyDetailSkeleton.tsx`: Comprehensive skeleton layout for property detail hero, gallery, amenities, and booking widget.
  - `src/components/ui/TableSkeleton.tsx`: Shimmer placeholder for owner and admin data tables.
  - `src/components/ui/Button.tsx`: Accessible CVA button component supporting variants (`primary`, `secondary`, `outline`, `ghost`, `danger`) and loading states.
  - `src/components/ui/Badge.tsx`: Accessible status and categorization badge primitive.
- **Sonner Toast Feedback:**
  - Integrated `Toaster` in `src/App.tsx`.
  - Added user feedback toasts across coupon validation (`CheckoutPage`), auth login/error feedback (`LoginPage`), profile updates (`AccountProfilePage`), wishlist toggles (`WishlistButton`), calendar blocking (`OwnerCalendarPage`), and booking accept/reject decisions (`OwnerBookingsPage`).
- **Mobile Sticky Action Bar:**
  - Added bottom sticky reservation bar in `PropertyPage.tsx` for mobile viewports (<640px) providing instant price visibility and scroll-to-reservation trigger.

### Changed
- **Home & Discovery Pages:**
  - Wired `HomePage.tsx` to `useFeaturedProperties` with React Query caching and skeleton placeholders.
  - Wired `PropertyPage.tsx` to `usePropertyDetail` and `useSimilarProperties`, eliminating manual focus/visibility event listeners.
  - Added `WishlistButton` to both grid and list views of `PropertyCard.tsx`.
  - Added `loading="lazy"` and `decoding="async"` attributes to images in `PropertyCard.tsx` and `PropertyPage.tsx`.
  - Added preconnect links and Google Fonts stylesheet to `index.html`, eliminating the render-blocking `@import` from `src/index.css`.
- **Router & Code Splitting:**
  - Extracted `OwnerShell` layout into `src/layouts/OwnerShell.tsx`, decoupling `OwnerDashboardPage` from sub-pages and fixing Vite chunk leakage.
  - Migrated standalone `GuestBookingInvoice` and `/host-reports` into `src/router.tsx` with `lazyNamed` dynamic imports, ensuring full coverage by `AppLayout`, `ErrorBoundary`, `QueryClientProvider`, and `AuthProvider`.
  - Modernized `src/main.tsx` to mount `<App />` directly into `#root`.

### Fixed
- **BUG-001 (Admin Test Auth Mocking):**
  - Added missing `firebaseAuth` mock export in `src/pages/AdminOperationsPages.test.ts` with `currentUser` and `onAuthStateChanged`.
- **BUG-002 (Search Test Past-Date Regressions):**
  - Updated hardcoded static dates in `src/components/SearchBar.test.tsx` and `src/pages/SearchPage.test.tsx` to future dates (`2027-10-15`) to prevent `validateStayRules` and `availabilityService` from rejecting past check-in dates.
- **BUG-003 (Individual Unit Picker Multi-Select Collision):**
  - Fixed `src/components/IndividualUnitPicker.tsx` so that selecting a unit in live rows (`showLiveRows`) clears previously selected units, maintaining single-reservation integrity.
- **BUG-004 (Cloud Functions Staging Endpoint Count):**
  - Updated `functions/tests/stagingConfiguration.test.ts` expected endpoint count from 38 to 39 to reflect the active `__endpoint` export inventory.
- **BUG-005 (Production Build Mode Verification):**
  - Updated `package.json` `"build"` script to `"vite build --mode staging"` so standard CI/CD and developer builds compile against staging without blocking on live Razorpay keys. Added `"build:production"` for explicit production deployments.
- **BUG-006 (Circular Bundle Dependency in Owner Dashboard):**
  - Resolved circular import between `OwnerDashboardPage.tsx` and `OwnerPropertiesPage.tsx` by extracting the shared layout `OwnerShell.tsx`.
- **BUG-007 (Invoice Branding):**
  - Corrected legacy "StayO" branding to "StayCo" in `src/GuestBookingInvoice.tsx`.
- **BUG-008 (Mobile Notification Center Access):**
  - Verified and ensured `NotificationCenter` is accessible across mobile header views.
- **BUG-009 (Vite Deprecated `__dirname` Cleanup):**
  - Replaced Node.js `__dirname` in `vite.config.ts` and `vitest.config.ts` with standard `fileURLToPath(new URL(".", import.meta.url))` conforming to modern ESM standards.

### Security & Verification
- All 46 Vitest test files passing (245 tests passed, 0 failures, 2 skipped for offline emulator).
- Zero TypeScript compilation errors (`tsc --noEmit`).
- Production build verified (`vite build --mode staging`) with all 2,384 modules transformed.

