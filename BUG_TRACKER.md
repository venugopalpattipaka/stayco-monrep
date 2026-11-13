# StayCo – Technical Bug Tracker & Remediation Log

**Audit Date:** 2026-11-12  
**Status:** Baseline Established  

---

## Defect Summary Matrix

| ID | Title | Severity | Affected Area / Files | Root Cause | Proposed Solution | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **BUG-001** | Admin Operations Vitest Mock Missing `firebaseAuth` | High | `src/pages/AdminOperationsPages.test.ts`, `src/services/operationsService.ts` | Test mocked `@/lib/firebase` with only `firebaseFunctions`, but `operationsService.ts` calls `ensureAdminAuth()` which accesses `firebaseAuth`. | Add `firebaseAuth` mock to test fixture with `currentUser` and `onAuthStateChanged`. | Open |
| **BUG-002** | SearchBar and SearchPage Hardcoded Past Date Regressions | High | `src/components/SearchBar.tsx`, `src/pages/SearchPage.tsx`, `src/components/SearchBar.test.tsx`, `src/pages/SearchPage.test.tsx` | Tests used hardcoded date `2026-10-15`. Since system date is `2026-11-12`, the date is in the past; `SearchBar.tsx` silently discarded the input via `value >= today ? value : ""` check. | Update tests to dynamic or forward dates relative to today; allow SearchBar to preserve user input while displaying clear validation feedback. | Open |
| **BUG-003** | Individual Unit Picker Live Row Selection Collision | High | `src/components/IndividualUnitPicker.tsx`, `src/components/IndividualUnitPicker.test.tsx` | In live unit mode (`showLiveRows`), selecting a new unit merged into `selectedQuantities` instead of replacing previous live unit selection. | In `onChange` handler for quantity, if `showLiveRows` is true, replace selection with `{ [unit.selectionKey]: quantity }`. | Open |
| **BUG-004** | Cloud Function Endpoint Count Mismatch in Staging Test | Medium | `functions/tests/stagingConfiguration.test.ts`, `functions/src/index.ts` | Test hardcoded `expect(count).toBe(38)`, but 39 Cloud Function endpoints are currently exported in `functions/src/index.ts`. | Update test assertion to match the actual 39 verified endpoint functions. | Open |
| **BUG-005** | Production Build Failure with Test Razorpay Key | High | `vite.config.ts`, `package.json` | `pnpm build` invokes `vite build` which defaults to mode `production`. `vite.config.ts` enforces `rzp_live_*` regex for production, but `.env` has staging key `rzp_test_...`. | Align `build` script or support staging fallback mode so production checks trigger strictly when targeting production releases. | Open |
| **BUG-006** | Ineffective Dynamic Imports & Bundle Bloat in `main.tsx` | Medium | `src/main.tsx`, `src/router.tsx`, `src/pages/OwnerDashboardPage.tsx`, `src/HostReports.tsx` | `main.tsx` statically imported `GuestBookingInvoice` and `HostReports`, which statically imported `OwnerDashboardPage` via `OwnerShell`, defeating Vite code-splitting. | Move `OwnerShell` to dedicated layout component; route `/booking-invoice` through React Router in `router.tsx`; let `main.tsx` mount `<App />` cleanly. | Open |
| **BUG-007** | Floating MobileNavigation Component Unmounted | Medium | `src/components/MobileNavigation.tsx`, `src/layouts/AppLayout.tsx` | `MobileNavigation.tsx` was implemented with mobile bottom bar design but was never included in `AppLayout.tsx`. | Evaluate and mount modern mobile bottom nav or consolidate into responsive header drawer. | Open |
| **BUG-008** | NotificationCenter Inaccessible on Mobile Screens | Medium | `src/components/Header.tsx` | `<NotificationCenter />` was rendered only inside the desktop navigation wrapper (`hidden lg:flex`), preventing mobile guests and hosts from accessing notifications. | Add `NotificationCenter` into mobile header bar next to hamburger button. | Open |
| **BUG-009** | Deprecated `__dirname` Usage in Vite 8 Configs | Low | `vite.config.ts`, `vitest.config.ts` | Node `__dirname` is flagged by Vite 8 with deprecation warning: "Use `import.meta.dirname` instead". | Replace `__dirname` with `import.meta.dirname` or standard Node URL path resolution. | Open |
| **BUG-010** | Missing Client-Side Query Deduplication and Caching | Medium | `src/services/propertyService.ts`, `src/services/ownerService.ts`, etc. | Direct component `useEffect` calls cause redundant network roundtrips to Firestore on every re-render and tab refocus. | Establish TanStack React Query hooks with 5-minute stale times for catalog and property data. | Open |

