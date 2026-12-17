# StayCo – Actual Browser Execution Report (Public + Guest + Supervisor Live QA)

> **Execution Scope:** Chrome DevTools (`chrome_devtools`) execution across `https://localhost:8443`, `http://localhost:8443`, and deployed staging `https://stayo-staging*.web.app`, including authenticated **Guest + Supervisor** (`labhanaganesh8@gmail.com`) read-only & security checks.
> **Rules Enforced:** Zero application source edits, zero production access, zero real payments, zero OTP values recorded, zero destructive mutations.

---

## 1. Browser Connection & Environment Summary

- **Browser Connection Status (`chrome_devtools`):** **PASS — Active & Working.**
- **Application Environment:**
  - Local project: `C:\Users\lgane\stayco-monrep`, `.env` connects to **Firebase Staging (`stayo-staging`)** (`VITE_USE_FIREBASE_EMULATORS=false`), Razorpay **Test Mode** (`rzp_test_U9cG***`).
  - `https://localhost:8443`: **FAIL (`net::ERR_SSL_PROTOCOL_ERROR`)** — local Vite runs HTTP (`http://localhost:8443`), not TLS.
  - `http://localhost:8443` & Deployed Staging (`stayo-staging.web.app`, `stayo-staging-host.web.app`, `stayo-staging-admin.web.app`, `stayo-staging-support.web.app`): **PASS**.

---

## 2. Execution Summary Counts

| Category | Executed | PASS | FAIL | UI ISSUE | SLOW | BLOCKED (No Creds / Approval) |
|---|---:|---:|---:|---:|---:|---|
| **Precheck & Route/Guard Discovery (Phases 0–1)** | 22 | 21 | 1 | 0 | 0 | 0 |
| **Guest Auth, Discovery, Account, Checkout UI (Phase 2)** | 13 | 12 | 1 | 0 | 0 | Checkout Razorpay payment write (`2.5`), Booking Cancel/Refund writes (`2.6`) |
| **Supervisor Operational & Direct-URL Security (Phase 4)** | 15 | 14 | 1 | 0 | 0 | Supervisor Check-in/out & Approval submit writes (read-only rule) |
| **Host, Support, Admin, Cross-Role E2E, Double Booking (Phases 3, 5, 6, 7, 8)** | 0 | 0 | 0 | 0 | 0 | **BLOCKED** — No Host, Support, or Admin test accounts provided yet |
| **Responsive Matrix (Phase 9 — Public 5 screens × 6 + Supervisor 3 × 4)** | 42 | 39 | 0 | 3 | 0 | Authenticated Host/Admin/Support/Guest Account viewports |
| **Performance Traces (Phase 10 — Public + Supervisor Dashboard)** | 9 | 6 | 0 | 0 | 3 | Host/Admin/Support dashboards |

*(ZERO `NOT TESTED` or `BLOCKED` cases are counted as `PASS`.)*

---

## 3. Authenticated Supervisor + Guest Actual Results (`labhanaganesh8@gmail.com`)

