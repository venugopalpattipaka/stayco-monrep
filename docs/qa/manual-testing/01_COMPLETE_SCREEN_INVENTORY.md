# 01 – Complete Application Screen, Route & Action Inventory

> Source verification: Routes, guards, actions, and APIs below were extracted directly from `src/apps/guestRouter.tsx`, `src/apps/hostRouter.tsx`, `src/apps/adminRouter.tsx`, `src/apps/supportRouter.tsx`, `src/layouts/*`, `capacitor.config.ts`, `firestore.rules`, and `functions/src/index.ts`.

---

## 1. Independently Deployed Applications & Entry Points

| App Key | Target Production Domain | Staging Domain | Local Vite Port | Native Mobile ID (`capacitor.config.ts`) | Router File |
|---|---|---|---|---|---|
| **Guest / Entry** | `https://stayco.app` | `https://stayo-staging.web.app` | `:8444` (or unified `:8443`) | `app.stayco.mobile` (`StayCo`) | `src/apps/guestRouter.tsx` |
| **Host / Supervisor** | `https://host.stayco.app` | `https://stayo-staging-host.web.app` | `:8445` (or `:8443`) | `app.stayco.host` (`StayCo Host`) | `src/apps/hostRouter.tsx` |
| **Admin** | `https://admin.stayco.app` | `https://stayo-staging-admin.web.app` | `:8446` (or `:8443`) | `app.stayco.admin` (`StayCo Admin`) | `src/apps/adminRouter.tsx` |
| **Support** | `https://support.stayco.app` | `https://stayo-staging-support.web.app` | `:8447` (or `:8443`) | `app.stayco.support` (`StayCo Support`) | `src/apps/supportRouter.tsx` |

*(Note: Running `pnpm dev` mounts `src/router.tsx` on `http://localhost:8443` containing all routes on a single origin; native builds wrap `dist/{guest,host,admin,support}-web` via `scripts/build-mobile-app.mjs` with `useMobileAppIntegration()` and `MobileAppShell` on `guest` native.)*

---

## 2. Public & Guest Application (`stayco.app` — `guestRouter.tsx`)

### 2.1 Public Discovery, Content & Auth Screens
| Route | Screen Name | Component | Access | Purpose & Important UI Actions / Forms | Primary Integrations |
|---|---|---|---|---|---|
| `/` | Home / Storefront (`HomePage` / `MobileHomePage` on native) | `HomePage` | Public | Hero search bar (location autocomplete, check-in/out dates, adults/children/infants), curated categories/stay types, featured properties, wishlist heart toggle, footer links | Firestore `properties` (public/approved), `stayTypes`, `serviceCities`, `wishlists` |
| `/search` | Property Search & Map | `SearchPage` | Public | Filter drawer/bar (city, dates, guests, price range, stay type, amenities, instant book toggle), sort dropdown, Leaflet interactive map pins (`SearchMap`), property cards, URL query state sync | Firestore `properties`, `serviceCities`, `stayTypes` |
| `/properties/:slug` | Property Details | `PropertyPage` / `MobilePropertyDetail` | Public | Photo gallery lightbox, amenities, house rules, location map (`GuestLocationMap`), unit picker (`IndividualUnitPicker` for multi-unit stays), add-ons selector (`GuestAddOnsSelector`), live quote, wishlist toggle, **Reserve now** / **Book** CTA | `quoteStay`, `unitDetails`, Firestore `properties`, `reviews`, `availabilityDays` |
| `/login` | Sign In | `LoginPage` | Public (unauthenticated; authenticated users auto-route via `completeNavigation`) | Email/Mobile tab toggle, E.164 phone normalization, **Continue with Email/Mobile**, 6-digit OTP verify step, **Resend** cooldown (60s), **Change** identifier, **Continue with Google**, plan banner (`?plan=`) | `requestEmailOtp`, `verifyEmailOtp`, `requestMobileOtp`, `verifyMobileOtp`, Firebase Google Auth, `resolveAuthorizedSession`, `createAuthHandoff` |
| `/signup` | Registration | `SignupPage` -> `LoginPage` | Public | Unified OTP / Google registration funnel | Same as `/login` |
| `/forgot-password` | Password Reset | `ForgotPasswordPage` | Public | Email input + reset link submission | Firebase `sendPasswordResetEmail` |
| `/auth/callback` | Cross-Domain Auth Callback | `AuthCallbackPage` | Public (expects valid `?handoff=`) | Consumes single-use `handoff` token, signs in via custom token, preloads target portal routes, navigates to authorized destination or shows error state (`Sign in again`) | `exchangeAuthHandoff`, `signInWithCustomToken` |
| `/logout` | Cross-Domain Logout Completion | `LogoutPage` | Public | Clears Guest local session/cache, shows toast on `?reason=signed_out`, navigates to `/` | `signOut`, `unregisterNativePushNotifications` |
| `/invitation/accept` (alias `/staff/invite`) | Staff Invitation Acceptance | `StaffInvitationAcceptPage` | Public link -> Authenticated acceptance | Inspects invitation (`invitationId`, `token`), masked phone check, Accept button binding `propertyStaff` & `supervisor` role | `getStaffInvitationDetails`, `acceptPropertyStaffInvitation` |
| `/host` | Become a Host Marketing | `HostPage` | Public | Program value props, **Start Hosting** CTA -> `/host/onboarding` or `/pricing` | Static + `/pricing` |
| `/pricing` (alias `/host/pricing`) | Host Subscription Plans | `PricingPage` | Public | Monthly/Annual cycle toggle, tier comparison cards, CTA to `/login?plan=...` or `/host/onboarding` | `subscriptionPlans` (`SUBSCRIPTION_PLANS`) |
| `/about`, `/contact`, `/help`, `/privacy-policies`, `/terms-and-conditions`, `/cancellation-policy` | Static / Info / Support Intake | `AboutPage`, `ContactPage`, `HelpPage`, `PrivacyPage`, `TermsPage`, `CancellationPolicyPage` | Public | Contact/Help support inquiry submission (`createSupportCase`), policy reading, redirects `/privacy`, `/terms` | `createSupportCase` (from Contact/Help), Firestore read-only / static copy |
| `*` | Not Found | `NotFoundPage` | Public | Fallback 404 recovery links | Router fallback |

