# 7. Bathroom Filter Consistency Report

- **Status:** FIXED
- **Client Issue:** Selecting 3 bathrooms in Search showed a property that only had 2 bathrooms on the Property Details page.
- **Root Cause:**
  1. `filters.bathrooms` was completely missing from `matches()` in `src/services/propertyService.ts`.
  2. `functions/src/individualBookingApi.ts` (`search` action) did not filter available bookable units by `minBathrooms` (or `minBedrooms`), so a multi-unit property where only a 2-bathroom unit was available for the selected dates still appeared for a 3+ bathroom search.
- **Files Inspected:** `src/features/discovery/components/SearchFiltersPanel.tsx`, `src/utils/searchParams.ts`, `src/services/propertyService.ts`, `src/services/individualBookingService.ts`, `functions/src/individualBookingApi.ts`.
- **Files Modified:**
  - `src/services/propertyService.ts` (`matchesSearchFilters` enforces `filters.bathrooms` per bookable unit when `property.units` exist — never summing separate units' bathrooms — or property-level `bathrooms` for entire-stay properties)
  - `src/services/individualBookingService.ts` (passes `minBathrooms` & `minBedrooms` to `individualBooking("search")`)
  - `functions/src/individualBookingApi.ts` (filters available bookable units by `unit.bathrooms ?? type.bathrooms ?? property.bathrooms >= minBathrooms` for the selected dates)
- **Tests Added & Executed:**
  - `src/services/clientIssuesRegression.test.tsx` (1/2/3/4 bathrooms, excludes 2-bath for 3+ filter, multi-unit two 2-bath cottages NOT summed to 4, mixed units with 3-bath unit matches 3+, combined price + Farmstay + guest + bathroom filter) — PASS.
- **Remaining Risks:** Deploy updated `individualBooking` function to staging/production for live date-specific unit-level bathroom filtering.
