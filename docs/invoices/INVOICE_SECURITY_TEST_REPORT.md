# StayCo – Invoice Security & Authorization Verification Report

**Date:** 2026-12-22  
**Primary Controls:** `firestore.rules`, `functions/src/individualBookingApi.ts`, `src/GuestBookingInvoice.tsx`

---

## 1. Security Controls Implemented

1. **Unauthenticated Access Prevention:**
   - Backend (`loadAuthorizedBookingInvoice`): throws `HttpsError("unauthenticated")` if `!actor.uid`.
   - Frontend (`GuestBookingInvoice.tsx`): redirects `!user` (after `authLoading` settles) to `/login?redirect=...`.
2. **Cross-Guest / Unauthorized Access Isolation:**
   - Backend enforces `booking.guestId === actor.uid || booking.ownerId === actor.uid || STAFF_INVOICE_ROLES.has(actor.role)` and throws `HttpsError("permission-denied")` otherwise.
   - Frontend fallback client check verifies ownership/staff role before displaying any booking document and renders `"Access Restricted"` without leaking booking fields on `permission-denied`.
3. **Sensitive Data & Secret Exclusion:**
   - `loadAuthorizedBookingInvoice` explicitly strips host commission fields (`commissionPercent`, `commissionAmount`, `hostNetAmount`), `requestFingerprint`, Razorpay secrets/signatures, and door access codes (`bookingCheckInCodes`).
   - `unitRefunds/{bookingId}` remains locked (`allow read, write: if false`) in `firestore.rules`, surfaced only through the authorized `getInvoice` callable without raw provider error internals (`lastError`).
4. **PDF / Print Authorization:**
   - Print and PDF actions operate strictly on already-authorized in-memory invoice state for the verified session and re-share only the booking URL (`?bookingId=...`), which enforces the same auth/ownership gate on load.

## 2. Security Tests Executed

| Test Case | Test Suite | Outcome |
|---|---|---|
| Unauthenticated redirect on `/booking-invoice` | `src/GuestBookingInvoice.test.tsx` | **PASS** |
| Missing `bookingId` never shows fake/sample booking | `src/GuestBookingInvoice.test.tsx` | **PASS** |
| Cross-guest `permission-denied` blocks UI & hides `TAX INVOICE` | `src/GuestBookingInvoice.test.tsx` | **PASS** |
| Backend rejects empty UID (`unauthenticated`), other guest (`permission-denied`), missing ID (`not-found`) | `functions/tests/invoice.test.ts` | **PASS** |
| Backend excludes `commissionAmount` and `hostNetAmount` from returned invoice payload | `functions/tests/invoice.test.ts` | **PASS** |
| Firestore Rules integration (`src/services/firestore.rules.test.ts`, `storageRules.test.ts`) | Vitest suite (requires live Firestore/Storage emulator) | **SKIPPED (17 + 10 skipped — emulator not running)** |
