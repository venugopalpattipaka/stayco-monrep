# StayCo – Tax Invoice Non-Regression Report

**Protected Files:** [`GuestBookingInvoice.tsx`](file:///c:/Users/lgane/stayco-monrep/src/GuestBookingInvoice.tsx), [`GuestBookingInvoice.test.tsx`](file:///c:/Users/lgane/stayco-monrep/src/GuestBookingInvoice.test.tsx), `loadAuthorizedBookingInvoice` in [`individualBookingApi.ts`](file:///c:/Users/lgane/stayco-monrep/functions/src/individualBookingApi.ts)

## Non-Regression Verification

1. **Zero Modifications During This Task**
   - [`GuestBookingInvoice.tsx`](file:///c:/Users/lgane/stayco-monrep/src/GuestBookingInvoice.tsx) and [`GuestBookingInvoice.test.tsx`](file:///c:/Users/lgane/stayco-monrep/src/GuestBookingInvoice.test.tsx) retain existing working-tree Tax Invoice implementation from the prior task and were NOT edited or altered during this Booking Details redesign.
   - `loadAuthorizedBookingInvoice` (`getInvoice`) in [`individualBookingApi.ts`](file:///c:/Users/lgane/stayco-monrep/functions/src/individualBookingApi.ts) remained completely intact.

2. **Tax Invoice Navigation Preserved**
   - The Top Action Bar (`Tax Invoice`) links directly to `/booking-invoice?bookingId=${booking.id}` whenever `isInvoiceAvailable` is true (rendered once, without duplication).
   - Confirmed by `BookingDetailsPage.test.ts` assertion: `expect(taxLinks).toHaveLength(1)` and `taxLinks[0].getAttribute("href") === "/booking-invoice?bookingId=legacy-booking"`.

3. **Automated Test Suites Executed After Final Edits**
   - `src/GuestBookingInvoice.test.tsx`: **9 / 9 passed**
   - `functions/tests/invoice.test.ts`: **3 / 3 passed**
   - `functions/tests/bookingDetails.test.ts`: **3 / 3 passed** (including verification that `loadAuthorizedBookingDetails` never writes `invoices/{bookingId}`)
