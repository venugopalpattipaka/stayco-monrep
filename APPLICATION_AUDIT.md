# StayCo – Comprehensive Application Architecture & Technical Audit

**Date:** 2026-11-12  
**Role:** Senior Full-Stack Architect, React Developer, Firebase Backend Engineer, UI/UX Designer, Performance & Security Engineer  
**Project:** StayCo – Private Stay / Property Booking Marketplace  
**Repository:** `c:\Users\lgane\stayco-web`  

---

## 1. Executive Summary & Architecture Overview

StayCo is an enterprise-grade private stay and boutique vacation rental marketplace designed for curated Indian hospitality experiences (villas, farmstays, heritage estates). The platform supports three primary user personas:
1. **Guests (Customers):** Discovery, multi-parameter search, instant and request-based reservations, multi-unit combinations, secure Razorpay checkout, booking management, reviews, and wishlist.
2. **Hosts (Property Owners):** Multi-step property onboarding, inventory v1 & v2 unit management, dynamic pricing, availability calendar blocks, booking approvals, earnings, and payout tracking.
3. **Staff & Platform Administrators:** Fine-grained role-based access control (RBAC) across 8+ specialized roles, property submission review workflows, financial reconciliation, refunds, dispute management, mail template customization, service cities, and system health monitoring.

### Current Technology Stack
- **Frontend Core:** React 19.0.0, TypeScript 5.7.0, Vite 8.3.3, Tailwind CSS v4.0.0 with `@tailwindcss/vite`.
- **Routing:** React Router 7.18.3 (`createBrowserRouter` with route-level code splitting).
- **Backend & Database:** Firebase Auth, Cloud Firestore (with comprehensive security rules), Firebase Storage, Firebase Cloud Functions 2nd Generation (Node.js 22, TypeScript 5.7, 39 deployed callable and background trigger endpoints).
- **Cloud Infrastructure & Media:** Cloudflare R2 Media Gateway with S3-compatible pre-signed upload workers.
- **Payment Processing:** Razorpay Orders, webhooks, signature verification, and automated refund workflows.
- **Testing & Quality Assurance:** Vitest 4.1.11, React Testing Library 16.3.3, Playwright 1.63.0, `@axe-core/playwright` accessibility testing.

---

## 2. Directory & Module Decomposition

```
stayco-web/
├── .env                       # Staging and emulator configurations
├── firestore.rules            # Granular RBAC and data validation rules
├── storage.rules              # Media gateway and asset access rules
├── vite.config.ts             # Vite 8 config with Tailwind v4 and environment checks
├── vitest.config.ts           # Unit test configuration
├── functions/                 # Firebase Cloud Functions (2nd Gen)
│   ├── src/
│   │   ├── index.ts           # 39 Cloud Function exports & entrypoint
│   │   ├── adminWorkspace.ts  # Back-office operations & metrics
│   │   ├── checkIn.ts         # Digital check-in codes & verification
│   │   ├── coupons.ts         # Promo code validation & discounts
│   │   ├── individualBooking.ts # Inventory v2 atomic transactions
│   │   ├── inventoryService.ts# Host calendar & block management
│   │   ├── mediaGateway.ts    # R2 / Storage upload coordination
│   │   ├── payouts.ts         # Host payout calculations
│   │   ├── serviceCities.ts   # Curated destination taxonomy
│   │   ├── workflowEmails.ts  # Transactional lifecycle notifications
│   │   └── domain/            # Contracts, Zod schemas, unit details
├── src/
│   ├── App.tsx                # App entrypoint with ErrorBoundary & AuthProvider
│   ├── router.tsx             # Centralized route tree with 40+ routes
│   ├── index.css              # Global styles, typography & Tailwind v4 theme
│   ├── components/            # 25+ Reusable UI widgets and dialogs
│   ├── data/                  # Static taxonomies, site content & fallback data
│   ├── features/              # Feature modules: auth, discovery, home, owner, wishlist
│   ├── hooks/                 # Custom React hooks (search, navigation)
│   ├── layouts/               # AppLayout (public) & AdminLayout (back-office)
│   ├── lib/                   # Firebase initialization, roles & permissions
│   ├── pages/                 # 30+ Page components
│   ├── services/              # Domain API repositories and Firestore services
│   ├── types/                 # TypeScript interfaces and Firestore schema types
│   └── utils/                 # Formatting, date calculations, capacity validation
```

---

## 3. Module-by-Module Technical Audit

### 3.1 Customer & Discovery Module
- **Public Search & Filters:** `src/components/SearchBar.tsx`, `src/features/discovery/components/SearchFiltersPanel.tsx`, `src/hooks/usePropertySearch.ts`.
  - Supports destination matching, date ranges with Indian timezone formatting (`Asia/Kolkata`), guest breakdown (adults, children, infants), price filters, and stay types.
  - *Identified Flaw:* In `SearchBar.tsx`, dates earlier than the local current date are stripped silently during user typing instead of providing clear validation messages. Hardcoded dates in tests caused regressions when the calendar date progressed past October 2026.
- **Property Details & Unit Selection:** `src/pages/PropertyPage.tsx`, `src/components/IndividualUnitPicker.tsx`.
  - Supports both entire-home properties (legacy inventory v1) and multi-unit boutique hotels/resorts (inventory v2).
  - Displays interactive Leaflet maps, photo galleries, house rules, reviews, and similar stays.
  - *Identified Flaw:* In `IndividualUnitPicker.tsx`, selecting a live individual unit did not properly clear previously selected units in live mode, causing multi-selection state collision.
- **Wishlist:** `src/features/wishlist/WishlistButton.tsx`, `src/services/wishlistService.ts`.
  - Backed by Firestore `/wishlists/{id}` scoped by `userId`. Unauthenticated clicks save state into session storage and resume post-login via `WishlistIntentHandler`.
