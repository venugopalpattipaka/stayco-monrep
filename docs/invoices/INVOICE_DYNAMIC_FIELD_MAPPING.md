# StayCo – Dynamic Booking Invoice Field Mapping

**Audit Date:** 2026-12-22  
**Target Module:** Guest Booking Invoice (`/booking-invoice?bookingId=...`)  
**Primary Component:** `src/GuestBookingInvoice.tsx`  
**Authoritative Backend Callable:** `individualBooking` (`action: "getInvoice"` in `functions/src/individualBookingApi.ts`)  

---

## 1. Security & Access Control Model

| Resource / Endpoint | Access Rule | Enforcement | Notes |
|---|---|---|---|
| `bookings/{bookingId}` | Authenticated Guest (`guestId == auth.uid`), Owner (`ownerId == auth.uid`), Admin/Ops/Support | `firestore.rules` L176 + `individualBookingApi.ts` | Client read allowed; writes server-only (`allow write: if false`). |
| `payments/{bookingId}` | Authenticated Guest (`guestId == auth.uid`) or `canViewFinance()` | `firestore.rules` L179 + `individualBookingApi.ts` | Stores amount in paise (`amount`), rupees (`amountRupees`), `razorpayOrderId`, `razorpayPaymentId`, `status`, `refundId`, `method`. |
| `unitRefunds/{bookingId}` | Server-only (`allow read, write: if false`) | `firestore.rules` L282 + `individualBookingApi.ts` | Exposed safely to booking owner/guest/staff only through `individualBooking("getInvoice")` without provider secrets. |
| `properties/{propertyId}` | Public listing (`publicProperty()`), owner, property staff, reviewer | `firestore.rules` L111 | Used as fallback for address, postcode, check-in/out clock, and property title when not snapshotted on booking. |
| `users/{guestId}` | Self (`isSelf(userId)`) or `canManagePlatform()` | `firestore.rules` L71 | Server callable falls back to guest profile phone/email if missing in `booking.guestDetails`. |
| `invoices/{bookingId}` | Server-managed idempotent ledger record | Admin SDK inside `individualBookingApi.ts` | Persists immutable `invoiceNumber` & `invoiceIssuedAt` once payment is confirmed/captured/refunded. |
| `bookingCheckInCodes/{bookingId}` | Intentionally **excluded** from invoices | `GuestBookingInvoice.tsx` / `individualBookingApi.ts` | Sensitive door/access codes are withheld from shareable/printable invoices per security policy. |

---

## 2. Dynamic Field Mapping Matrix

### A. Company & Platform Configuration (`src/data/business.ts`)

| Invoice Field | Source | Field / Env Name | Type | Snapshot? | Fallback Behavior | Access |
|---|---|---|---|---|---|---|
| Brand / Logo | Static branding asset | `/brand/StayCo-no-tagline.svg` + `business.name` | `string` | No (Config) | `"StayCo"` | Public |
| Legal Company Name | `src/data/business.ts` (`VITE_PUBLIC_LEGAL_ENTITY`) | `business.legalEntity` | `string` | No (Config) | Uses `VITE_PUBLIC_LEGAL_ENTITY` if configured; omits unconfirmed corporate name rather than showing conflicting `"StayCo Technologies Private Limited"`; client mismatch with `"Staycation Infra Solutions LLP"` (`Footer.tsx`, `AboutPage.tsx`) documented for confirmation. | Public |
| Registered Address | `src/data/business.ts` (`VITE_PUBLIC_BUSINESS_ADDRESS`) | `business.address` | `string` | No (Config) | Omitted if unconfigured (no fake Bengaluru address). | Public |
| GSTIN | `src/data/business.ts` (`VITE_PUBLIC_GSTIN`) | `business.gstin` | `string` | No (Config) | Omitted if unconfigured (removes placeholder `29AABCS1234F1ZQ`). | Public |
| CIN | `src/data/business.ts` (`VITE_PUBLIC_CIN`) | `business.cin` | `string` | No (Config) | Omitted if unconfigured. | Public |
| SAC Code | Indian Accommodation Tax Classification | Constant `"996311"` | `string` | Regulatory | Displayed on issued GST accommodation invoices. | Public |
| Support Email | `.env` / `business.ts` (`VITE_PUBLIC_SUPPORT_EMAIL`) | `business.supportEmail` | `string` | No (Config) | `"support@staycationinfra.com"` when configured; omitted if empty. | Public |
| Support Phone | `.env` / `business.ts` (`VITE_PUBLIC_SUPPORT_PHONE`) | `business.supportPhone` | `string` | No (Config) | Omitted if unconfigured (never shows fake number). | Public |
| Website | `.env` / `business.ts` (`VITE_PUBLIC_SITE_URL`) | `business.siteUrl` | `string` | No (Config) | `"https://stayco.app"` | Public |