### 2.2 Guest Authenticated & Booking Screens (`guestRouter.tsx`)
| Route | Screen Name | Component | Access Guard | Purpose & Important UI Actions / Forms | Primary Integrations |
|---|---|---|---|---|---|
| `/checkout/:propertyId` | Checkout & Payment | `CheckoutPage` | Authenticated (`Signed-in required before hold/payment`; triggers login resume flow if unauthenticated) | Guest contact details form, check-in/out & guest summary, `GuestAddOnsSelector`, coupon code input + **Apply**, House Rules agreement modal (`acceptedCancellation`), Razorpay modal launch, 15-min countdown/expiry check | `quoteStay`, `createBooking` / `individualBooking`, `startBookingPayment`, `verifyBookingPayment`, Razorpay Checkout SDK |
| `/booking/:bookingId` | Booking Detail & Actions | `BookingDetailsPage` (native booking pass via `MobileBookingPass`) | Authenticated owner of booking / Host / Support | Status banner (`confirmed`, `pending_payment`, `pending_request`, `cancelled`, `refund_pending`, `expired`), **Pay Now / Resume Payment**, **Cancel Booking** (`BookingCancellationModal`), **Write Review** (`ReviewSubmissionModal`), booking messages chat, check-in code display, **Download/View Invoice** (`/booking-invoice`) | `startBookingPayment`, `verifyBookingPayment`, `individualBooking` / `cancelBooking`, Firestore `bookings`, `bookingMessages`, `reviews`, `bookingCheckInCodes` |
| `/booking/success`, `/booking/failed` | Payment Outcome | `BookingResultPage` | Authenticated | Post-payment summary & link to booking detail or retry | Router state + `/booking/:bookingId` |
| `/booking-invoice` | Printable Booking Invoice | `GuestBookingInvoice` | Authenticated | Renders GST/tax & booking receipt, print/download action | Firestore `bookings` / query params |
| `/account/profile` | Profile & Preferences | `AccountProfilePage` | `<ProtectedRoute requiredApp="guest">` | Edit display name, DOB, mobile, alt mobile, preferred contact, interests, email verification button, **Save**, **Sign out** | Firestore `users/{uid}`, `updateProfile`, `sendEmailVerification`, `signOutUser` |
| `/account/bookings` | Guest Trips & History | `AccountBookingsPage` | `<ProtectedRoute requiredApp="guest">` | Upcoming, Past, Pending, Cancelled tabs/lists, links to `/booking/:bookingId` | Firestore `bookings` (`guestId == uid`) |
| `/account/wishlist` | Saved Stays | `AccountWishlistPage` | `<ProtectedRoute requiredApp="guest">` | Saved property cards, remove from wishlist toggle, link to `/properties/:slug` | Firestore `wishlists` |
| `/account/properties` | My Properties Redirect/Bridge | `AccountPropertiesPage` | `<ProtectedRoute requiredApp="guest">` | Surfaces host listings / link into Host Onboarding or Host Portal | `ownerService`, `navigateToApplication("host", ...)` |
| `/host/onboarding` | Property Submission Wizard | `OwnerOnboardingPage` | `<ProtectedRoute requiredApp="guest">` (also available on Host `:host/onboarding`) | Step-by-step property submission (`SimplifiedHostOnboarding`), details, location picker (`HostLocationPicker`), pricing, units, photos (`mediaUpload`), submit for Admin approval | `mediaUpload`, Firestore `ownerApplications` |