---

## Detailed Bug Analysis

### BUG-001: Vitest Mock Missing `firebaseAuth`
- **Location:** `src/pages/AdminOperationsPages.test.ts:16`
- **Error:** `[vitest] No "firebaseAuth" export is defined on the "@/lib/firebase" mock.`
- **Cause:** `src/pages/AdminOperationsPages.tsx` calls `callAdminWorkspace()` in `src/services/operationsService.ts`. Lines 17-23 of `operationsService.ts` verify auth status via `ensureAdminAuth()`, which reads `firebaseAuth`. The test mock defined:
  ```ts
  vi.mock("@/lib/firebase", () => ({ firebaseFunctions: {} }));
  ```
- **Fix:** Update the mock in `src/pages/AdminOperationsPages.test.ts`:
  ```ts
  vi.mock("@/lib/firebase", () => ({
    firebaseFunctions: {},
    firebaseAuth: {
      currentUser: { uid: "admin-1", getIdToken: vi.fn().mockResolvedValue("test-token") },
      onAuthStateChanged: (_auth: any, cb: any) => { cb({ uid: "admin-1" }); return () => {}; },
    },
  }));
  ```

### BUG-002: Hardcoded Date Regressions in Search Tests & SearchBar
- **Location:** `src/components/SearchBar.test.tsx`, `src/pages/SearchPage.test.tsx`
- **Error:** `AssertionError: expected null to be '2026-10-15'`
- **Cause:** Tests specified `checkIn=2026-10-15`. When the system clock reached November 2026 (`2026-11-12`), `SearchBar.tsx` discarded the date because `2026-10-15 < today`.
- **Fix:** In tests, compute forward dates relative to today (e.g. `today + 5 days`). In `SearchBar.tsx`, retain input value and provide accessible validation text rather than destructive clearing.

### BUG-003: Live Individual Unit Multi-Select Collision
- **Location:** `src/components/IndividualUnitPicker.tsx:661-666`
- **Error:** When user selected Unit B, Unit A retained quantity `1` instead of updating to `0`.
- **Cause:** In live inventory v2 mode, reservations are atomic to a single unit. In preview mode, guests can select multiple unit types. The `onChange` handler did not distinguish `showLiveRows` from preview mode.
- **Fix:**
  ```ts
  setSelectedQuantities((current) => {
    if (showLiveRows) {
      return quantity > 0 ? { [unit.selectionKey]: quantity } : {};
    }
    const next = { ...current };
    if (quantity > 0) next[unit.selectionKey] = quantity;
    else delete next[unit.selectionKey];
    return next;
  });
  ```

### BUG-004: Staging Configuration Function Endpoint Count
- **Location:** `functions/tests/stagingConfiguration.test.ts:52`
- **Error:** `AssertionError: expected 39 to be 38`
- **Cause:** New Cloud Function endpoints (`sendAdminTestEmail`, `serviceCities`, etc.) were deployed to `functions/src/index.ts`, bringing total exported endpoints with `__endpoint` metadata to 39. The test had a hardcoded literal `38`.
- **Fix:** Update assertion to `expect(count).toBe(39);`.