### B. Invoice Identification & Status

| Invoice Field | Source | Field Name | Type | Snapshot? | Fallback Behavior | Access |
|---|---|---|---|---|---|---|
| Unique Invoice Number | `bookings/{bookingId}` & `invoices/{bookingId}` via `getInvoice` transaction | `invoiceNumber` | `string` | **Yes** (issued once on paid/confirmed/refunded state) | If booking is unpaid (`payment_pending`, `payment_processing`, `payment_failed`, `requested`, `owner_rejected`, `expired`, unpaid `cancelled`), **no final tax invoice number** is generated (`Proforma / Pending` state). Deterministic idempotent format: `STAYCO-INV-{YYYY}-{REF}`. | Guest / Owner / Staff |
| Invoice Issue Date | `bookings/{bookingId}` / `invoices/{bookingId}` | `invoiceIssuedAt` \| `confirmedAt` \| `createdAt` | `Timestamp` / ISO string | **Yes** | Falls back to `payment.updatedAt` / `booking.confirmedAt` / `booking.createdAt` (formatted in `Asia/Kolkata`). | Guest / Owner / Staff |
| Booking Reference | `bookings/{bookingId}` | `bookingReference` \| `id` | `string` | **Yes** | Document ID if `bookingReference` is missing on legacy bookings. | Guest / Owner / Staff |
| Booking Created Date | `bookings/{bookingId}` | `createdAt` | `Timestamp` / ISO string | **Yes** | Displayed only when present; omitted instead of fabricating today's date. | Guest / Owner / Staff |
| Invoice Status | Derived from backend `booking.status` & `payment.status` | `invoiceStatus` | Enum | Derived | `"TAX INVOICE — PAID"`, `"CREDIT ADJUSTED — REFUNDED"`, `"REFUND PENDING"`, `"PROFORMA — PAYMENT PENDING"`, `"UNPAID — PAYMENT FAILED"`, `"CANCELLED (UNPAID)"`, `"EXPIRED"`. | Guest / Owner / Staff |
| Booking Status | `bookings/{bookingId}` | `status` | `BookingStatus` | Authoritative | Formatted label (e.g., `confirmed`, `completed`, `cancelled`, `refund_pending`, `refunded`, `payment_pending`, `expired`, `payment_failed`). | Guest / Owner / Staff |
| Currency | `bookings/{bookingId}` | `currency` | `string` | **Yes** | `"INR"` default from `PricingModel`. | Guest / Owner / Staff |

### C. Guest Information

| Invoice Field | Source | Field Name | Type | Snapshot? | Fallback Behavior | Access |
|---|---|---|---|---|---|---|
| Guest Full Name | `bookings/{bookingId}` / `users/{guestId}` | `guestDetails.fullName` | `string` | **Yes** | Falls back to authorized `users/{guestId}.displayName` or authenticated `user.displayName`; `"Unavailable"` if absent. | Booking Guest / Staff |
| Guest Email | `bookings/{bookingId}` / `users/{guestId}` | `guestDetails.email` | `string` | **Yes** | Falls back to authorized guest profile email; omitted if missing. | Booking Guest / Staff |
| Guest Mobile Number | `bookings/{bookingId}` / `users/{guestId}` | `guestDetails.phone` | `string` | **Yes** | Falls back to `users/{guestId}.mobileNumber`; omitted if missing. | Booking Guest / Staff |
| Billing Address | `bookings/{bookingId}` / `users/{guestId}` | `guestDetails.billingAddress` \| `billingAddress` | `string` | Partial | Omitted cleanly if not collected during checkout. | Booking Guest / Staff |
| Guest Breakdown | `bookings/{bookingId}` | `guestCount`, `adults`, `children`, `infants`, `childAges`, `guestBreakdown` | `number` / `object` | **Yes** | Parses object or scalar `guestCount`; omits unrecorded child/infant split rather than inventing. | Booking Guest / Staff |

