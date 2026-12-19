# 10 – Performance Measurement Tracker

> **Important:** Clearly mark whether each row was measured on **Local (`vite preview` / Emulator)** or **Live Staging (`stayo-staging*.web.app`)**. Never extrapolate local offline metrics as staging/production compliance.

---

## 1. Frontend Screen Performance Log (Chrome DevTools + Lighthouse)

| Perf ID | Role / App | Route | Environment (`local-preview` / `stayo-staging`) | Cache (`Cold` / `Warm`) | Viewport (`Desktop` / `Mobile`) | LCP (ms) [Target <= 2500] | FCP (ms) | CLS [Target < 0.1] | INP (ms) | JS Transferred (KB) | Largest Asset / Long Tasks (>50ms) | Failed / Duplicate Requests | Lighthouse Perf Score | Tester & Date | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| PRF-01 | Guest | `/` | | Cold | Mobile | | | | | | | | | | Not Tested |
| PRF-02 | Guest | `/` | | Cold | Desktop | | | | | | | | | | Not Tested |
| PRF-03 | Guest | `/search?location=Hyderabad` | | Warm | Mobile | | | | | | | | | | Not Tested |
| PRF-04 | Guest | `/properties/:slug` | | Cold | Mobile | | | | | | | | | | Not Tested |
| PRF-05 | Guest | `/checkout/:propertyId` | | Warm | Mobile | | | | | | | | | | Not Tested |
| PRF-06 | Auth | `/login` -> `/auth/callback` -> `/host/dashboard` | | Warm | Desktop | | | | | | | | | | Not Tested |
| PRF-07 | Host | `/host/dashboard` | | Warm | Desktop | | | | | | | | | | Not Tested |
| PRF-08 | Host | `/host/calendar` | | Warm | Desktop | | | | | | | | | | Not Tested |
| PRF-09 | Supervisor | `/host/dashboard` & `/host/bookings` | | Warm | Mobile | | | | | | | | | | Not Tested |
| PRF-10 | Admin | `/admin` & `/admin/bookings` | | Warm | Desktop | | | | | | | | | | Not Tested |
| PRF-11 | Support | `/` & `/tickets` | | Warm | Desktop | | | | | | | | | | Not Tested |

---

## 2. Backend & Critical API Latency Log (`asia-south1` -> `stayo-staging`)

| API / Flow | Function Name | Environment | Target SLA | Cold Start Latency (ms) | Warm Latency p50 (ms) | Warm Latency p95 (ms) | Error / 5xx Count | Firestore Reads / N+1 Notes | Tester & Date | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| Search / Discovery | Firestore `properties` query | | `<= 500 ms` p95 | | | | | | | Not Tested |
| Availability / Quote | `quoteStay` | | `<= 500 ms` p95 | | | | | | | Not Tested |
| Multi-Unit Availability | `unitDetails` | | `<= 500 ms` p95 | | | | | | | Not Tested |
| Booking Hold (Whole) | `createBooking` | | `<= 1000 ms` p95 | | | | | | | Not Tested |
| Booking Hold (Unit) | `individualBooking` | | `<= 1000 ms` p95 | | | | | | | Not Tested |
| Payment Order Start | `startBookingPayment` | | `< 1500 ms` | | | | | | | Not Tested |
| Payment Verification | `verifyBookingPayment` | | `< 2000 ms` | | | | | | | Not Tested |
| Email OTP Send/Verify | `requestEmailOtp` / `verifyEmailOtp` | | `< 2000 ms` warm | | | | | | | Not Tested |
| Mobile OTP Send/Verify | `requestMobileOtp` / `verifyMobileOtp` | | `< 2000 ms` warm | | | | | | | Not Tested |
| Cross-Domain Exchange | `exchangeAuthHandoff` | | `< 2000 ms` warm | | | | | | | Not Tested |
| Supervisor Properties | `getSupervisorAssignedProperties` | | `< 1500 ms` warm | | | | | | | Not Tested |
| Admin Workspace Queue | `adminWorkspace` | | `< 1500 ms` warm | | | | | | | Not Tested |

---

## 3. Memory & Sustained Navigation Checks

| Check ID | Flow (e.g., Browse 10 properties, Switch 5 Host tabs) | Start JS Heap (MB) | End JS Heap (MB) | Long Tasks Observed | Pass/Fail Notes |
|---|---|---|---|---|---|
| MEM-01 | Guest Storefront -> Search -> 5 Property Pages -> Back | | | | |
| MEM-02 | Host Dashboard <-> Calendar <-> Bookings <-> Properties | | | | |
| MEM-03 | Admin Overview <-> Bookings <-> Payments <-> Audit | | | | |
