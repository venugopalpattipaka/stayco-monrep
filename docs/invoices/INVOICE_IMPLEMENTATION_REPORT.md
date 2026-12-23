# StayCo – Dynamic Booking Invoice Implementation Report

**Date:** 2026-12-22  
**Workspace:** `C:\Users\lgane\stayco-monrep` (branch: current working branch)  
**Target Module:** Guest Booking Invoice (`/booking-invoice?bookingId=...`)  

---

## 1. Files Inspected

- `src/GuestBookingInvoice.tsx`
- `src/GuestBookingInvoice.test.tsx`
- `src/pages/BookingDetailsPage.tsx`
- `src/data/business.ts`
- `src/components/Footer.tsx`
- `src/pages/AboutPage.tsx`
- `src/pages/TermsPage.tsx`
- `src/pages/PrivacyPage.tsx`
- `src/services/individualBookingService.ts`
- `src/index.css`
- `firestore.rules`
- `functions/src/domain/contracts.ts`
- `functions/src/domain/gst.ts`
- `functions/src/domain/addOns.ts`
- `functions/src/individualBooking.ts`
- `functions/src/individualBookingApi.ts`
- `functions/src/index.ts`

## 2. Files Modified / Added (Invoice Task)

| File | Change Summary |
|---|---|
| `src/data/business.ts` | Added `gstin` (`VITE_PUBLIC_GSTIN`) and `cin` (`VITE_PUBLIC_CIN`) to central `business` config. |
| `src/components/Footer.tsx` | Unified legal entity footer reference to read `business.legalEntity` instead of hardcoding `Staycation Infra Solutions LLP` independently from the invoice. |
| `src/pages/AboutPage.tsx` | Unified company operator text to read `business.legalEntity` dynamically instead of conflicting with invoice configuration. |
| `functions/src/individualBookingApi.ts` | Added `loadAuthorizedBookingInvoice` and `individualBooking` `"getInvoice"` action enforcing auth, booking ownership/staff access, idempotent `invoiceNumber` persistence (`invoices/{bookingId}` & `bookings/{bookingId}`), safe guest/property/payment/`unitRefunds` assembly, and stripping internal payout/code fields. |
| `src/services/individualBookingService.ts` | Added `fetchAuthoritativeBookingInvoice` and `previewCancellationRefund` wrappers. |
| `src/GuestBookingInvoice.tsx` | Removed all `sampleBooking` hardcoded data, removed fake Bengaluru address / `29AABCS1234F1ZQ` / `StayCo Technologies Private Limited`, added loading/auth/not-found/unauthorized/retry error states, separate Invoice/Booking/Payment badges, dynamic guest/property/unit/tax/payment/refund ledger, booking-time cancellation snapshot UI, and responsive print/PDF layout. |
| `src/index.css` | Added `@media print` `.invoice-print-shell`, `.invoice-print-sheet`, `.invoice-avoid-break`, and `@page` margin rules for multi-page PDF export. |
| `src/GuestBookingInvoice.test.tsx` | Replaced sample-data assertions with 9 tests covering missing IDs, auth redirects, unauthorized isolation, retry recovery, dynamic fields, unpaid/proforma handling, refund ledger, GST/pricing reconciliation, and print/PDF actions. |
| `functions/tests/invoice.test.ts` | Added 3 backend tests verifying auth isolation (`unauthenticated`, `permission-denied`, `not-found`), idempotent `invoiceNumber` issuance without host split exposure, and `unitRefunds` + unpaid booking invoice rules. |
| `docs/invoices/*.md` | Created all 6 required invoice architecture, cancellation, security, responsive, and regression reports. |

## 3. Data Sources & Reconciliation

- **Pricing Source:** Reuses `computeLiveInvoiceBreakdown`, `calculateSlabGstForUnits`, `resolveGstSlabPercent` (`functions/src/domain/gst.ts`), and `canonicalAddOnTitle` (`functions/src/domain/addOns.ts`) over the immutable `booking.quote` and `booking.selectedAddOns` snapshots.
- **Pricing Reconciliation:** Verified via unit tests (`bk_bug02`, `bk_full`, `bk_multi_slab`, `iu_9ed0433c`): `subtotal + taxes - discount === totalAmount` across single-unit, multi-unit mixed 5%/18% GST slabs, untaxed cleaning fees, zero-commission, add-ons, and discounts.
- **Tax Calculation Source:** Uses booking-time `quote.taxes` and `quote.taxPercent` (no hardcoded 8% GST fallback; zero-tax historical quotes render ₹0).
- **Payment Verification Source:** `payments/{bookingId}` (`razorpayOrderId`, `razorpayPaymentId`, `status`, `method`, `amountRupees`, `updatedAt`) cross-checked with `bookings/{bookingId}`. Pending/failed bookings display Proforma / Unpaid state (`₹0` paid).
- **Invoice Number Idempotency:** Issued server-side inside `db.runTransaction` once `paid`/`confirmed`/`completed`/`refunded` (`STAYCO-INV-{YYYY}-{REF}`) and persisted on `invoices/{bookingId}` + `bookings/{bookingId}`; repeated page loads or PDF downloads never create duplicate numbers.

## 4. Remaining Configuration Blockers Requiring Client Confirmation

The following `business.ts` environment variables are currently unset in `.env` and were intentionally omitted rather than invented:

1. `VITE_PUBLIC_LEGAL_ENTITY` — Repository previously differed between `Staycation Infra Solutions LLP` (`Footer.tsx`, `AboutPage.tsx`) and `StayCo Technologies Private Limited` (`GuestBookingInvoice.tsx`, `icalService.ts`). Pending client sign-off on the authoritative legal entity string in `.env`.
2. `VITE_PUBLIC_BUSINESS_ADDRESS` — Previously hardcoded dummy Bengaluru address (`18 Residency Road...`). Must be supplied by client.
3. `VITE_PUBLIC_GSTIN` & `VITE_PUBLIC_CIN` — Previously hardcoded placeholder `29AABCS1234F1ZQ`. Must be supplied by client if GST registration applies.
4. `VITE_PUBLIC_SUPPORT_PHONE` — Unset in `.env`; invoice omits support phone cleanly when unconfigured.

**Deployment Note:** Per instructions ("do not deploy to production / Do not deploy"), new `"getInvoice"` backend updates in `functions/src/individualBookingApi.ts` were compiled locally (`pnpm --filter stayco-functions build`) and verified via tests, not re-deployed in this step.