### D. Property & Stay Information

| Invoice Field | Source | Field Name | Type | Snapshot? | Fallback Behavior | Access |
|---|---|---|---|---|---|---|
| Property Name | `bookings/{bookingId}` / `properties/{propertyId}` | `propertyName` \| `property.title` \| `property.name` | `string` | Partial | Booking snapshot if present, else `properties/{propertyId}` title/name. | Public / Booking |
| Property Reference | `bookings/{bookingId}` / `properties/{propertyId}` | `propertyRecordId` \| `propertyId` | `string` | **Yes** | Document ID (`booking.propertyId`). | Booking |
| Booked Unit(s) | `bookings/{bookingId}` | `unitSelections[]` \| `unitName` | `Array` / `string` | **Yes** | Uses booking-time `unitSelections` (`unitName`, `quantity`, `pricePerNight`) or `unitName`. | Booking |
| Property Address & Postal Info | `properties/{propertyId}` | `address`, `addressDetails.*`, `city`, `state`, `postcode`, `country`, `location` | `string` | No (Metadata) | Joins available address segments; omits unrecorded postcode/country rather than hardcoding. | Public / Booking |
| Check-in Date & Time | `bookings/{bookingId}` + snapshot | `checkIn`, `cancellationPolicySnapshot.checkInTime` | `string` | **Yes** | Time falls back to `property.checkIn` if snapshot missing. | Booking |
| Check-out Date & Time | `bookings/{bookingId}` + snapshot | `checkOut`, `checkOutTime`, `cancellationPolicySnapshot.checkOutTime` | `string` | **Yes** | Time falls back to `property.checkOut` if snapshot missing. | Booking |
| Nights | Derived from `checkIn` and `checkOut` / `quote.nights` | `quote.nights` \| UTC date diff | `number` | **Yes** | Calculated accurately via UTC midnight difference (`>= 1`). | Booking |

### E. Pricing & Tax Breakdown (Authoritative Snapshot)

| Invoice Field | Source | Field Name | Type | Snapshot? | Fallback Behavior | Access |
|---|---|---|---|---|---|---|
| Base / Unit Line Items | `bookings/{bookingId}` | `quote.accommodation` / `unitSelections` | `number` | **Yes** | Uses booking-time snapshot; if legacy booking omits `accommodation`, infers remainder from `totalAmount + discount - taxes - cleaning - extraGuest - serviceFee - addOns`. Never recalculates from live property price. | Booking |
| Cleaning Charges | `bookings/{bookingId}` | `quote.cleaningFee` \| `quote.cleaning` | `number` | **Yes** | Shown only when `> 0`. | Booking |
| Extra Guest Charges | `bookings/{bookingId}` | `quote.extraGuestFee` \| `quote.extraGuests` | `number` | **Yes** | Shown only when `> 0`. | Booking |
| Stay Add-ons | `bookings/{bookingId}` | `selectedAddOns[]` (`id`, `title`, `quantity`, `unitPrice`, `amount`) | `Array` | **Yes** | Normalized via `canonicalAddOnTitle`; shown only when `> 0`. | Booking |
| Platform Service Fee | `bookings/{bookingId}` | `quote.serviceFee` \| `quote.service` | `number` | **Yes** | Included only when `> 0` and part of `totalAmount` reconciliation. Zero-commission bookings have `0` (not rendered). | Booking |
| Taxable Amount | Derived from snapshot | `accommodation + extraGuestFee + addOnsTotal` (pre-taxable fee base) | `number` | **Yes** | Cleaning fee is untaxed per `functions/src/individualBooking.ts`. | Booking |
| Promotional / Coupon Discount | `bookings/{bookingId}` | `quote.discount`, `couponCode` | `number` / `string` | **Yes** | Shown with coupon code when `> 0`. | Booking |
| GST Breakdown (CGST / SGST) | `bookings/{bookingId}` | `quote.taxes`, `quote.taxPercent` | `number` | **Yes** | Multi-unit quotes preserve per-unit `taxPercent` (`5%`, `18%`, or `5% / 18%`). Zero tax (`taxes === 0`) renders ₹0 without inventing GST. Historical quotes lacking explicit `taxPercent` match actual `taxes / taxable` rate rather than fabricating 8%. | Booking |
| Final Total Amount | `bookings/{bookingId}` | `totalAmount` | `number` (INR) | **Yes** | Authoritative total stored by backend booking transaction. | Booking |