- **Authentication:** `src/features/auth/AuthProvider.tsx`, `src/services/authService.ts`.
  - Supports Email/Password, Google OAuth, and Phone OTP (scaffolded).
  - Custom claims and Firestore `/users/{uid}` synchronize roles (`guest`, `owner`, staff roles) and profile completion.

### 3.2 Booking & Payment Module
- **Checkout Flow:** `src/pages/CheckoutPage.tsx`, `src/services/bookingService.ts`, `src/services/individualBookingService.ts`.
  - Server-side inventory holds: prevents concurrent double-booking via atomic Firestore transactions (`bookingHolds`, `unitInventoryDays`).
  - Supports coupon application with real-time discount calculation (`couponCommand`).
  - Integrates Razorpay checkout modal via `loadRazorpay` script injection.
  - Verifies payment server-side via `verifyBookingPayment` and background `razorpayWebhook` with HMAC SHA-256 signature verification.
- **Booking Result & Details:** `src/pages/BookingResultPage.tsx`, `src/pages/BookingDetailsPage.tsx`, `src/GuestBookingInvoice.tsx`.
  - Displays check-in codes, property host details, price breakdowns, and printable PDF invoices.

### 3.3 Host & Owner Module
- **Onboarding & Listing Creation:** `src/pages/OwnerOnboardingPage.tsx`, `src/pages/OwnerPropertyEditorPage.tsx`, `src/features/owner/OwnerPropertyForm.tsx`.
  - Multi-step draft management with auto-save to Firestore `/properties/{id}`.
  - Image uploads via Cloudflare R2 presigned URLs or Firebase Storage.
  - Location selection with coordinate geocoding via Leaflet map picker (`HostLocationPicker.tsx`).
- **Host Workspace:** `src/pages/OwnerDashboardPage.tsx`, `src/pages/OwnerPropertiesPage.tsx`, `src/pages/OwnerCalendarPage.tsx`, `src/pages/OwnerBookingsPage.tsx`, `src/pages/OwnerEarningsPage.tsx`, `src/HostReports.tsx`.
  - Complete operations dashboard with revenue metrics, pending booking approvals, availability blocking, and CSV report export.

### 3.4 Platform Administration Module
- **Admin Layout & Navigation:** `src/layouts/AdminLayout.tsx`, `src/lib/adminNavigation.ts`, `src/lib/roles.ts`.
  - Strict RBAC with permissions: `properties.read`, `properties.review`, `bookings.read`, `payments.read`, `refunds.initiate`, `payouts.manage`, `staff.manage`, `roles.manage`, `support.manage`, `reports.export`, `system.emergency_control`.
- **Admin Operations Pages:** `src/pages/AdminOperationsPages.tsx` (1,220+ lines).
  - Centralized operations console handling bookings drilldown, payments, manual refunds, host payouts, reconciliation, customer support cases, system audit logs, and background job health checks.

---

## 4. Frontend Architecture Gap Analysis & Target State

The prompt requires adopting the standard enterprise React architecture:

| Responsibility | Current Implementation | Target Package & Architecture | Status |
| :--- | :--- | :--- | :--- |
| **Client Global State** | Ad-hoc React state & prop drilling | **Zustand** (`zustand`): Domain stores for UI state, search filters, temporary booking selections, modals | To Install & Wire |
| **Server State & Caching** | Direct `useEffect` + async service calls | **TanStack React Query** (`@tanstack/react-query`): Shared QueryClient, query keys, automatic deduplication, caching | To Install & Wire |
| **HTTP Client** | Raw `fetch` & `httpsCallable` | **Axios** (`axios`): Centralized instance with interceptors, Auth token injection, timeout, normalized API errors | To Install & Wire |
| **Icons** | Custom inline SVG in `icons.tsx` | **Lucide React** (`lucide-react`): Consistent stroke width (2px), accessible icon buttons | To Install & Wire |
| **Form Management** | Manual `useState` in forms | **React Hook Form** (`react-hook-form` + `@hookform/resolvers`): Fast rendering, Zod validation | To Install & Wire |
| **Validation** | Centralized Zod schemas | **Zod** (`zod: ^4.5.4`): Reused across forms, API requests, and backend | Verified Present |
| **UI Utilities** | Manual Tailwind classes | `clsx`, `tailwind-merge` (`cn` helper), `sonner` toasts, `date-fns` | To Install & Wire |

---

## 5. Security & Stability Assessment

1. **Firestore Security Rules:**
   - Outstanding lockdown: Users cannot modify their own `role`, `status`, or verification flags.
   - Financial collections (`payments`, `unitRefunds`, `inventoryAllocations`, `auditLogs`) are strictly server-only (`allow write: if false;`).
   - Availability and booking creation are strictly transactional.
2. **Storage Rules:**
   - File size restricted (<10MB for properties, <5MB for user uploads).
   - Content-type restricted strictly to `image/(jpeg|png|webp)`.
3. **Cloud Functions Security:**
   - Production secrets (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `R2_*`) are strictly bound only to relevant functions using `defineSecret`.
   - Webhook endpoint validates HMAC SHA-256 signatures before updating payment state.
4. **Environment Safety:**
   - Vite config verifies that production builds never run with test Razorpay keys, preventing accidental live deployment of dummy credentials.

---

## 6. Audit Sign-off

The existing architecture is sound, secure, and thoughtfully designed. The required modernization involves installing the missing required libraries (Zustand, React Query, Axios, Lucide React, React Hook Form), fixing the identified unit test and build issues, establishing reusable UI primitives (skeleton loaders, toast feedback, responsive layouts), and optimizing code splitting to bring bundle sizes well below production thresholds.