---

## 3. Host & Supervisor Portal (`host.stayco.app` — `hostRouter.tsx`)

All operational routes below wrap with `<OwnerRoute>` (checks `owner` role; `allowSupervisor` permits verified `supervisor` on assigned properties only). Unauthenticated visitors on `/host/*` hit `<ProtectedRoute requiredApp="host">` and redirect to `stayco.app/login?app=host&redirect=...`.

| Route | Screen Name | Guard | Host Access | Supervisor Access | Important UI Actions & Integrations |
|---|---|---|---|---|---|
| `/` & `/host/dashboard` | Host / Supervisor Dashboard | `<OwnerRoute allowSupervisor>` | Full | **Assigned Properties Only** | Host metrics, pending bookings, check-ins/check-outs, trial/subscription banner (`getHostSubscription`), Supervisor operational cards + `getOwnerApprovalRequests`, `recordCheckIn` |
| `/host` | Redirect | None | Redirects | Redirects | Redirects to `/host/dashboard` |
| `/host/onboarding` | Host Onboarding | `<ProtectedRoute requiredApp="host">` | Full | Allowed if invited/starting listing | Same submission wizard as `/host/onboarding` |
| `/host/properties` | Property Portfolio | `<OwnerRoute allowSupervisor>` | All owned properties | **Assigned Properties Only** | Search/filter listings, status pills, edit link, unit booking toggle (`ownerUnitBookingControl`) |
| `/host/properties/new` | Create Listing | `<OwnerRoute>` | Full | **BLOCKED** (`Host Owner Access Required`) | Full property & unit creation (`OwnerPropertyEditorPage`) |
| `/host/properties/:id/edit` | Edit Listing | `<OwnerRoute>` | Full (owned ID only) | **BLOCKED** (`Host Owner Access Required`) | Edit title, description, amenities, `HostAddOnsEditor`, `HostHouseRules`, `HostLocationPicker`, photos (`mediaUpload`), `manageUnitCatalogue`, `setupUnitInventory` |
| `/host/calendar` | Availability & Pricing Calendar | `<OwnerRoute allowSupervisor>` | Full (owned) | **Assigned Properties Only** (blocks/updates per `availability` permission) | Month/unit availability grid, manual block/unblock dates (`inventoryCommand`, `ownerAvailabilityBlock`), seasonal/day pricing overrides |
| `/host/bookings` | Booking Operations | `<OwnerRoute allowSupervisor>` | Full (owned) | **Assigned Properties Only** (`getSupervisorBookings`) | Approve/reject `pending_request` (`decideBookingRequest`), Guest check-in (`recordSupervisorCheckIn` / `checkInBooking`), check-out (`recordSupervisorCheckOut`), view booking messages |
| `/host/approvals` (alias `/host/approval-center`) | Approval Center | `<OwnerRoute allowSupervisor>` | Approve/Reject Supervisor requests (`reviewBookingApprovalRequest`) | Submit & track booking approval requests (`submitBookingApprovalRequest`, `getOwnerApprovalRequests`) | Drawer/modal decision + reason |
| `/host/earnings` | Earnings & Payouts | `<OwnerRoute>` | Full | **BLOCKED** | Monthly revenue, commission, settled/pending payouts (`hostPayouts`), bank/payout settings |
| `/host/reports` | Host Reports | `<OwnerRoute>` | Full | **BLOCKED** | Occupancy & revenue analytics (`HostReports`), CSV/print summaries |
| `/host/coupons` | Host Coupons | `<OwnerRoute>` | Full | **BLOCKED** | Create, toggle, set expiry/discount/limits (`couponCommand`) |
| `/host/subscription` | Subscription & Trial | `<OwnerRoute>` | Full | **BLOCKED** | Active plan, trial days left, **Upgrade / Checkout** (`subscriptionCheckout`, `verifySubscriptionPayment`), **Cancel Subscription** (`cancelHostSubscription`) |
| `/host/staff` & `/host/properties/:id/staff` | Staff & Supervisor Access | `<OwnerRoute>` | Full | **BLOCKED** | Invite Supervisor (`invitePropertyStaff`), adjust granular permissions (`updatePropertyStaffPermissions`), suspend/revoke (`updatePropertyStaffStatus`) |
| `/invitation/accept` (alias `/staff/invite`) | Staff Invite Accept | Public/Auth | Yes | Yes | Accept invitation inside Host domain |
| `/login`, `/auth/callback`, `/logout` | Portal Auth Gates | Public | `PortalLoginGate` redirects to Entry Login | Same | Cross-domain auth handoff & logout |

