# 07 – End-to-End, Security, Responsive & Performance Test Plan

> Covers Phases 3, 4, 5, and 6. Record actual observed results in `08_MANUAL_TEST_EXECUTION_TRACKER.md` and `10_PERFORMANCE_MEASUREMENT_TRACKER.md`.

---

## Part A – 20 Real-World End-to-End Scenarios (Phase 3)

| ID | Scenario | Roles & Routes | Preconditions & Data | Exact Steps & Verification Checkpoints | Actual Result | Status | Priority | Evidence |
|---|---|---|---|---|---|---|---|---|
| E2E-01 | Guest Registration & Multi-Auth Login | Anonymous -> Guest (`/login`, `/account/profile`) | Fresh email / test mobile / Google account | 1. Register via Email OTP (`requestEmailOtp` -> `verifyEmailOtp`). 2. Complete onboarding profile if flagged (`profileComplete`). 3. Verify `users/{uid}` role is `guest`. 4. Sign out and re-login via Google & Mobile. | | Not Tested | P0 | |
| E2E-02 | Property Search & Filter Persistence | Guest (`/`, `/search`) | Approved stays across multiple cities | 1. Search by city, check-in/out dates, adults/children. 2. Apply instant-book, price ceiling, stay type, and amenities filters. 3. Pan/click map markers. 4. Copy URL and open in new tab. | | Not Tested | P0 | |
| E2E-03 | Property Detail & Live Availability Quote | Guest (`/properties/:slug`) | `PROP_INSTANT`, `PROP_MULTI_UNIT` | 1. Verify blocked/booked dates cannot be selected. 2. Switch dates/guests and verify `quoteStay` recalculates nights, GST, extra guests, and add-ons cleanly. | | Not Tested | P0 | |
| E2E-04 | Complete End-to-End Instant & Request Booking | Guest (`/checkout/:propertyId`), Host (`/host/bookings`) | `PROP_INSTANT` + `PROP_REQUEST` | 1. Instant stay -> accept House Rules -> pay via Razorpay Test Mode -> confirm `confirmed`/`paid`. 2. Request stay -> submit request (`pending_request`) -> Host approves in `/host/bookings` (`pending_payment`, 15-min hold) -> Guest pays on `/booking/:id`. | | Not Tested | P0 | |
| E2E-05 | Razorpay Payment Success & Booking Confirmation | Guest (`/checkout/:propertyId` -> `/booking/success`) | `PROP_INSTANT` open dates, Razorpay Test Mode | 1. Complete Razorpay test payment. 2. Verify `verifyBookingPayment` marks `status: confirmed`, `paymentStatus: paid`, generates check-in code (`bookingCheckInCodes`), enqueues `notificationOutbox` emails/SMS/WhatsApp independently (booking stays confirmed even if notification provider fails). | | Not Tested | P0 | |
| E2E-06 | Razorpay Payment Failure Handling | Guest (`/checkout/:propertyId` -> `/booking/:id`) | Razorpay Test failure / card decline | 1. Create hold -> launch Razorpay -> choose Failure in Test Mode. 2. Verify booking is NOT marked `confirmed`/`paid`, user can retry before 15-min expiry or cancel cleanly. | | Not Tested | P0 | |
| E2E-07 | Payment Pending (`pending_payment`) Hold State | Guest (`/booking/:id`, `/account/bookings`) | Modal dismissed mid-payment on `PROP_INSTANT` | 1. Close Razorpay modal without paying. 2. Inspect `/account/bookings` and `/booking/:id`. 3. Confirm active 15-min hold blocks overlapping dates until paid or expired, and **Pay Now / Resume** works while hold is valid. | | Not Tested | P0 | |
| E2E-08 | Payment Webhook Delay Recovery | Guest Checkout + Server Webhook (`razorpayWebhook`) | Browser closed right after Razorpay capture, before `verifyBookingPayment` finishes | 1. Simulate slow network or close tab immediately after Razorpay payment success callback. 2. Wait for `razorpayWebhook` delivery (or inspect `/admin/reconciliation` & `/booking/:id`). 3. Verify verified webhook signature transitions booking to `confirmed`/`paid` idempotently. | | Not Tested | P0 | |
| E2E-09 | Duplicate Payment Callback / Replay Idempotency | Client `verifyBookingPayment` + `razorpayWebhook` | Paid `razorpay_payment_id` | 1. Trigger `verifyBookingPayment` twice or replay webhook for an already confirmed payment. 2. Verify **no** duplicate booking, **no** duplicate inventory deduction, and **no** duplicate `notificationOutbox` emails. | | Not Tested | P0 | |
| E2E-10 | Booking Cancellation & Inventory Release | Guest (`/booking/:id`) -> Host (`/host/calendar`) | Confirmed booking (`BOOKING_CONFIRMED_1`) | 1. Guest cancels booking via `BookingCancellationModal`. 2. Check cancellation policy calculation. 3. Verify `availabilityDays` / `unitInventoryDays` release dates cleanly so another guest can search & book those dates. | | Not Tested | P0 | |
| E2E-11 | Refund Processing & `refund_pending` Lifecycle | Guest -> Admin (`/admin/refunds`, `processIndividualRefunds`) | Paid booking cancelled under refundable policy (or paid after hold expiry) | 1. Cancel paid test booking -> verify transition to `refund_pending` / `unitRefunds`. 2. Inspect Admin `/admin/refunds` and `processIndividualRefunds` scheduled run. 3. Verify test refund status transitions cleanly without double-refunding. | | Not Tested | P0 | |
| E2E-12 | Booking Hold Expiry (15-Minute Deadline) | Guest (`/booking/:id`) + Scheduler (`expireBookingHolds`) | Unpaid `pending_payment` hold older than 15 minutes (`holdExpiresAt <= now`) | 1. Create `pending_payment` hold; wait >15 minutes (or trigger `expireBookingHolds` in emulator/staging). 2. Attempt **Pay Now** -> verify `startBookingPayment` rejects with `"This payment window has expired."` 3. Verify dates become bookable again. 4. Verify late payment capture after hold expiry enters `refund_pending` safely rather than double-booking. | | Not Tested | P0 | |
| E2E-13 | Simultaneous Booking Concurrency (Zero Double Booking) | `GUEST_1` & `GUEST_2` (2 browsers side-by-side) | Identical property `PROP_INSTANT`, identical unit & dates | 1. Both guests load `/checkout/:propertyId` for exact same dates & last available unit. 2. Click **Pay Now / Reserve** simultaneously (within 1–2s). 3. Verify Firestore transaction allows **exactly 1** hold/booking to succeed and immediately rejects the second guest cleanly with conflict/unavailable error. | | Not Tested | P0 | |
| E2E-14 | Host Property Creation, Onboarding & Admin Approval | Host (`/host/onboarding`) -> Admin (`/admin/property-submissions/:id`) -> Guest (`/search`) | New draft submission | 1. `HOST_1` submits listing with photos & units -> `ADMIN_1` approves -> verify `activateTrialOnPropertyApproval` & listing appears live on Guest `/search`. 2. `HOST_1` edits price/add-ons in `/host/properties/:id/edit` -> Guest `/properties/:slug` reflects updates. | | Not Tested | P0 | |
| E2E-15 | Host Booking, Calendar Block & Check-in Operations | Host (`/host/calendar`, `/host/bookings`) | `HOST_1` property | 1. Host blocks dates -> Guest cannot book blocked dates. 2. Host unblocks -> Guest books -> Host records arrival check-in (`checkInBooking`) & departure check-out. | | Not Tested | P1 | |
| E2E-16 | Supervisor Property Assignment & Login Routing | Host (`/host/staff`) -> Supervisor (`/invitation/accept` -> `host.stayco.app`) | `HOST_1`, `SUPERVISOR_1` | 1. Host invites `SUPERVISOR_1` for `PROP_INSTANT` only. 2. `SUPERVISOR_1` accepts invite -> signs out -> logs in at `stayco.app/login`. 3. Verify backend routes `SUPERVISOR_1` to `host.stayco.app/host/dashboard` showing `PROP_INSTANT` only. | | Not Tested | P0 | |
| E2E-17 | Supervisor Restricted Access Enforcement | `SUPERVISOR_1` (`host.stayco.app`) | Assigned to 1 property, zero financial perms | 1. Attempt `/host/earnings`, `/host/payouts`, `/host/subscription`, `/host/coupons`, `/host/staff`, `/host/properties/:id/edit`. 2. Attempt unassigned property bookings. 3. Submit approval request -> `HOST_1` approves -> verify execution. | | Not Tested | P0 | |
| E2E-18 | Support Ticket Lifecycle (Intake -> Resolution) | Guest (`/contact` or `/help`) -> Support (`support.stayco.app/tickets/:id`) -> Admin (`/admin/support`) | `GUEST_1`, `SUPPORT_1`, `ADMIN_1` | 1. Guest submits complaint -> `createSupportCase`. 2. `SUPPORT_1` opens `/` & `/tickets`, assigns, adds notes, updates `open -> in_progress -> resolved`. 3. Confirm audit trail & status match in `/admin/support`. | | Not Tested | P1 | |
| E2E-19 | Admin User, Staff Role & Platform Governance | Admin (`admin.stayco.app`) -> Affected User | `ADMIN_1` (`super_admin`) | 1. Suspend disposable guest/host -> verify active session rejects APIs & login blocks. 2. Modify role permissions in `/admin/roles` -> verify target user portal & API access reflect change cleanly. | | Not Tested | P0 | |
| E2E-20 | Cross-Role Booking Status Consistency | Guest (`/booking/:id`), Host (`/host/bookings`), Supervisor (`/host/bookings`), Support (`/bookings/:id`), Admin (`/admin/bookings/:id`) | `BOOKING_CONFIRMED_1` across lifecycle | 1. Track one booking through `pending_request -> pending_payment -> confirmed -> checked_in -> checked_out` (and a second through `confirmed -> cancelled -> refund_pending`). 2. Refresh all 4 role views at each transition and confirm identical status, dates, and zero unauthorized financial leaks. | | Not Tested | P0 | |