### F. Payment & Refund Information

| Invoice Field | Source | Field Name | Type | Snapshot? | Fallback Behavior | Access |
|---|---|---|---|---|---|---|
| Payment Status | `payments/{bookingId}` \| `bookings/{bookingId}` | `payment.status` \| `booking.paymentStatus` | `PaymentStatus` | Authoritative | Cross-checked against `payments/{bookingId}` first; unpaid/failed bookings never show "Paid". | Guest / Finance |
| Payment Provider & Method | `payments/{bookingId}` | `method`, provider `"Razorpay"` | `string` | Authoritative | Provider `"Razorpay"` when order/payment ID present; method omitted or `"Online (Razorpay)"` if gateway didn't persist method. | Guest / Finance |
| Razorpay Order ID | `payments/{bookingId}` / `bookings/{bookingId}` | `razorpayOrderId` | `string` | Authoritative | Omitted if not yet initiated. | Guest / Finance |
| Razorpay Payment ID | `payments/{bookingId}` / `bookings/{bookingId}` | `razorpayPaymentId` \| `paymentId` | `string` | Authoritative | Omitted if payment not captured. | Guest / Finance |
| Payment Date | `payments/{bookingId}` / `bookings/{bookingId}` | `payment.updatedAt` \| `booking.confirmedAt` | `Timestamp` | Authoritative | Shown only once captured (`paid`, `refunded`, `partially_refunded`). | Guest / Finance |
| Amount Paid / Pending / Refunded | Derived from `totalAmount`, `payment.status`, `refund` | `amountRupees`, `refundAmount` | `number` | Authoritative | Computed strictly from verified backend statuses (`paid` -> full, `pending`/`failed` -> paid ₹0, `refunded`/`partially_refunded` -> exact backend refunded amount). | Guest / Finance |
| Refund Record | `unitRefunds/{bookingId}` via `getInvoice` + `bookings/{bookingId}` | `unitRefunds.status`, `unitRefunds.amount` (paise), `unitRefunds.refundId`, `unitRefunds.providerStatus`, `booking.refundAmount`, `booking.cancelledAt` | `object` / `number` | Authoritative | Displays pending vs submitted vs processed vs requires-reconciliation (`lastError` sanitized) and Razorpay `refundId`. | Guest / Staff |

### G. Cancellation Policy Snapshot (`bookings/{bookingId}`)

| Invoice Field | Source | Field Name | Type | Snapshot? | Fallback Behavior | Access |
|---|---|---|---|---|---|---|
| Policy Name & Version | `bookings/{bookingId}` | `cancellationPolicySnapshot.name`, `version` | `string` | **Yes** | Displays `"Snapshot unavailable"` notice if legacy booking lacks `cancellationPolicySnapshot` — never silently pulls mutated property policy. | Booking |
| Check-in Clock & Timezone | `bookings/{bookingId}` | `cancellationPolicySnapshot.checkInTime`, `checkOutTime`, `timezone` | `string` | **Yes** | Timezone defaults to `"Asia/Kolkata"` when omitted in snapshot. | Booking |
| Configured Refund Windows | `bookings/{bookingId}` | `cancellationPolicySnapshot.tiers[]` (`hoursBeforeCheckIn`, `refundPercent`) | `Array` | **Yes** | Dynamically renders all configured tiers with exact IST cutoff date/time, fee %, and refund/retained INR amounts. | Booking |
| Authoritative Cancellation Eligibility | `individualBooking("cancelPreview")` (called read-only when `status === "confirmed"`) | `refundAmount` (paise) | `number` | Server Preview | If `status === "confirmed"` and backend callable is reachable, shows current server-computed eligible refund & fee right now. | Booking Guest / Owner |
