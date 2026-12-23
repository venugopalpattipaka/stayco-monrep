# StayCo – Booking Details Design Report

**Route:** `/booking/:bookingId`  
**Component:** [`BookingDetailsPage.tsx`](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx)  
**Authoritative Endpoint:** `individualBooking("getBookingDetails", { bookingId })` in [`individualBookingApi.ts`](file:///c:/Users/lgane/stayco-monrep/functions/src/individualBookingApi.ts)

## Implemented Architecture & Visual Hierarchy

1. **Top Action Bar (`.booking-print-hide`)**
   - `All bookings` back navigation (`/account/bookings` for guests, `/host/bookings` for hosts).
   - Separate **`Tax Invoice`** link (`/booking-invoice?bookingId=...`) preserved untouched.
   - **`Print`** button printing the full Reservation Confirmation document.
   - **`Download Reservation PDF`** button setting document filename title `StayCo-Reservation-<bookingReference>` for Save-as-PDF exports without touching invoice numbers.
   - **`Cancel Booking`** button rendered strictly when `status === "confirmed"`.

2. **Reservation Confirmation Hero (`<div>` container, print-safe)**
   - Replaced the former `<header>` element with `<div className="booking-confirmation-hero">` because `@media print` in [`index.css`](file:///c:/Users/lgane/stayco-monrep/src/index.css) globally hides `<header>` navigation elements.
   - Displays status badge, booking reference, booking mode (`Instant booking` / `Host-approved booking`), confirmation/booking timestamps in `Asia/Kolkata (IST)`, property & unit summary.
   - Private Check-in PIN (`bookingCheckInCodes`) is rendered ONLY to the authenticated guest when `confirmed` inside a `.booking-print-hide` card so credentials never leak into printouts or PDFs.

3. **Two-Column Desktop / Stacked Mobile Body**
   - **Left Column:** Property overview (type badge, full street/city/state/postcode/country address, amenities up to 12, `View property`), Stay & Check-in/Check-out grid (`Asia/Kolkata` timezone + arrival/departure badges + night/unit/guest summary), Guest & Reservation details (mobile, email, billing address if collected, promo code, special requests), Backend-Verified Payment Details, Detailed Cancellation & Refund Policy, Arrival/Departure Instructions & House Rules, Chronological Activity Timeline, and Separated Property Contact & StayCo Support cards (no `BookingChatDrawer` or Message Host added).
   - **Right Column (Sticky Summary):** Dynamic Price Summary (Accommodation, `Extra guest charges` if `> 0`, `Cleaning charges` if `> 0`, `Service fee` if `> 0`, canonical add-ons, Discounts, GST row directly above `Total amount`), Paid/Pending/Refunded ledger box, and quick cancellation eligibility summary (action buttons kept single-instance in the Top Action Bar to avoid repetition).