---

## Part B – Security & Role Permission Testing Matrix (Phase 4)

> **Rule:** Never treat hidden buttons/menus as authorization. Every check requires testing **direct URL entry** AND verifying **backend Cloud Functions / `firestore.rules`** reject unauthorized calls with `permission-denied` / `unauthenticated`.

| Sec ID | Actor | Attack / Unauthorized Target | Vector (Direct URL / API / Rules) | Expected Enforcement | Actual Result | Status | Priority |
|---|---|---|---|---|---|---|---|
| SEC-01 | Anonymous | Direct access to `host.stayco.app/host/dashboard`, `admin.stayco.app/admin`, `support.stayco.app/tickets` | Address bar navigation | `PortalLoginGate` / `ProtectedRoute` redirects to entry login; zero protected data rendered or returned by Firestore | | Not Tested | P0 |
| SEC-02 | `GUEST_1` | Cross-domain access to Host/Admin/Support routes | Direct URL on `host.*`, `admin.*`, `support.*` & calling `adminWorkspace`, `getOwnerStaffMembers` | UI gate blocks (`OwnerRoute` / `AdminRoute` / `SupportRoute`); Cloud Functions return `permission-denied` | | Not Tested | P0 |
| SEC-03 | `GUEST_1` | Client-side role/token spoofing | Edit `localStorage` / `sessionStorage` / URL `?app=admin` / pass fake `role: "super_admin"` in request payload | Frontend & backend ignore client-supplied role; `verifyActiveSession` relies solely on Auth UID, verified custom claims, and server docs | | Not Tested | P0 |
| SEC-04 | `HOST_1` | IDOR against `HOST_2` property & bookings | Direct URL `/host/properties/<HOST2_PROP>/edit` and `inventoryCommand` / `ownerUnitBookingControl` with `HOST_2` ID | Denied by ownership checks in Cloud Functions & `firestore.rules` (`ownsProperty(...)`) | | Not Tested | P0 |
| SEC-05 | `SUPERVISOR_1` | Direct URL access to Owner financial/admin routes | Direct URLs `/host/earnings`, `/host/reports`, `/host/coupons`, `/host/subscription`, `/host/staff`, `/host/properties/new`, `/host/properties/:id/edit` | `OwnerRoute` shows `"Host Owner Access Required"`; Cloud Functions (`hostPayouts`, `couponCommand`, `cancelHostSubscription`, `getOwnerStaffMembers`) reject with `permission-denied` | | Not Tested | P0 |
| SEC-06 | `SUPERVISOR_1` | Unassigned property snooping & self-approval | Call `getSupervisorBookings(<UNASSIGNED_PROP>)`, `recordSupervisorCheckIn` without perm, or `reviewBookingApprovalRequest` on own request | Server enforces active `propertyStaff` + exact permission + rejects self-approval (`permission-denied`) | | Not Tested | P0 |
| SEC-07 | `SUPPORT_1` | Escalation to Admin Finance / Settings / Staff | Direct URLs `/admin/payouts`, `/admin/refunds`, `/admin/roles`, `/admin/settings`, `/admin/staff`, `/admin/system-health` on `support.*` and `admin.*` | Rejected by `SupportRoute`/`AdminRoute` and backend `adminWorkspace` / `adminOperation` permission checks | | Not Tested | P0 |
| SEC-08 | `GUEST_1` | Direct Firestore client write bypass | Attempt client `setDoc`/`updateDoc` via DevTools on `bookings`, `bookingHolds`, `payments`, `unitInventoryDays`, `authHandoffs`, `hostSubscriptions` | Rejected by `firestore.rules` (`allow write: if false`) | | Not Tested | P0 |
| SEC-09 | Any User | Open redirect & handoff token replay | Pass `?redirect=https://evil.com` on `/login` or replay consumed `/auth/callback?handoff=...` twice | `sanitizeRedirectPath` strips external URLs; `exchangeAuthHandoff` transaction rejects already-consumed/expired handoff | | Not Tested | P0 |
| SEC-10 | Revoked / Suspended User | Stale session reuse across subdomains | `ADMIN_1` suspends user or triggers `signOutSession`; user keeps second tab open on Host/Guest and calls protected API or focuses tab | `verifyActiveSession` rejects revoked/disabled user; client focus listener forces `getIdTokenResult(true)` & sign-out | | Not Tested | P0 |

