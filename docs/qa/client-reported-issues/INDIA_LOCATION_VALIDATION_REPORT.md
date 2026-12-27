# 4. India-Specific Map Pin Validation Report

- **Status:** FIXED
- **Client Issue:** Clicking "Set pin" without entering latitude/longitude showed `"Enter a latitude from -90 to 90 and longitude from -180 to 180."` instead of India-specific location validation.
- **Root Cause:** `src/components/HostLocationPicker.tsx` combined empty-field and world-range checks into one generic message and performed no India geographic boundary check on frontend or backend.
- **Files Inspected:** `src/components/HostLocationPicker.tsx`, `src/components/HostLocationPicker.test.tsx`, `src/services/ownerService.ts`, `src/pages/OwnerOnboardingPage.tsx`, `src/features/owner/OwnerPropertyForm.tsx`, `src/components/AdminPropertyEditModal.tsx`, `functions/src/index.ts`.
- **Files Modified:**
  - `functions/src/domain/indiaLocation.ts` (new shared multi-polygon India boundary validator covering Indian mainland + Andaman & Nicobar Islands + Lakshadweep Islands, excluding Pakistan, China/Tibet, Nepal, Bhutan, Bangladesh, Myanmar, Sri Lanka, and surrounding oceans; zero paid API dependencies)
  - `src/components/HostLocationPicker.tsx` (empty check -> `"Please select a property location in India before setting the map pin."`; format check; India polygon check on Set pin, map click, marker drag, and geolocation; Indian Nominatim address search `countrycodes=in` & reverse geocoding with graceful fallback)
  - `src/services/ownerService.ts`, `src/pages/OwnerOnboardingPage.tsx`, `src/features/owner/OwnerPropertyForm.tsx`, `src/components/AdminPropertyEditModal.tsx`, `functions/src/index.ts` (backend + frontend coordinate enforcement)
- **Boundary Dataset Source & Update Strategy:** Simplified sovereign territory polygons in `functions/src/domain/indiaLocation.ts` derived from Natural Earth / Survey of India reference coordinates, verified by unit tests against major Indian cities, islands, neighboring capitals, and oceans.
- **Tests Added & Executed:**
  - `src/components/HostLocationPicker.test.tsx` (4/4 PASS)
  - `src/services/clientIssuesRegression.test.tsx` (empty, partial, non-numeric, out-of-range, Hyderabad, Vijayawada, Mumbai, Delhi, Bengaluru, Chennai, Jaipur, Goa, Kochi, Kolkata, Port Blair, Great Nicobar, Kavaratti, Lahore, Karachi, Kathmandu, Thimphu, Dhaka, Colombo, Lhasa, Naypyidaw, Arabian Sea, Bay of Bengal, Indian Ocean, London) — PASS.
- **Remaining Risks:** None; polygons are self-contained and tested on both client and Cloud Functions.
