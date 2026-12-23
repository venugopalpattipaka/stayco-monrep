# StayCo – Invoice Regression Test Report

**Date:** 2026-12-22  
**Workspace:** `C:\Users\lgane\stayco-monrep`

---

## 1. Commands Executed After Final Edits

1. **Formatting Check (`oxfmt`):**
   - `npx oxfmt src/data/business.ts src/components/Footer.tsx src/pages/AboutPage.tsx functions/src/individualBookingApi.ts src/services/individualBookingService.ts src/GuestBookingInvoice.tsx src/GuestBookingInvoice.test.tsx functions/tests/invoice.test.ts`
   - Result: **PASS** (exit code `0`)
2. **TypeScript Typecheck:**
   - `pnpm typecheck` (`tsc --noEmit`)
   - Result: **PASS** (`0` errors)
3. **Firebase Cloud Functions Build:**
   - `pnpm --filter stayco-functions build` (`tsc`)
   - Result: **PASS** (`0` errors)
4. **Full Vitest Regression Suite:**
   - `npx vitest run`
   - Result: **81 passed | 2 skipped (83) test files; 495 passed | 57 skipped (552) tests; 0 failed** (Duration: `230.80s`)

## 2. Key Covered Suites

| Suite | Passed | Skipped | Notes |
|---|---:|---:|---|
| `src/GuestBookingInvoice.test.tsx` | 9 | 0 | Dynamic UI, empty/auth/unauthorized/retry errors, GST reconciliation, refunds, snapshots, print/PDF |
| `functions/tests/invoice.test.ts` | 3 | 0 | Backend callable auth isolation, idempotent `invoiceNumber`, secret/split stripping, `unitRefunds` |
| `src/pages/BookingDetailsPage.test.ts` | 8 | 0 | Booking confirmation, mobile contact fallback, GPS, cancellation rules, fee hiding |
| `src/pages/CheckoutPage.test.tsx` | 4 | 0 | Checkout flow, house rules, OTP mobile verification |
| `src/services/addOns.test.tsx` | 7 | 0 | Add-on pricing and canonical labels |
| `src/layouts/OwnerShell.test.tsx` | 5 | 0 | Portal navigation & layout guards |
| `functions/tests/individualBooking.test.ts` | 21 | 28 | Individual booking state machine & refunds (28 emulator-only tests skipped outside emulator) |
| `src/services/firestore.rules.test.ts` | 0 | 17 | Skipped (Firestore emulator not running) |
| `functions/tests/storageRules.test.ts` | 0 | 10 | Skipped (Storage emulator not running) |

## 3. Git Diff Summary

- Modified invoice/config/backend files: `src/GuestBookingInvoice.tsx`, `src/GuestBookingInvoice.test.tsx`, `src/data/business.ts`, `src/components/Footer.tsx`, `src/pages/AboutPage.tsx`, `src/index.css`, `src/services/individualBookingService.ts`, `functions/src/individualBookingApi.ts`.
- Added files for this task: `functions/tests/invoice.test.ts`, `docs/invoices/INVOICE_DYNAMIC_FIELD_MAPPING.md`, `docs/invoices/INVOICE_IMPLEMENTATION_REPORT.md`, `docs/invoices/INVOICE_CANCELLATION_POLICY_REPORT.md`, `docs/invoices/INVOICE_SECURITY_TEST_REPORT.md`, `docs/invoices/INVOICE_RESPONSIVE_TEST_REPORT.md`, `docs/invoices/INVOICE_REGRESSION_TEST_REPORT.md`.
- No production deployment performed.
