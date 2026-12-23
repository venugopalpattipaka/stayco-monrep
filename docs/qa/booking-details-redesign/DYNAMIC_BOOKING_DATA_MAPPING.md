# StayCo – Dynamic Booking Details Data Mapping

**Target Page:** `/booking/:bookingId` ([`BookingDetailsPage.tsx`](file:///c:/Users/lgane/stayco-monrep/src/pages/BookingDetailsPage.tsx))  
**Authoritative Backend Action:** `individualBooking("getBookingDetails", { bookingId })` implemented in [`loadAuthorizedBookingDetails`](file:///c:/Users/lgane/stayco-monrep/functions/src/individualBookingApi.ts)  
**Tax Invoice Preservation:** `/booking-invoice?bookingId=...` (`getInvoice`) remains completely separate and unmodified. `getBookingDetails` never mutates or generates an `invoiceNumber`.

## Field-by-Field Mapping

| UI Section | Field Displayed | Primary Source (Collection / Field) | Fallback Behaviour | Access & Privacy Guard |
|---|---|---|---|---|
| **Header** | Booking Status & Badge | `bookings/{id}.status` (normalized) | Unknown statuses formatted cleanly | Backend owner/guest/staff check |
| **Header** | Booking Reference | `bookings/{id}.bookingReference` | Falls back to `bookings/{id}` document ID | Authenticated booking owner/guest/staff |
| **Header** | Booking / Confirmation Timestamp | `bookings/{id}.confirmedAt` / `createdAt` (ISO via `serializeTimestampIso`) | Omitted if not yet set | Verified backend timestamp |
| **Header** | Check-in PIN | `bookingCheckInCodes/{id}.code` (direct Firestore lookup when `confirmed`) | Omitted when unavailable or non-confirmed | Strictly `guestId === actor.uid`; `.booking-print-hide` prevents Print/PDF exposure |
| **Property Info** | Property Name & Type | `properties/{propertyId}.title \| name`, `propertyType \| type \| category` | `bookings/{id}.propertyName` if property unavailable | Never falls back to `"StayCo booking"` when property exists |
| **Property Info** | Booked Units & Quantity | `bookings/{id}.unitSelections[]` / `unitName`, `quantity` | Single legacy unit row from `unitName`/`quantity` | Authoritative booking record |
| **Property Info** | Full Address & Coordinates | `properties.{address, addressDetails, city, state, postcode, country, latitude, longitude, googleMapsLink}` | `publicPropertyRepository.getBySlug` | Public property listing + owner-safe fields |
| **Property Info** | Amenities | `properties/{id}.amenities[]` | Omitted if empty | Public property listing |
| **Stay Details** | Check-in & Check-out Dates/Times | `bookings.{checkIn, checkOut}`, `cancellationPolicySnapshot.{checkInTime, checkOutTime}` | `properties.{checkIn, checkOut}` with `"Asia/Kolkata"` IST timezone | Booking snapshot prioritised over property edit |
| **Stay Details** | Guest Composition | `bookings.{adults, children, infants, childAges, guestCount, guestBreakdown}` | Legacy scalar `guestCount` | Formatted as adults/children/infants |
| **Guest Reservation** | Guest Name, Email, Phone, Billing Address | `bookings.{guestDetails}` | `users/{guestId}.{displayName, email, mobileNumber, phoneNumber, billingAddress}` | Only visible to authorized guest/staff |
| **Guest Reservation** | Mode, Arrival Time, Special Requests | `bookings.{bookingMode, bookingSource, estimatedArrivalTime, specialRequests}` | Shown only when present | Never fabricated |
| **Price Summary** | Nightly/Unit & Fee Breakdown | `bookings.quote` (`accommodation`, `extraGuestFee`, `cleaningFee`, `serviceFee`, `discount`, `taxPercent`, `taxes`), `selectedAddOns` | Legacy single total from `bookings.totalAmount` | Matches Tax Invoice breakdown without mutating invoice; zero host commission shown |
| **Price Summary** | Paid / Pending / Refunded | `payments/{id}` (`status`, `amount`, `amountRupees`) & `unitRefunds/{id}` / `bookings.refundAmount` | `bookings.paymentStatus` & `totalAmount` | Failed/pending never displayed as paid |
| **Payment Details** | Gateway, Method, Order/Payment ID, Timestamps | `payments/{id}.{status, method, provider, razorpayOrderId, razorpayPaymentId, updatedAt, createdAt}` | `bookings.{razorpayOrderId, razorpayPaymentId, paymentStatus}` | Excludes payment signatures & secrets |
| **Cancellation Policy** | Policy Rules & Cutoff Timeline | `bookings.cancellationPolicySnapshot.{name, tiers, checkInTime}` | Explicit legacy fallback notice if snapshot absent | Snapshot frozen at booking time |
| **Cancellation Eligibility** | Current Refund Quote | `individualBooking("cancelPreview", { bookingId })` (`refundAmount` in paise) | Snapshot tier estimate when offline | Live backend calculation authoritative |
| **Cancellation Status** | Refund State, Fee & Gateway Reference | `unitRefunds/{id}.{status, amount, refundId, providerStatus, requiresReconciliation}` & `bookings.{cancelledAt, cancellationReason, cancellationFee, refundAmount}` | Shown only when cancelled / refunded | Distinguishes cancellation vs refund processing |
| **Check-in / Rules** | Arrival, Check-in/out & House Rules | `properties.{checkInInstructions, checkOutInstructions, houseRules}`, `bookings.{transportDetails, estimatedArrivalTime, specialRequests}` | Safe summary of configured check-in/out clocks | Zero private PINs included in printable rules |
| **Lifecycle Timeline** | Chronological Audit Events | `bookingEvents` (`where("bookingId", "==", id)`) merged with verified `bookings.{createdAt, confirmedAt, checkedInAt, checkedOutAt, completedAt, cancelledAt}` & `payments.updatedAt` | Shows only events with verified timestamps | No fabricated timestamps |
| **Contact & Support** | Property Contact vs StayCo Support | `loadAuthorizedBookingDetails.contact.{propertyPhone, propertyEmail}` + `business.{supportEmail, supportPhone}` | Links to `/contact` when missing | Never exposes raw host PII without authorization |