---

## Part C – Responsive Manual Testing Matrix (Phase 5)

Test every primary role screen in Chrome DevTools Device Toolbar (plus real mobile verification):
- **Viewports:** Desktop `1920x1080`, Desktop `1366x768`, Tablet `768x1024`, Mobile `390x844`, Mobile `360x800`, and **Mobile Landscape** (`844x390` / `800x360`).

| Resp ID | Role & Screens Covered | Viewports | Inspection Checklist (Verify Zero Defects) | Actual Result | Status | Priority |
|---|---|---|---|---|---|---|
| RSP-01 | Guest (`/`, `/search`, `/properties/:slug`, `/checkout/:propertyId`, `/booking/:id`, `/login`) | All 6 viewports | 1. Zero horizontal page overflow (`document.documentElement.scrollWidth <= innerWidth`). 2. Hero search & date pickers usable at `360x800`. 3. Gallery/cards `<img>` scale without distortion. 4. Touch targets (`>= 44px`) unobstructed; Razorpay modal & House Rules dialog scroll cleanly on `844x390` landscape. | | Not Tested | P0 |
| RSP-02 | Host (`/host/dashboard`, `/host/properties`, `/host/properties/:id/edit`, `/host/calendar`, `/host/bookings`, `/host/earnings`, `/host/staff`) | All 6 viewports | 1. Sidebar collapses cleanly to mobile drawer (`OwnerShell`) below `lg`. 2. Calendar grid & bookings table scroll horizontally inside container (not breaking page shell). 3. Check-in/Check-out buttons and onboarding steps fit `360x800` & landscape. | | Not Tested | P1 |
| RSP-03 | Supervisor (`/host/dashboard`, `/host/bookings`, `/host/calendar`, `/host/approvals`) | `768x1024`, `390x844`, `360x800`, Landscape | 1. Operational cards, Check-in dialogs, and Approval Request forms readable without truncated labels or clipped buttons on small mobile screens. | | Not Tested | P1 |
| RSP-04 | Admin (`/admin`, `/admin/properties`, `/admin/bookings`, `/admin/payouts`, `/admin/roles`) | `1920x1080`, `1366x768`, `768x1024`, `390x844` | 1. Data-heavy tables provide clean horizontal table scroll containers & sticky/readable headers. 2. Role permission checkboxes & property review drawers remain usable on tablet/mobile. 3. Search input & account dropdown never clip in `AdminLayout`. | | Not Tested | P1 |
| RSP-05 | Support (`/`, `/tickets`, `/tickets/:id`, `/bookings`, `/bookings/:id`) | `1366x768`, `768x1024`, `390x844`, `360x800`, Landscape | 1. Ticket queue filters, status badges, and case reply forms wrap cleanly. 2. Booking lookup detail dialog/drawer remains actionable on mobile browser. | | Not Tested | P1 |

