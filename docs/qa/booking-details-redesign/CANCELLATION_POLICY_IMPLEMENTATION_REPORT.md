# StayCo – Cancellation Policy Implementation Report

**Component:** [`BookingDetailsPage.tsx`](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx)  
**Backend Preview & Execution:** `individualBooking("cancelPreview" / "cancel", { bookingId })` in [`individualBookingApi.ts`](file:///c:/Users/lgane/stayco-monrep/functions/src/individualBookingApi.ts)

## Key Guarantees Verified

1. **Snapshot Priority Over Live Property Edits**
   - `resolveCancellationTiers()` prioritizes `booking.cancellationPolicySnapshot` (`name`, `tiers`, `checkInTime`, `checkOutTime`) saved at booking creation/confirmation time.
   - When `cancellationPolicySnapshot` is missing on legacy bookings, the UI explicitly displays a banner disclosing that the booking-time snapshot was unavailable rather than masquerading live property edits as historical contract terms.

2. **Timezone-Safe Cutoff Calculation (`Asia/Kolkata`)**
   - Check-in cutoff timestamps are evaluated against `${booking.checkIn}T${checkInClock}:00+05:30` and formatted in `Asia/Kolkata` (`IST`), handling future dates and already-expired cutoffs accurately.

3. **Authoritative Backend Refund Quote (`cancelPreview`)**
   - For active `"confirmed"` bookings, [`BookingDetailsPage.tsx`](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx) invokes `individualCommand("cancelPreview", { bookingId })`, converting returned `refundAmount` (paise) into authoritative rupees (`effectiveCancelRefund`) and passing it directly to [`BookingCancellationModal.tsx`](file:///c:/Users/lgane/stayco-monrep/src/components/BookingCancellationModal.tsx).
   - Snapshot-tier calculation remains as offline/test fallback when functions are unavailable.

4. **Distinct Cancelled vs Refund Processing States**
   - When a booking is cancelled (`cancelled`, `cancelled_by_guest`, `refund_pending`, `refunded`) or a `unitRefunds` document exists, a dedicated **Cancellation & refund status** box renders:
     - Booking status (separate from refund status)
     - Refund status (`Refund completed`, `Submitted to payment gateway`, `Refund pending`, `Requires reconciliation`)
     - Cancelled timestamp (`cancelledAt` in IST)
     - Cancellation fee retained (`cancellationFee`), refund amount, refund gateway transaction ID (`refundId`), and cancellation reason.
