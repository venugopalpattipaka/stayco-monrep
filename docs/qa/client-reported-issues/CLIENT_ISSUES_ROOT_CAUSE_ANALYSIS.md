# Client-Reported Issues — Root Cause Analysis

**Project:** StayCo (`C:\Users\lgane\stayco-monrep`)  
**Branch:** `stayco-019`  
**Date:** 2026-12-25  

---

## Summary Table

| # | Client Issue | Primary Root Cause(s) | Status |
|---|---|---|---|
| 1 | Property description accepts 1 char (`A`) | `OwnerOnboardingPage.tsx` only checked `trim()`, `SimplifiedHostOnboarding.tsx` & `AdminPropertyEditModal.tsx` had no min-length check, `validation.ts` used `min(30)`, backend `property_update`/`property_status` & `firestore.rules` had no 50-char enforcement. | FIXED |
| 2 | Farmstay ₹20,000 not appearing in search above ₹15,000 | `propertyService.ts` `matches()` used case-sensitive type check, ignored individual unit & weekend dynamic rates, and `firestorePropertyRepository.search()` fetched only `limit(24)` docs before client filtering (silently omitting matching properties beyond doc #24). | FIXED |
| 3 | Cover photo upload jumps page to top & disturbs order | (a) `AppLayout.tsx` scrolled to `top: 0` on every `location.search` change (`?application=<id>` on first photo); (b) `<input type="file" className="sr-only">` inside non-`relative` containers caused focus scroll-to-top; (c) `OwnerOnboardingPage.tsx` re-hydrated form state when `editingId` changed mid-upload; (d) `toProperty()` ignored `isCover: true` and always used index 0. | FIXED |
| 4 | Map Set Pin shows world range error `(-90..90, -180..180)` & lacks India validation | `HostLocationPicker.tsx` combined empty and out-of-range checks into one generic world-range error; no India polygon boundary check existed on frontend or backend. | FIXED |
| 5 | Profile email verification missing | `AccountProfilePage.tsx` rendered a disabled email input with no Verified/Not verified indicator, resend action, refresh sync, or email change flow; no trusted Admin Auth -> Firestore sync Cloud Function existed. | FIXED |
| 6 | Unavailable property (Dec 30–31) appears in search and throws raw `Inventory is no longer available. [409]` | `propertyService.ts` failed open on `listAvailableProperties` >30 IDs or 4s timeout; `usePropertySearch.ts` cached dated availability for 15s; `individualBookingApi.ts` didn't clear search cache on `create`; `CheckoutPage.tsx` surfaced raw `409` / `Inventory is no longer available` errors. | FIXED |
| 7 | 3-bathroom filter shows 2-bathroom property | `filters.bathrooms` was completely omitted from `matches()` in `src/services/propertyService.ts`, and `individualBooking("search")` did not filter available bookable units by `minBathrooms`. | FIXED |