---

## 4. Admin Console (`admin.stayco.app` — `adminRouter.tsx`)

All admin routes wrap with `<AdminRoute requiredApp="admin" permission="...">` enforcing custom claims (`staff` roles + `roleDefinitions` permissions).

| Route | Screen Name | Permission Required | Important UI Actions & Integrations |
|---|---|---|---|
| `/` & `/admin` | Admin Overview Dashboard | Authenticated Staff (`admin` app) | KPI cards, pending submissions/bookings/tickets alerts (`adminWorkspace`, `adminOperation`) |
| `/admin/properties` | Property Review Queue | `properties.read` | Filter/search properties, view detail link |
| `/admin/properties/:id` | Property Detail Review | `properties.read` | Inspect full listing/units/documents, Approve/Publish/Suspend/Reject (`adminOperation`) |
| `/admin/properties/:id/edit` | Admin Edit Listing | `properties.review` | Edit property details in `adminMode` |
| `/admin/property-submissions` & `/admin/property-submissions/:id` | Host Onboarding Submissions | `owners.read` | Review `ownerApplications`, approve (triggers property creation & trial via `activateTrialOnPropertyApproval`), request changes, reject |
| `/admin/hosts` (alias `/admin/owners`) & `/admin/owners/:id` | Host Directory & Detail | `owners.read` | Search hosts, view host properties, verify/suspend host |
| `/admin/guests` & `/admin/guests/:id` | Guest Directory & Detail | `guests.read` | Search guests, view profile, bookings, suspend/unsuspend guest |
| `/admin/bookings` & `/admin/bookings/:id` | Booking Oversight | `bookings.read` | Filter bookings across platform, inspect payment/timeline/events, admin cancel/status action |
| `/admin/payments` | Payment Ledger | `payments.read` | Razorpay order/payment IDs, verification status |
| `/admin/refunds` | Refund Queue | `refunds.initiate` | Review `refund_pending` / `unitRefunds`, initiate/approve refunds |
| `/admin/payouts` | Host Payouts | `payouts.manage` | Calculate, queue, mark settled host payouts (`hostPayouts`) |
| `/admin/reconciliation` | Payment Reconciliation | `payments.read` | Compare Razorpay orders/webhooks vs booking states |
| `/admin/subscriptions` | Host Subscriptions | `payments.read` | Active/past-due/cancelled host subscriptions (`subscriptionAdminOperation`) |
| `/admin/trials` | Host Trial Management | `owners.read` | View active trials, extend trial days (`trialAdjustments`) |
| `/admin/staff` (alias `/admin/users`) & `/admin/staff/:id` | Staff Directory | `staff.manage` | Search staff members, inspect profile, assign/update staff roles (`setUserRole`, `adminOperation`) |
| `/admin/roles` | Role & Permission Matrix | `roles.manage` | Configure built-in & `custom_*` role permissions in `roleDefinitions` |
| `/admin/support` & `/admin/support/:id` | Admin Support Oversight | `support.manage` | View/respond/assign/close support tickets |
| `/admin/reports` | Platform Reports | `reports.export` | Generate & export operational/financial reports |
| `/admin/mail-templates` | Email Templates | `properties.review` | View/edit Brevo templates (`manageEmailTemplates`), send test mail (`sendAdminTestEmail`) |
| `/admin/coupons` | Platform Coupons | `settings.manage` | Create/manage platform-wide coupons (`couponCommand`) |
| `/admin/stay-types` | Stay Categories | `settings.manage` | Manage `stayTypes` taxonomy |
| `/admin/service-cities` | Service Cities | `settings.manage` | Enable/disable launch cities (`serviceCities`) |
| `/admin/settings` | Platform Operations Settings | `settings.manage` | Edit global operations settings (`settings`) |
| `/admin/content` | Content Publishing Placeholder | `content.manage` | Displays `AdminUnavailablePage` (`Revisioned content publishing is not configured yet.`) |
| `/admin/audit-logs` | Audit Log Viewer | `audit.read` | Filter `auditLogs` by actor, action, target |
| `/admin/system-health` | System & Outbox Health | `system.emergency_control` | Check `systemJobHealth`, `notificationOutbox` counts, trigger test notifications |

