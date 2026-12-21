# Guest Complete Route-to-Feature & Scenario Matrix (Phase 1)

Discovered from [src/apps/guestRouter.tsx](file:///c:/Users/lgane/stayco-monrep/src/apps/guestRouter.tsx) and [src/router.tsx](file:///c:/Users/lgane/stayco-monrep/src/router.tsx). Guest web build (`VITE_APP_ROLE=guest`) cleanly excludes Host (`OwnerDashboardPage`, `OwnerPropertiesPage`), Admin (`AdminPage`), and Support (`SupportDashboardPage`) consoles.

## 1. Guest Route-to-Feature Matrix

| Route | Page Name | Auth Required | Expected Guest Permission | Main Functionality | Related Backend / Firestore | Test Coverage | Result |
|---|---|---|---|---|---|---|---|
| `/` | `HomePage` | Public | Read published stays & cities | Hero, SearchBar, featured stay cards, footer links | `properties`, `serviceCities` | Browser + Playwright + Axe | **PASS** (2 negative date bugs) |
| `/search` | `SearchPage` | Public | Read published stays | Destination, date, guest, price, bedroom, type, amenity filters, sorting, grid/list/map | `properties`, `individualBooking(search)` | Browser + Playwright + Axe | **PASS** |
| `/properties/:slug` | `PropertyPage` | Public (`IndividualUnitPicker` live check auth) | View property, photos, rules, reviews, pricing | Gallery lightbox, amenities, add-ons, unit availability/GST summary, `I'll Reserve` | `properties`, `unitDetails`, `reviews`, `individualBooking(list)` | Browser + Vitest | **PASS** (preview GST note) |
| `/checkout/:propertyId` | `CheckoutPage` | Auth gate UI (`Sign in to continue`) | Create hold & Razorpay order | Guest form, coupons, add-ons, rules modal, hold + payment start | `createBooking` / `individualBooking(create)`, `startPayment` | Playwright + Static audit | **PASS** (live pay BLOCKED) |
| `/booking/:bookingId` | `BookingDetailsPage` | Required (redirects to `/login?redirect=...`) | Read own booking, check-in code, cancel, review | Confirmation summary, check-in code, price/GST breakdown, cancel modal, review modal | `bookings/{id}`, `bookingCheckInCodes/{id}`, `reviews`, `individualBooking(cancel)` | Browser (Staging) + Rules | **PASS** (3 UX bugs found) |
| `/booking/success` | `BookingResultPage` (`success`) | Public route | Confirmation landing | Displays outcome message & return CTA | Optional booking link | Route audit | **PASS** |
| `/booking/failed` | `BookingResultPage` (`failed`) | Public route | Retry payment link | Displays failure recovery + return to checkout link | None | Route audit | **PASS** |
| `/booking-invoice` | `GuestBookingInvoice` | Firestore protected (`bookings` owner/guest read) | Download/print GST invoice for own booking | Legal invoice breakdown (CGST/SGST) | `bookings/{id}` | Browser (Staging) + Playwright | **PASS** (entity mismatch note) |
| `/login` | `LoginPage` | Public (auto-redirects if signed in) | Authenticate via Email OTP, Mobile OTP, Google | Multi-domain/same-origin login + cross-domain handoff | `requestEmailOtp`, `verifyEmailOtp`, `requestMobileOtp`, `verifyMobileOtp`, `resolveAuthorizedSession` | Browser + Playwright + Vitest | **PASS** (OTP unit test fails without project env) |
| `/signup` | `SignupPage` | Public | Register new Guest (or Owner plan route) | Auth registration UI | Firebase Auth + OTP functions | Browser + Playwright | **PASS** |
| `/forgot-password` | `ForgotPasswordPage` | Public | Request password reset email | Reset link form (`sendPasswordResetEmail`) | Firebase Auth | Browser + Playwright | **PASS** |
| `/auth/callback` | `AuthCallbackPage` | Opaque `?handoff=` code | Exchange cross-domain SSO handoff | Consumes one-time handoff & signs in via custom token | `exchangeAuthHandoff` | Browser SSO checks | **PASS** |
| `/logout` | `LogoutPage` | Public | Sign out safely across portal | Clears Firebase session | `signOutSession` | Unit test (`sessionService.test.ts`) | **PASS** |
| `/account/profile` | `AccountProfilePage` | Protected (`ProtectedRoute`) | Read/update own `users/{uid}`, interests, phone | Profile form, WhatsApp/contact preference, email verification, `Upgrade to Host` | `users/{uid}` | Browser (Staging) + Security redirect | **PASS** |
| `/account/bookings` | `AccountBookingsPage` | Protected (`ProtectedRoute`) | Read own bookings list | Tabs (`All`, `Upcoming`, `Past`, `Cancelled`), status pills, open booking | `bookings` (`where guestId == uid`) | Browser (Staging) + Security redirect | **PASS** (tab/title UX bug) |
| `/account/wishlist` | `AccountWishlistPage` | Protected (`ProtectedRoute`) | Manage own `wishlists/{uid}_{prop}` | Saved properties grid/cards | `wishlists` | Browser (Staging) + Security redirect | **PASS** |
| `/account/properties` | `AccountPropertiesPage` | Protected (`ProtectedRoute`) | View owner application statuses | Host draft/pending applications tracker | `ownerApplications` | Security redirect (`18.4`) | **PASS** |
| `/host`, `/host/onboarding`, `/pricing`, `/host/pricing` | `HostPage` / `OwnerOnboardingPage` / `PricingPage` | Onboarding requires Auth; info public | Discover hosting & submit draft | Partner marketing, plans (`₹0` commission), application wizard | `ownerApplications`, `subscription` | Browser + Playwright | **PASS** |
| `/invitation/accept`, `/staff/invite` | `StaffInvitationAcceptPage` | Public view / Auth accept | Accept assigned property staff invite | Redirects `/host/dashboard` cross-domain after acceptance | `getStaffInvitationDetails`, `acceptPropertyStaffInvitation` | Source inspection | **PASS** |
| `/about`, `/help`, `/contact`, `/privacy-policies`, `/terms-and-conditions`, `/cancellation-policy` (`/privacy`, `/terms`) | Info / Legal / Support | Public | Read docs & submit `supportCases` | FAQ search, support ticket submission, legal disclosures | `createSupportCase` | Browser (Staging + Local) + Playwright + Axe | **PASS** |
| `*` (including `/host/dashboard`, `/admin`, `/nonexistent`) | `NotFoundPage` | Public fallback | Isolated 404 on `guest-web` | `"Page not found"` + `"Return home"` | None | Browser + Playwright (`multi-app-separation`) | **PASS** |

---

## 2. Master Phase-to-Status Summary

| Phase | Name | Scenarios | Passed | Failed | Blocked / Not Tested | Evidence Report |
|---|---|---:|---:|---:|---:|---|
| 0 | Environment & Precheck | 5 | 4 | 1 (`https://` local TLS) | 0 | [GUEST_POSITIVE_NEGATIVE_TEST_RESULTS.md](file:///c:/Users/lgane/stayco-monrep/docs/qa/guest-retest/GUEST_POSITIVE_NEGATIVE_TEST_RESULTS.md) |
| 1 | Guest Route Discovery | 21 routes | 21 | 0 | 0 | This file |
| 2–5, 16–17 | Homepage, Search, Details, Auth, Profile, Wishlist | 44 | 40 | 2 UI + 1 test | 4 live OTP/writes | [GUEST_POSITIVE_NEGATIVE_TEST_RESULTS.md](file:///c:/Users/lgane/stayco-monrep/docs/qa/guest-retest/GUEST_POSITIVE_NEGATIVE_TEST_RESULTS.md) |
| 6–11 | Dates, Lifecycle, Payments, Notifications, My Bookings, Cancel/Refund | 53 | 37 | 12 | 11 live pay/cancel | [GUEST_BOOKING_PAYMENT_LIFECYCLE_REPORT.md](file:///c:/Users/lgane/stayco-monrep/docs/qa/guest-retest/GUEST_BOOKING_PAYMENT_LIFECYCLE_REPORT.md) |
| 12–15 | Check-in, During-Stay, Check-out & Reviews | 19 | 15 | 4 | 4 live ops | [GUEST_CHECKIN_CHECKOUT_REPORT.md](file:///c:/Users/lgane/stayco-monrep/docs/qa/guest-retest/GUEST_CHECKIN_CHECKOUT_REPORT.md) |
| 18 | Security & Authorization | 19 + 17 rules | 36 | 0 | 0 | [GUEST_SECURITY_AUTHORIZATION_REPORT.md](file:///c:/Users/lgane/stayco-monrep/docs/qa/guest-retest/GUEST_SECURITY_AUTHORIZATION_REPORT.md) |
| 19 | Performance Benchmarking | 19 benchmarks | Recorded | — | 1 Prod RUM | [GUEST_PERFORMANCE_REPORT.md](file:///c:/Users/lgane/stayco-monrep/docs/qa/guest-retest/GUEST_PERFORMANCE_REPORT.md) |
| 20 | Responsive Design (9 viewports) | 39 checks | 39 | 0 | 0 | [GUEST_RESPONSIVE_DEVICE_REPORT.md](file:///c:/Users/lgane/stayco-monrep/docs/qa/guest-retest/GUEST_RESPONSIVE_DEVICE_REPORT.md) |
| 21–22 | Accessibility, Browsers & Network Failure | 12 checks | 11 | 1 flaky parallel | 3 external browsers | [GUEST_ACCESSIBILITY_BROWSER_REPORT.md](file:///c:/Users/lgane/stayco-monrep/docs/qa/guest-retest/GUEST_ACCESSIBILITY_BROWSER_REPORT.md) |
| 23 | Automated Test Suites | `pnpm test`, `typecheck`, `format:check`, Rules, Playwright | Verified | Broken suites recorded | Emulator port `18088` separate | [GUEST_AUTOMATED_REGRESSION_REPORT.md](file:///c:/Users/lgane/stayco-monrep/docs/qa/guest-retest/GUEST_AUTOMATED_REGRESSION_REPORT.md) |
