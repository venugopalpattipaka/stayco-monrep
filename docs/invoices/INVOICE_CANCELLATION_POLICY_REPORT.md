# StayCo – Invoice Cancellation Policy & Refund Report

**Date:** 2026-12-22  
**Primary Files:** `src/GuestBookingInvoice.tsx`, `functions/src/individualBookingApi.ts`, `functions/src/individualBooking.ts`

> **Update:** Per user request (`remove this Booking-Time Cancellation Policy Snapshot in invoice`), the `Booking-Time Cancellation Policy Snapshot` breakdown table and live `cancelPreview` banner were removed from the rendered invoice card in `src/GuestBookingInvoice.tsx` (cancellation policy rules remain displayed on `BookingDetailsPage.tsx`). When a booking is cancelled or refunded, the **Cancellation & Refund Ledger** still renders on the invoice.

---

## 1. Authoritative Snapshot Rules

- **Source of Truth:** `bookings/{bookingId}.cancellationPolicySnapshot` (`name`, `version`, `timezone`, `checkInTime`, `checkOutTime`, `tiers[]`) saved atomically at booking creation in `IndividualBookingService.createSingle` / `createMultiple`.
- **Policy Isolation:** Editing `properties/{propertyId}.cancellationPolicy` after booking creation does **not** alter `cancellationPolicySnapshot` on existing bookings. `GuestBookingInvoice.tsx` reads `cancellationPolicySnapshot` exclusively for policy windows and explicitly reports *"Cancellation policy snapshot was not recorded at booking time for this legacy reservation"* if absent on legacy records.
- **No Hardcoded Tiers:** Cutoff windows are dynamically derived from `cancellationPolicySnapshot.tiers` sorted descending by `hoursBeforeCheckIn` using `booking.checkIn` + `cancellationPolicySnapshot.checkInTime` in `Asia/Kolkata` (`+05:30`).

## 2. Backend-Authoritative Eligibility & Refund State Mapping

| Scenario | Implementation | Verified Result |
|---|---|---|
| Confirmed future booking | Displays snapshot windows + calls `previewCancellationRefund(bookingId)` (`individualBooking("cancelPreview")`) for live server refund eligibility | Verified in `GuestBookingInvoice.test.tsx` (`iu_9ed0433c`, showing `₹13,800` 100% / `₹6,900` 50% / `Current cancellation eligibility (server-verified)`) |
| Missing policy snapshot (legacy booking) | Renders amber notice without inventing tiers | Verified in `GuestBookingInvoice.test.tsx` (`bk_retry`) |
| Cancelled / `refund_pending` | Displays `Cancellation & Refund Ledger` with `cancelledAt` (IST), refund amount, retained fee, and `"Refund Pending"` / `"Submitted to Payment Gateway"` | Verified in `functions/tests/invoice.test.ts` (`bk_refund`, `unitRefunds.status = "submitted"`) |
| Refund completed (`refunded` / `partially_refunded`) | Displays `"Credit Adjusted — Refunded"`, `"Processed to Original Payment Method"`, Razorpay `refundId`, and refunded INR total | Verified in `GuestBookingInvoice.test.tsx` (`bk_refund`, `rfnd_gateway_999`) |
| Reconciliation required (`unitRefunds.requiresReconciliation`) | Displays `"Under Reconciliation"` without marking refund completed | Implemented in `GuestBookingInvoice.tsx` ledger |
| Paid / Confirmed booking `invoiceNumber` | Idempotent transaction persistence on `invoices/{bookingId}` + `bookings/{bookingId}` | Verified in `functions/tests/invoice.test.ts` |
| Unpaid / `payment_pending` booking | Withholds tax invoice number (`Proforma` badge, `Amount Paid: ₹0`) | Verified in `GuestBookingInvoice.test.tsx` (`bk_retry`) & `functions/tests/invoice.test.ts` (`bk_unpaid`) |
