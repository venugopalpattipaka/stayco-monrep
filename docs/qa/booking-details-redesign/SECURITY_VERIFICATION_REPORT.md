# StayCo – Booking Details Security Verification Report

**Files Verified:** [`individualBookingApi.ts`](file:///c:/Users/lgane/stayco-monrep/functions/src/individualBookingApi.ts), [`bookingDetails.test.ts`](file:///c:/Users/lgane/stayco-monrep/functions/tests/bookingDetails.test.ts), [`BookingDetailsPage.tsx`](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx), [`BookingDetailsPage.test.ts`](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.test.ts)

## Security & Authorization Checks

1. **Backend Ownership & Authentication Enforcement**
   - `loadAuthorizedBookingDetails` validates `bookingId` with `documentIdSchema`, rejects empty/unauthenticated callers (`unauthenticated`), rejects non-owner/non-guest/non-staff callers (`permission-denied`), and rejects nonexistent IDs (`not-found`).
   - Verified directly in `functions/tests/bookingDetails.test.ts` (3/3 passed).

2. **Least-Privilege Field Filtering**
   - `loadAuthorizedBookingDetails` explicitly constructs response objects without `commissionPercent`, `commissionAmount`, `hostNetAmount`, Razorpay webhook secrets/signatures, or `bookingCheckInCodes`.
   - Tax invoice records (`invoices/{bookingId}`) remain untouched on `getBookingDetails` calls (`expect(store.has("invoices/bk_full")).toBe(false)`).

3. **Secret Access PIN Protection**
   - Check-in PINs are read strictly from `bookingCheckInCodes/{id}` only when `booking.status === "confirmed"` and `booking.guestId === user.uid`, and wrapped in `.booking-print-hide` so credentials cannot be exported in Reservation PDFs or printouts.
   - Verified in `BookingDetailsPage.test.ts` (`expect(pinEl.closest(".booking-print-hide")).toBeTruthy()`).

4. **Frontend Guard & Error Handling**
   - Unauthenticated access redirects to `/login?redirect=...`.
   - Missing or unauthorized bookings render `ErrorState` cleanly without exposing booking fields.
