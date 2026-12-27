# 3. Cover Photo Upload — Page Position & Image Order Report

- **Status:** FIXED
- **Client Issue:** Adding a cover photo moved the page/image position to the top, while other images remained in their positions.
- **Root Cause:**
  1. `src/layouts/AppLayout.tsx` executed `window.scrollTo({ top: 0, behavior: "instant" })` on every `location.search` change — and uploading the first (cover) photo on `OwnerOnboardingPage.tsx` called `setSearchParams({ application: applicationId, ... })`, triggering an immediate jump to top.
  2. `<input type="file" className="sr-only" />` inside non-`relative` containers caused the browser to scroll the document to the top when focused on `.click()`.
  3. Changing `editingId` mid-upload re-triggered `useEffect([editingId, user])` in `OwnerOnboardingPage.tsx`, risking form state reset.
  4. `toProperty()` in `src/services/propertyService.ts` ignored `image.isCover` and always used array index 0.
- **Files Inspected:** `src/layouts/AppLayout.tsx`, `src/pages/OwnerOnboardingPage.tsx`, `src/features/owner/OwnerPropertyForm.tsx`, `src/services/propertyService.ts`.
- **Files Modified:**
  - `src/layouts/AppLayout.tsx` (scroll-to-top only on `location.pathname` change, not `location.search`)
  - `src/pages/OwnerOnboardingPage.tsx` (replaced `sr-only` with `hidden` on file inputs, added `skipHydrateApplicationIdRef` to prevent mid-upload form reset, preserved `window.scrollY`, added dedicated cover slot replace/remove and gallery reorder controls)
  - `src/features/owner/OwnerPropertyForm.tsx` (replaced `sr-only` with `hidden`, added dedicated "Upload/Replace cover photo" and "Add gallery photos" controls, preserved gallery image positions when changing cover, added gallery reorder buttons)
  - `src/services/propertyService.ts` (`toProperty()` places `isCover: true` first while keeping all gallery images in exact order)
- **Tests Added & Executed:**
  - `src/services/clientIssuesRegression.test.tsx` (`toProperty()` cover-first + stable gallery order) — PASS
  - `src/pages/OwnerOnboardingPage.test.ts` — PASS
- **Remaining Risks:** Live visual screenshot capture skipped per user instruction.
