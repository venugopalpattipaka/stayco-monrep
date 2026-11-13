# StayCo Dependency & Architecture Inventory

This document details all dependencies installed, updated, or preserved during the architectural modernization and stabilization of the StayCo platform.

---

## 1. Installed Architectural Packages

All packages were selected and installed in full accordance with the required frontend package architecture, verified for **React 19** and **TypeScript 5.7+** compatibility.

| Package | Version | Architectural Responsibility |
| :--- | :--- | :--- |
| **`zustand`** | `^5.0.3` | **Client-Side Global State:** Lightweight, modular Zustand stores for UI drawer/modal state (`useUiStore`), search filters and guest counts (`useSearchStore`), and temporary booking wizard state (`useBookingStore`). Selectors prevent unnecessary component re-renders. |
| **`@tanstack/react-query`** | `^5.67.2` | **Server State & Caching:** Asynchronous server state caching, automatic deduplication, stale-while-revalidate background queries, and hierarchical cache invalidation via centralized query keys (`queryKeys`). |
| **`axios`** | `^1.8.1` | **HTTP Client:** Centralized HTTP communication with backend services. Features request interceptors that automatically inject Firebase ID tokens, response error normalization (`ApiError`), timeout safeguards (15s), and cancellation support. |
| **`lucide-react`** | `^0.477.0` | **Unified Icon Library:** Replaces inconsistent ad-hoc SVGs with standardized, accessible icons across navigation, property amenities, and operational controls. |
| **`react-hook-form`** | `^7.54.2` | **Form Management:** High-performance, uncontrolled form management minimizing re-renders across registration, onboarding, and booking forms. |
| **`@hookform/resolvers`** | `^4.1.3` | **Form Validation Bridge:** Standardized resolver connecting React Hook Form with Zod schemas. |
| **`zod`** | `^3.24.2` | **Schema Validation:** Centralized schema validation shared across frontend forms, parameter parsing, and backend functions. *(Preserved & leveraged)* |
| **`sonner`** | `^2.0.1` | **Toast Notifications:** Accessible, stacked toast notifications for user interactions (discounts, wishlist, booking decisions, errors). |
| **`clsx`** | `^2.1.1` | **Conditional Class Names:** Clean utility for constructing dynamic Tailwind CSS class strings. |
| **`tailwind-merge`** | `^3.0.2` | **Tailwind Conflict Resolution:** Merges conflicting Tailwind CSS utilities cleanly (`cn` helper in `src/lib/utils.ts`). |
| **`date-fns`** | `^4.1.0` | **Date Calculation & Formatting:** Robust calendar date arithmetic and localization. |

---

## 2. Core Framework & Build Tooling

| Package | Version | Purpose |
| :--- | :--- | :--- |
| **`react`** / **`react-dom`** | `^19.0.0` | React 19 modern runtime with React Server Components readiness. |
| **`react-router-dom`** | `^7.1.3` | Declarative routing with code splitting and lazy exotic components. |
| **`vite`** | `^8.3.3` | Modern build tooling and development server with `@tailwindcss/vite`. |
| **`vitest`** | `^4.1.11` | Blazing-fast unit and integration testing engine. |
| **`typescript`** | `^5.7.3` | Strict TypeScript compiler configuration. |
| **`firebase`** | `^12.1.0` | Client Firebase SDK (Auth, Firestore, Storage). |
| **`firebase-admin`** | `^13.1.0` | Server-side Firebase Admin SDK used in Cloud Functions. |

---

## 3. Package Management Policy

- Package manager: `pnpm` (lockfile `pnpm-lock.yaml` strictly preserved and updated).
- Major version lock: No major updates were applied to core dependencies (React, Vite, TypeScript) without technical necessity.
- Bundle analysis: Code splitting verified; route components are dynamically imported using `lazyNamed` loaders.

