# 2. Farmstay ₹20,000 Price Search Report

- **Status:** FIXED
- **Client Issue:** A Farmstay priced at ₹20,000 did not appear when searching with a price range above ₹15,000.
- **Root Cause:**
  1. `src/services/propertyService.ts` `matches()` checked `filters.types.includes(property.type)` case-sensitively and only checked `property.pricePerNight` (`basePrice`), ignoring individual unit rates (`property.units`) and weekend/dynamic rates.
  2. `firestorePropertyRepository.search()` fetched only `limit(24)` documents ordered by `publishedAt desc` before applying client filters, silently omitting matching properties beyond the first 24 docs.
  3. `functions/src/individualBookingApi.ts` (`search` action) did not evaluate `minPrice`/`maxPrice` against actual available bookable units for selected dates.
- **Files Inspected:** `src/features/discovery/components/SearchFiltersPanel.tsx`, `src/pages/SearchPage.tsx`, `src/hooks/usePropertySearch.ts`, `src/services/propertyService.ts`, `src/services/individualBookingService.ts`, `functions/src/individualBookingApi.ts`.
- **Files Modified:**
  - `src/services/propertyService.ts` (`matchesSearchFilters`, case-insensitive category match, unit-level & weekend dynamic price matching, `toProperty` fallback to min unit price when `basePrice === 0`, multi-page filtered fetch up to 6 pages / 300 docs so pagination never silently omits matching properties)
  - `src/services/individualBookingService.ts` (forwards `minPrice`/`maxPrice`)
  - `functions/src/individualBookingApi.ts` (filters available bookable units against `minPrice`/`maxPrice`)
- **Implementation Details:**
  - Confirmed no hardcoded ₹15,000 maximum exists in `SearchFiltersPanel.tsx` (`₹15k+` sets `minPrice: 15000, maxPrice: null`, and manual numeric inputs support any upper bound).
  - Real stored property/unit prices are never altered.
- **Tests Added & Executed:**
  - `src/services/clientIssuesRegression.test.tsx`: Farmstay ₹14,999, ₹15,000, ₹15,001, ₹20,000; ranges including/excluding ₹20,000; case-insensitive `"farmstay"`; multi-unit ₹20,000 Farmstay; weekend dynamic rate; combined filters — PASS.
- **Remaining Risks:** Live browser verification skipped per user instruction; deploy updated hosting + `individualBooking` function to staging to verify against live staging Farmstay records.