---

## Part D – Chrome DevTools, Lighthouse & Backend Performance Plan (Phase 6)

### 1. Client SLA Targets & Environment Rules
> Clearly separate **local measurements** (`vite preview` / local emulators — offline assets only) from **live staging/production measurements** (`https://stayo-staging*.web.app` over real network, with `100–200` property catalog scale). **Do not report offline local timings as production SLA compliance.**

| Metric / API | Client Target (Phase 1: ~100–200 properties) | Tool / Measurement Method |
|---|---|---|
| **LCP (p75)** | `<= 2.5 s` | Chrome DevTools Performance / Lighthouse (Mobile + Desktop) |
| **CLS** | `< 0.1` | Lighthouse & DevTools Layout Shift tracks |
| **INP** | `<= 200 ms` | DevTools Performance Interaction trace (filter clicks, OTP submit, calendar block) |
| **Search & Discovery** | `p95 <= 500 ms` | DevTools Network XHR/Fetch + Firestore query timing on `/search` |
| **Availability Check (`quoteStay` / `unitDetails`)** | `p95 <= 500 ms` | DevTools Network timing on `/properties/:slug` & date change |
| **Booking Hold (`createBooking` / `individualBooking`)** | `p95 <= 1.0 s` | DevTools Network + Cloud Run HTTP `latency` in `stayo-staging` logs |
| **Payment Verification (`verifyBookingPayment`)** | `< 2.0 s` | DevTools Network + Cloud Run `verifybookingpayment` log latency |
| **Critical API Success Rate** | `>= 99.9%` | Staging load/smoke summary + Cloud Run `5xx` error count (`0` unexpected) |