### A. OTP Sign-In, Cross-Domain Handoff & Sign-Out (`Phase 2.4`)
- `requestEmailOtp` on `https://stayo-staging.web.app/login`: **PASS** (`200`, `7,815 ms`, `0` console errors; [OTP screen](file:///C:/Users/lgane/.gemini/antigravity/brain/a35ea583-67da-4715-8454-1ee865b920bc/.system_generated/steps/889\media_0.png)).
- Email OTP submit -> Cross-domain redirect (`stayo-staging.web.app/login` -> `stayo-staging-host.web.app/auth/callback` -> `/host/dashboard`): **PASS (SLOW)** — all `200`, `0` console errors; `exchangeAuthHandoff` `7,383 ms`, `getSupervisorAssignedProperties` `4,247 ms`, `getSupervisorBookings` `5,014 ms`, `getOwnerApprovalRequests` `5,458 ms`, `~18.9s` from `/auth/callback` load ([dashboard screenshot](file:///C:/Users/lgane/.gemini/antigravity/brain/a35ea583-67da-4715-8454-1ee865b920bc/.system_generated/steps/919/media_0.png)).
- Host/Supervisor -> Guest Switch (`Personal Bookings` menu item -> `stayo-staging.web.app/auth/callback` -> `/account/bookings`): **PASS** (`exchangeAuthHandoff` `4,558 ms`, `0` console errors).
- Cross-Domain Sign-Out (`stayo-staging-host.web.app/host/dashboard` -> `Sign out` -> `stayo-staging.web.app/logout?reason=signed_out` -> `/`): **PASS WITH ISSUES**:
  - Direct URLs `/host/dashboard` and `/account/bookings` after sign-out cleanly redirect to `/login`.
  - **Console 400 (`TOKEN_EXPIRED`):** `accounts:lookup` returns `400` during `/logout?reason=signed_out` because `signOutSession` already revoked the server token.
  - **Browser Back bfcache issue:** Pressing Browser Back from `stayo-staging.web.app/` returns to `stayo-staging-host.web.app/host/dashboard` showing a **stuck loading skeleton** (no data leaked, [bfcache screenshot](file:///C:/Users/lgane/.gemini/antigravity/brain/a35ea583-67da-4715-8454-1ee865b920bc/.system_generated/steps/1293/media_0.png)).

### B. Supervisor Application & Security (`Phase 4`)
- **Sidebar & Isolation:** Only `SUPERVISOR OPERATIONS` (`Dashboard`, `My Properties`, `Bookings`, `Calendar`, `Approval Requests`) + `ACCOUNT & GUEST` shown; financial/staff routes completely hidden.
- **`/host/dashboard`:** **PASS** (`Assigned Properties: 1`, `0` console/network errors).
- **`/host/properties`:** **PASS (Minor Data Note)** — Shows only assigned `Vruksha Vihaar Nature Stay` (`Mango County` excluded), but card summary displays `2 guests, 1 bed, 1 bath` instead of `20 guests / 3 beds / 3 baths` ([screenshot](file:///C:/Users/lgane/.gemini/antigravity/brain/a35ea583-67da-4715-8454-1ee865b920bc/.system_generated/steps/929/media_0.png)).
- **`/host/bookings`:** **PASS** — Shows 37 reservations (`24` confirmed upcoming, `1` cancelled, `12` expired without status badge) with operational guest info and **zero** owner bank/settlement fields.
- **`/host/calendar`:** **FAIL (`P1` Permission Bug)** — Console error `Uncaught (in promise) FirebaseError: Missing or insufficient permissions.`; property header falls back to `"StayCo Stay"` (`selectOptions: []`), showing all Dec 16–31 dates as `"AVAILABLE"` with `0` booked/blocked cells ([calendar bug screenshot](file:///C:/Users/lgane/.gemini/antigravity/brain/a35ea583-67da-4715-8454-1ee865b920bc/.system_generated/steps/951/media_0.png)).
- **`/host/approvals`:** **PASS** — Filter `All (1)` displays rejected `CREATE BOOKING` (`ID: SGorOfOR`).
- **Direct-URL Financial & Cross-Portal Security (`PASS`):**
  - `/host/earnings` ([screenshot](file:///C:/Users/lgane/.gemini/antigravity/brain/a35ea583-67da-4715-8454-1ee865b920bc/.system_generated/steps/982/media_0.png)), `/host/reports`, `/host/coupons`, `/host/subscription`, `/host/staff`, `/host/properties/new` ALL showed `Host Owner Access Required` with zero leaked API calls/data.
  - Direct visits to `stayo-staging-admin.web.app/admin` & `stayo-staging-support.web.app/tickets` cleanly rejected unauthorized access and returned back to `host.stayco.app/host/dashboard`.

### C. Guest Account & Checkout UI Summary (`Phase 2.5 Read-Only & Phase 2.6`)
- **Notifications (`6 unread`):** **PASS** (rendered cleanly).
- **`/account/bookings`:** **PASS** (16 bookings persisted across reload: 12 confirmed, 4 expired; lacks Upcoming/Past/Cancelled tabs in this shell, [screenshot](file:///C:/Users/lgane/.gemini/antigravity/brain/a35ea583-67da-4715-8454-1ee865b920bc/.system_generated/steps/1146/media_0.png)).
- **`/account/profile`:** **PASS** (`Ganesh Labhana`, `GU0000008`, `8179117916`, validation & reload persistence verified, [screenshot](file:///C:/Users/lgane/.gemini/antigravity/brain/a35ea583-67da-4715-8454-1ee865b920bc/.system_generated/steps/1178/media_0.png)).
- **`/account/wishlist`:** **PASS** (`Vruksha Vihaar Nature Stay`).
- **`/booking/iu_75ea78b232f60aa72d499dc360065bdf`:** **PASS** (`2612152121001`, check-in code `154829`, `₹5,400 + ₹1,000 = ₹6,400 Paid`, `Message Host` & `Cancel` modals open/dismiss safely, [screenshot](file:///C:/Users/lgane/.gemini/antigravity/brain/a35ea583-67da-4715-8454-1ee865b920bc/.system_generated/steps/1203/media_0.png)).
- **`/booking-invoice` (`STAYCO-INV-2612152121001`):** **FAIL (`P1`/`P2` Math Discrepancy Bug)** — `1 BHK Cottage — 1 night` displays **`₹5,424`** (`+ ₹1,000 Early Check-in = Taxable Subtotal ₹6,424`) while `Total Amount` is **`₹6,400`** (`₹24` mismatch against confirmation total).
- **`/checkout/vrukshavihaar` (Read-Only Summary):** **PASS (Minor UX Note)** — Guest details (`Ganesh Labhana`, `labhanaganesh8@gmail.com`, `8179117916`), `2N · ₹11,880` summary, Razorpay/SSL badges rendered ([screenshot](file:///C:/Users/lgane/.gemini/antigravity/brain/a35ea583-67da-4715-8454-1ee865b920bc/.system_generated/steps/1246/media_0.png)); invalid coupon `INVALIDCODE99` triggered `[400]` and leaked raw `[400]` in error text (`"This coupon is not valid. [400]"`).

---

## 4. Complete Prioritized Bug List Discovered So Far (Ready to Fix One by One)

| Bug ID | Priority | Screen / Route | Observed Defect |
|---|---|---|---|
| **BUG-01** | **P1** | Supervisor `/host/calendar` | `FirebaseError: Missing or insufficient permissions.`; property header falls back to `"StayCo Stay"` (`selectOptions: []`), falsely displaying all dates `AVAILABLE` with `0` booked/blocked cells. |
| **BUG-02** | **P1** | Guest `/booking-invoice` | `₹24` tax/line-item mismatch (`1 BHK Cottage` renders `₹5,424`, `Taxable Subtotal: ₹6,424`, `CGST/SGST: ₹0`, yet `Total Amount: ₹6,400`). |
| **BUG-03** | **P2** | Tablet `768x1024` `/` & `/search` | `SearchBar` horizontal layout overflows card by `55px` clipping `Search` button and squishing `DESTINATION` input to `85px` (`"W"`). |
| **BUG-04** | **P2 (SLOW)** | Staging `/search` & `/properties/:slug` | Staging CDN LCP hits `4,322 ms` (`/search`) and `4,376 ms` (`/properties/vrukshavihaar`), exceeding `<= 2.5s` target due to duplicate `serviceCities` (`445 + 1,687 ms`), slow `unitDetails` (`1,075–2,335 ms`), and 7–10 Firestore `Listen` calls. |
| **BUG-05** | **P2 (SLOW)** | OTP Handoff & `/host/dashboard` | `requestEmailOtp` (`7,815 ms` cold), `exchangeAuthHandoff` (`7,383 ms` on login / `4,558 ms` switch), Supervisor dashboard reload `LCP 5,435 ms` (`getSupervisorAssignedProperties` `1,740–4,247 ms` -> `getSupervisorBookings` `2,089–5,014 ms`), plus `/login` eagerly loading `firebase-firestore` (`126 KB`). |
| **BUG-06** | **P2** | Cross-Domain Sign-Out & Back Button | `/logout?reason=signed_out` fires `accounts:lookup` `400 TOKEN_EXPIRED` after `signOutSession` revokes token; pressing Browser Back after sign-out loads `/host/dashboard` from Chrome `bfcache` stuck on loading skeleton instead of redirecting to login. |
| **BUG-07** | **P2** | Local Dev `https://localhost:8443` | TLS check fails `net::ERR_SSL_PROTOCOL_ERROR` because Vite dev server uses plain HTTP (`http://localhost:8443`). |
| **BUG-08** | **P3** | `/host/properties` (Supervisor) | Card capacity summary displays `2 guests, 1 bed, 1 bath` instead of property capacity `20 guests / 3 beds / 3 baths`. |
| **BUG-09** | **P3** | `/host/bookings` & `/host/calendar` | 12 expired bookings lack a status badge on `/host/bookings`; `/host/calendar` truncates `"AVAILABLE"` to `"AV..."` at `360x800`. |
| **BUG-10** | **P3** | `/checkout`, `/search`, Gallery Lightbox, Mobile | Checkout coupon error shows raw `[400]` suffix (`"This coupon is not valid. [400]"`); empty `/search` leaves `"Load more stays"` visible; photo lightbox caption clips at `660px`/`390px` heights; `360x800` native `mm/dd/yyyy` clips icon; some secondary pills/buttons are `32–38px` tall; `/account/bookings` lacks Upcoming/Past/Cancelled tabs in multi-role Supervisor shell. |
