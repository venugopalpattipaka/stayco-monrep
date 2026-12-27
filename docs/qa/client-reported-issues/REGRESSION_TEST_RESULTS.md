# Cross-Module Regression Test Results

**Workspace:** `C:\Users\lgane\stayco-monrep`  
**Date:** 2026-12-25  

## Automated Test Execution Summary

Command executed:
```powershell
pnpm exec vitest run src/services/clientIssuesRegression.test.tsx src/pages/ClientIssuesUi.test.tsx src/components/HostLocationPicker.test.tsx src/services/validation.test.ts src/layouts/OwnerShell.test.tsx src/services/authService.test.ts src/pages/LoginPage.test.tsx src/services/addOns.test.tsx src/features/wishlist/WishlistButton.test.tsx src/pages/OwnerOnboardingPage.test.ts src/pages/BookingDetailsPage.test.ts functions/tests/bookingFastPath.test.ts functions/tests/bookingRegression.test.ts functions/tests/individualBooking.test.ts functions/tests/inventoryVerification.test.ts functions/tests/authOtp.test.ts functions/tests/invoice.test.ts
```

**Result:** **17 / 17 test files PASSED — 145 passed, 0 failed** (28 emulator-only tests skipped cleanly when emulator is not running).

| Test Suite | Tests | Result |
|---|---|---|
| `src/services/clientIssuesRegression.test.tsx` | 10 | PASS |
| `src/pages/ClientIssuesUi.test.tsx` | 3 | PASS |
| `src/components/HostLocationPicker.test.tsx` | 4 | PASS |
| `src/services/validation.test.ts` | 4 | PASS |
| `src/layouts/OwnerShell.test.tsx` | 6 | PASS |
| `src/services/authService.test.ts` | 9 | PASS |
| `src/pages/LoginPage.test.tsx` | 10 | PASS |
| `src/services/addOns.test.tsx` | 8 | PASS |
| `src/features/wishlist/WishlistButton.test.tsx` | 2 | PASS |
| `src/pages/OwnerOnboardingPage.test.ts` | 1 | PASS |
| `src/pages/BookingDetailsPage.test.ts` | 15 | PASS |
| `functions/tests/bookingFastPath.test.ts` | 1 | PASS |
| `functions/tests/bookingRegression.test.ts` | 8 | PASS |
| `functions/tests/individualBooking.test.ts` | 21 (+28 skipped) | PASS |
| `functions/tests/inventoryVerification.test.ts` | 31 | PASS |
| `functions/tests/authOtp.test.ts` | 9 | PASS |
| `functions/tests/invoice.test.ts` | 3 | PASS |

## Build Verification

- `pnpm --filter stayco-functions build` (`tsc`): **PASS (exit code 0)**
- `pnpm build:guest` (`guest-web`, mode=staging): **PASS (built in 4.08s)**
- `pnpm build:host` (`host-web`, mode=staging): **PASS (built in 4.26s)**

## Notes
- Tax Invoice (`functions/tests/invoice.test.ts`, `BookingDetailsPage.test.ts`) preserved and passing.
- Message Host / Guest-to-Host chat untouched.
- Browser E2E and responsive viewport verification skipped per user instruction.