---

## 5. Support Desk (`support.stayco.app` — `supportRouter.tsx`)

All support routes wrap with `<SupportRoute permission="...">`. Attempting `/admin/payouts`, `/admin/refunds`, `/admin/roles`, `/admin/settings` hits `<NotFoundPage />` on `support.stayco.app` or permission denial if accessed via Admin domain.

| Route | Screen Name | Permission Required | Important UI Actions & Integrations |
|---|---|---|---|
| `/` | Support Desk Overview (`SupportDashboardPage`) | `support.manage` | KPI cards (Open, Waiting, Urgent, Resolved), active 8-ticket queue, shortcuts to `/tickets` and `/bookings`, Switch to Admin (hidden unless user also holds admin permissions) or Guest |
| `/tickets` & `/admin/support` | Tickets & Complaints Queue (`AdminSupportPage`) | `support.manage` | Filter by status (`open`, `assigned`, `in_progress`, `waiting_requester`, `escalated`, `resolved`, `closed`), search, priority tags (`adminWorkspace` action `tickets`) |
| `/tickets/:id` & `/admin/support/:id` | Ticket Case Detail (`AdminSupportDetailPage`) | `support.manage` | Update status, assign agent, add internal/customer notes, resolve/escalate dispute, link booking |
| `/bookings` & `/admin/bookings` | Support Booking Lookup (`AdminBookingsPage`) | `bookings.read` | Search/filter bookings across guests & hosts (read-only/support-scoped actions) |
| `/bookings/:id` & `/admin/bookings/:id` | Support Booking Detail (`AdminBookingDetailPage`) | `bookings.read` | Inspect booking timeline, cancellation/refund status, booking messages (`support.manage`) |
| `/login`, `/auth/callback`, `/logout` | Portal Auth Gates | Public | `PortalLoginGate` redirects to Entry Login; cross-domain logout clears Guest + Support |

---

## 6. Cloud Functions & Security Rules Summary (Backend Verification Anchors)

- **Authentication & Cross-Domain Session (`asia-south1`):** `requestEmailOtp`, `verifyEmailOtp`, `requestMobileOtp`, `verifyMobileOtp`, `resolveAuthorizedSession`, `createAuthHandoff`, `exchangeAuthHandoff`, `signOutSession`.
- **Booking, Inventory & Payment (`asia-south1`):** `quoteStay`, `createBooking`, `decideBookingRequest`, `startBookingPayment`, `verifyBookingPayment`, `razorpayWebhook` (HTTP), `expireBookingHolds` (scheduled), `individualBooking` (atomic multi-unit booking + cancel/refund actions), `processIndividualRefunds` (scheduled), `inventoryCommand`, `ownerAvailabilityBlock`, `unitDetails`, `manageUnitCatalogue`, `ownerUnitBookingControl`, `checkInBooking`, `couponCommand`.
- **Subscriptions & Payouts (`asia-south1`):** `subscriptionCheckout`, `verifySubscriptionPayment`, `cancelHostSubscription`, `subscriptionAdminOperation`, `razorpaySubscriptionWebhook` (HTTP), `subscriptionTrialRemindersJob` (scheduled), `hostPayouts`.
- **Staff & Support (`asia-south1`):** `invitePropertyStaff`, `getStaffInvitationDetails`, `acceptPropertyStaffInvitation`, `updatePropertyStaffStatus`, `updatePropertyStaffPermissions`, `getOwnerStaffMembers`, `getOwnerApprovalRequests`, `submitBookingApprovalRequest`, `reviewBookingApprovalRequest`, `recordSupervisorCheckIn`, `recordSupervisorCheckOut`, `getSupervisorAssignedProperties`, `getSupervisorBookings`, `createSupportCase`, `adminWorkspace`, `adminOperation`, `setUserRole`, `serviceCities`.
- **Notifications & Media (`asia-south1`):** `deliverNotificationTask`, `deliverNotificationOutboxJob`, `sendMobilePushOnNotificationCreate`, `queueBookingEmails`, `queuePaymentEmails`, `deliverWorkflowEmails`, `mediaUpload`.
- **Firestore Client Write Lockdowns (`firestore.rules`):** Sensitive collections (`bookingHolds`, `bookingRequests`, `bookings`, `payments`, `unitInventoryDays`, `inventoryHolds`, `inventoryBlocks`, `inventoryAllocations`, `unitRefunds`, `paymentWebhooks`, `authHandoffs`, `auditLogs`, `settings`, `hostSubscriptions`, `subscriptionPayments`) explicitly set **`allow write: if false`** so only trusted Cloud Functions (Admin SDK) can mutate state.