### 2. Per-Screen Frontend DevTools & Lighthouse Procedure
Execute on clean Incognito window against built staging URLs (`stayo-staging*.web.app`), repeating **Cold Cache** and **Warm Cache**:
1. **Guest Home (`/`) & Search (`/search`) & Property Detail (`/properties/:slug`) & Checkout (`/checkout/:propertyId`):**
   - Run **Lighthouse** (Performance, Accessibility, Best Practices).
   - Check **Network** tab (`Disable cache` checked for Cold): total transferred KB, largest JS chunk sizes, image optimization (no unresized multi-MB assets), repeated identical queries, failed `4xx/5xx` requests.
   - Check **Performance** panel: flag Long Tasks `> 50 ms`, excessive re-renders on date/filter typing, JS heap memory growth when browsing 10+ listings back-and-forth.
2. **Auth Handoff (`/login` -> `/auth/callback?handoff=...` -> `/host/dashboard`):**
   - Measure total wall-clock ms from clicking Verify OTP to `/host/dashboard` interactive paint (cold container vs warm container). Verify `getSupervisorAssignedProperties` executes at most **once** per mount/TTL window and no `zod` / unrelated admin bundles preload on Guest `/`.
3. **Host Dashboard & Calendar (`/host/dashboard`, `/host/calendar`), Admin Console (`/admin`, `/admin/bookings`), Support Desk (`/`, `/tickets`):**
   - Check Firestore query payloads, cursor/limit usage, initial JS transferred, and memory stability while switching 5+ tabs sequentially.

### 3. Backend Performance Checks (`stayo-staging` Cloud Logging & Firestore Usage)
For each critical flow, inspect Google Cloud Logging (`resource.type=cloud_run_revision`) and record Cold vs Warm `httpRequest.latency` in `10_PERFORMANCE_MEASUREMENT_TRACKER.md`:
- `quoteStay` & `unitDetails` (availability lookups)
- `createBooking` & `individualBooking` (atomic 15-min inventory holds under concurrent attempts)
- `startBookingPayment` & `verifyBookingPayment` & `razorpayWebhook`
- `verifyEmailOtp`, `verifyMobileOtp`, `exchangeAuthHandoff` (login & cross-domain handoff)
- `getSupervisorAssignedProperties`, `getSupervisorBookings`, `adminWorkspace` (dashboard loading)
- Flag any function showing **cold-start > 3s**, **Firestore N+1 loops**, or **cross-region (`asia-south1` <-> `nam5`) sequential bottlenecks**.
