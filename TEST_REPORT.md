# StayCo Test Report

## Environment

- Local Windows workspace, 2026-10-01.
- Node/PNPM local toolchain; Vite isolated E2E cache.
- No production Firebase project, live Razorpay account, or customer data used.

## Results

| Suite                                         | Result                                                   |
| --------------------------------------------- | -------------------------------------------------------- |
| Unit and Functions suite                      | 234 passed, 46 skipped across 46 test files              |
| Playwright desktop/mobile public flow and Axe | 6 completed without reported failures                    |
| Strict TypeScript                             | Passed                                                   |
| Production build                              | Passed; bundle-size warning remains                      |
| Production dependency audit                   | Passed; no known production vulnerabilities              |
| Functions build                               | Passed; local Node engine warning only                   |
| Formatting                                    | Passed                                                   |
| Firebase Firestore security rules             | Passed; 4 emulator-backed authorization tests            |
| Razorpay test mode/webhook                    | Not run; test credentials and webhook secret unavailable |

## Defects Found And Fixed

- P1: Firestore users rule permitted unrestricted self-profile field changes. The rule now preserves role, account status, and email-verification fields and limits client updates to display name, photo URL, and timestamp.
- P2: E2E server startup conflicted with the interactive Vite dependency cache. Playwright now uses an isolated cache.
- P2: Playwright mobile preset required an unavailable WebKit binary. Both responsive projects now use installed Chromium.
- P2: Serious Axe color-contrast findings on the homepage were fixed by separating accessible text amber from decorative amber and increasing footer/CTA contrast.
- P2: Coverage provider was major-version mismatched and Vitest discovered Playwright specs. The provider is pinned to Vitest 4.1.11 and Vitest includes only `src/**/*.test.ts`.

## Security And Payment Findings

- No client Razorpay secret or webhook secret was found in the tested source/configuration.
- Razorpay captured, failed, duplicate, delayed, amount-mismatch, and expired-hold flows remain unverified.

## Production Recommendation

**Conditional go for staging, not live commerce.** The repository is buildable and its automated suite passes. Do not enable live booking, payment, role administration, or inventory workflows until the external staging gates are completed.
