# StayCo Test Plan

## Scope

Tests run only against local Vite, Firebase Emulator Suite, deterministic fixtures, and Razorpay mocks/test mode. Production Firebase and live Razorpay credentials are prohibited.

## Automated coverage

- Unit: India date-only arithmetic, availability rules, pricing, form validation.
- Rules: public-property visibility, draft protection, profile ownership; run with the Firestore emulator.
- E2E: public route smoke, guest search, checkout guard, owner and admin role boundaries.
- Accessibility: keyboard and Axe checks once Playwright browsers are installed.

## Manual scenarios pending credentials

- Razorpay captured/failed/refund webhook sequence.
- Concurrent hold and booking transactions.
- Email-provider delivery and retry.
- Full Auth, Storage, and Functions Emulator flows.
