# Guest Positive & Negative Test Results (Phases 0, 2, 3, 4, 5, 16, 17, 22)

## Phase 0 – Environment & Readiness

| Test ID | Module | Scenario | Type | Preconditions | Steps | Expected | Actual | Status | Evidence | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| ENV-01 | Environment | Local URL `https://localhost:8443` check | Negative | Vite local server running on port 8443 | Navigate Chrome to `https://localhost:8443` | Trusted HTTPS or clear protocol report | Failed with `net::ERR_SSL_PROTOCOL_ERROR` (Vite serves plain HTTP locally) | **FAIL** | Chrome nav log (`cc87d785`) | P3 |
| ENV-02 | Environment | Local HTTP `http://localhost:8443` startup | Positive | `guest-web` Vite server on port 8443 | Open `http://localhost:8443/` | Loads Homepage HTTP 200 | Loaded `"Curated private stays in India | StayCo"`, HTTP 200 | **PASS** | `cc87d785` | — |
| ENV-03 | Environment | Connected Firebase & Razorpay mode identification | Positive | Inspect `.env` and live requests | Inspect IndexedDB, `localStorage`, Cloud Function hosts, `.env` keys | Staging Firebase (`stayo-staging`), Razorpay TEST (`rzp_test_`) | Confirmed `stayo-staging`, `serviceCities [200]`, `rzp_test_U9c...` | **PASS** | `.env` + DevTools storage | — |
| ENV-04 | Environment | Console & initial network errors on `/` | Positive | Fresh unauthenticated Chrome session | Check Chrome console & network `>= 400` | Clean startup without JS crashes | 1 asset 404 (`GET /favicon.ico 404`), 0 JS exceptions, 0 API errors | **PASS** | Chrome console (`cc87d785`) | P3 |
| ENV-05 | Environment | Signed-in Staging Account Availability | Positive | Existing Chrome session on `stayo-staging.web.app` | Check Guest account `GU0000008` | Verified staging Guest account available for read-only inspection | Signed in as `Ganesh Labhana` (`GU0000008`) cleanly | **PASS** | `cceb3774` | — |

---

## Phase 2 – Homepage & Discovery

| Test ID | Module | Scenario | Type | Preconditions | Steps | Expected | Actual | Status | Evidence | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| HOME-01 | Homepage | Logo navigation & reload | Positive | Open `/search`, click StayCo logo, hard reload `/` | Navigate & click logo; run `reload(ignoreCache)` | Navigates back to `/` and rehydrates cleanly | Returned to `/`, HTTP 200, stays loaded cleanly | **PASS** | `cc87d785` | — |
| HOME-02 | Homepage | Featured property cards & image integrity | Positive | Load `/` | Inspect cards and check `complete && naturalWidth > 0` across all `<img>` | All featured cards show info & valid images | 2 stays (`Vruksha Vihaar Nature Stay` ₹5,000, `Mango County And Events` ₹10,000); 9/9 images loaded | **PASS** | Chrome screenshot | — |
| HOME-03 | Homepage | Nav & Footer navigation links | Positive | Load `/` | Navigate `/search`, `/login`, `/about`, `/cancellation-policy` | Valid destination pages render without errors | All 4 routes rendered expected headings with 0 runtime errors | **PASS** | `cc87d785` | — |
| HOME-04 | Homepage | Positive destination search submit | Positive | On `/` | Enter `Hyderabad`, adults `2`, click Search | Navigates to `/search?destination=Hyderabad&...` | Navigated to `/search?destination=Hyderabad&guests=2&view=grid&adults=2` | **PASS** | `cc87d785` | — |
| HOME-05 | Homepage | Empty destination submit | Negative | On `/` | Leave destination empty, submit Search | Handles gracefully without crash | Navigated to `/search?guests=2&view=grid&adults=2`, shows all 2 stays | **PASS** | `cc87d785` | — |
| HOME-06 | Homepage | Unsupported destination search (`AtlantisNowhere999`) | Negative | On `/` | Search `"AtlantisNowhere999"` | Clear no-result UI without error | Rendered `"No properties found in AtlantisNowhere999..."` + `"Reset search"` | **PASS** | `cc87d785` | — |
| HOME-07 | Homepage | Past check-in date (`2026-12-10`) | Negative | Today `2026-12-20` on `/` | Input past date & submit | Validation blocks submission | Native HTML5 validation blocked (`min="2026-12-20"`, `"Value must be 12/20/2026 or later."`) | **PASS** | `cc87d785` | — |
| HOME-08 | Homepage | Check-out before Check-in (`2026-12-26` / `2026-12-24`) | Negative | On `/` | Enter check-out earlier than check-in & submit | Validation error blocks or warns user | `#stay-check-out` kept `min="2026-12-20"`; submit silently dropped both dates and navigated without warning | **FAIL** | `cc87d785` | P2 |
| HOME-09 | Homepage | Same-day Check-in = Check-out (`2026-12-26` = `2026-12-26`) | Negative | On `/` | Set equal dates & submit | Validation feedback or explicit same-day flow | Silently dropped both dates with zero validation error & navigated to `/search` | **FAIL** | `cc87d785` | P2 |
| HOME-10 | Homepage | Guest count `0`, `-1`, `99` | Negative | On `/`, `/search` | Click stepper minus below 2; open `/search?guests=0` and `/search?guests=99` | UI stepper blocks <2; URL params handled safely | Stepper disabled at 2 (`"Minimum adults reached"`); `guests=99` showed 0 stays cleanly; `guests=0` showed 2 stays without crash | **PASS** | `cc87d785` | — |

---

## Phase 3 – Property Search, Filters & Sorting (`/search`)

| Test ID | Module | Scenario | Type | Preconditions | Steps | Expected | Actual | Status | Evidence | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| SRCH-01 | Search | City search (`Hyderabad`) & active city (`Hanamkonda`) | Positive | Open `/search` | Search `Hyderabad`, then `"  Hanamkonda  "` | Matching stays update accurately | `Hyderabad`: 0 stays nearby; `"  Hanamkonda  "`: normalized heading `"Hanamkonda • 2 stays available"` | **PASS** | `steps/211/media_0.png` | — |
| SRCH-02 | Search | Leading/trailing spaces (`"  Hyderabad  "`) | Negative | On `/search` | Search `"  Hyderabad  "` | Trimmed cleanly | Breadcrumb/heading normalized to `Hyderabad` | **PASS** | `cc87d785` | — |
| SRCH-03 | Search | Special characters (`"!@#$"%`) & unknown city (`NonExistentCityXYZ`) | Negative | On `/search` | Submit special chars & unknown city | Safe empty-state message without crash | Rendered `"No properties found in !@#$%..."` & `"No stays match that search"` | **PASS** | `cc87d785` | — |
| SRCH-04 | Search | Price range filter (`₹7k–₹15k`) | Positive | On `/search` with 2 stays | Apply price filter | Count & cards filter accurately | Updated `2 -> 1` (`Mango County And Events`, ₹10,000) | **PASS** | `cc87d785` | — |
| SRCH-05 | Search | Bedrooms (`4+`), Property Type (`Villa`), Amenity (`Pool`) | Positive | On `/search` | Apply each filter and observe result count | Accurate filtering per attribute | Bedrooms `4+`: `1`; Type `Villa`: `0` empty state; Amenity `Pool`: `2` | **PASS** | `cc87d785` | — |
| SRCH-06 | Search | Clear all filters | Positive | Filtered state on `/search` | Click `"Clear all"` | Resets URL and restores full results | URL reset to `/search?view=grid`, count restored to `2` | **PASS** | `cc87d785` | — |
| SRCH-07 | Search | Sorting (`Price: low to high` & `Price: high to low`) | Positive | On `/search` with 2 stays | Switch sort dropdown both ways | Card order reverses cleanly (`₹5,000`/`₹10,000`) | Low->High ordered #1 ₹5,000 / #2 ₹10,000; High->Low reversed | **PASS** | `cc87d785` | — |

---

## Phase 4 – Property Details & GST Card (`/properties/vrukshavihaar`)

| Test ID | Module | Scenario | Type | Preconditions | Steps | Expected | Actual | Status | Evidence | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| PROP-01 | Details | Title, description, location, directions & map | Positive | Navigate to `/properties/vrukshavihaar?checkIn=2026-12-26&checkOut=2026-12-28&guests=2` | Inspect page metadata | Complete details, map trigger, directions shown | All rendered (`Vruksha Vihaar Nature Stay`, Hanamkonda, Telangana, directions, interactive map) | **PASS** | `steps/350/media_0.png` | — |
| PROP-02 | Details | Photo gallery lightbox & next/close navigation | Positive | On property page | Open `"Show all 4 photos"`, navigate `2 -> 3`, close | Smooth image navigation | Lightbox navigated `Photo 2 of 4 -> Photo 3 of 4` & closed cleanly | **PASS** | `cc87d785` | — |
| PROP-03 | Details | Amenities, occupancy, rules, policy & reviews | Positive | On property page | Inspect sections | Accurate policies & limits visible | Check-in `12:00`, Check-out `10:00`, 20 max guests, Strict Cancellation, 8 amenities, Reviews visible | **PASS** | `cc87d785` | — |
| PROP-04 | Details | Unit selection + `"Your selection"` GST breakdown | Positive | On property page with valid dates | Select `1 BHK Cottage`, then add `2 BHK Cottage` | Clear itemized subtotal + GST + total | Single: ₹12,000 + ₹960 Est. GST (8%) = ₹12,960; Multi: ₹40,800 + ₹3,264 (8%) = ₹44,064. *(Note: unauthenticated preview card shows flat 8% even on ₹14,400/night tariff tier)* | **FAIL** (Minor accuracy gap on preview) | `steps/420/media_0.png` | P2 |
| PROP-05 | Details | Invalid / unpublished property (`/properties/nonexistent-property-99999`) | Negative | Navigate directly to invalid slug | Load `/properties/nonexistent-property-99999` | Friendly unavailable page, 0 console errors | Rendered `"This stay is not available"` + `"Browse stays"`, 0 errors | **PASS** | `steps/441/media_0.png` | — |

---

## Phase 5, 16, 17 & 22 – Authentication Validation, Profile, Wishlist & Offline Recovery

| Test ID | Module | Scenario | Type | Preconditions | Steps | Expected | Actual | Status | Evidence | Severity |
|---|---|---|---|---|---|---|---|---|---|---|
| AUTH-01 | Auth | `/login` renders Email, Mobile OTP & Google + Recovery links | Positive | Open `/login` | Inspect auth controls | All 3 methods + `/forgot-password` present | Email OTP, Mobile OTP (`+91`), Continue with Google, Recover account rendered | **PASS** | `cc87d785` | — |
| AUTH-02 | Auth | Negative client validation (empty email, invalid email `"notanemail"`, empty mobile, `"123"`, `"abcdef"`) | Negative | On `/login` | Submit each invalid input | Clear browser/inline validation, 0 outbound OTP API calls | Exact field & alert messages (`"Enter a valid mobile number with country code..."`), 0 network OTP calls | **PASS** | `cc87d785` | — |
| AUTH-03 | Auth | `/signup` & `/forgot-password` routes + back/forward + reload | Positive | Navigate `/login -> /signup`, `/forgot-password`, reload | Test transitions & reload | Pages render & recover cleanly | All rendered cleanly without errors | **PASS** | `cc87d785` | — |
| AUTH-04 | Auth | Live Email/Mobile OTP & Google browser submission | Positive | Staging app (`ALLOW_LIVE_EMAIL_DELIVERY=true`) | Trigger real OTP/Google flows | Blocked per Rule 7 (avoid sending live OTPs/SMS); covered by `LoginPage.test.tsx` (8/8) & `authOtp.test.ts` (7/8 passed; **1 failed** when `GCLOUD_PROJECT` unset) | Interactive send BLOCKED for email/SMS safety; unit suite **1 failed** (`verifyMobileOtp` -> `Firebase project is not configured`) | **FAIL** (Unit test) / **BLOCKED** (Live send) | `steps/5050/output.txt:408` | P1 |
| PROF-01 | Profile | Authenticated Guest Profile read & reload (`stayo-staging.web.app/account/profile`) | Positive | Signed in `GU0000008` | Open `/account/profile`, reload | Renders Guest ID, personal/contact fields, verification status | Rendered `GU0000008`, fields, `"verified"`, `Upgrade to Host`, 0 errors | **PASS** | `cceb3774` | — |
| PROF-02 | Profile | Profile live mutation & invalid upload | Negative | Real staging account `GU0000008` | Do not overwrite user PII | Preserved user data; validation covered in `validation.test.ts` | Live write BLOCKED (Safety Rule 10) | **BLOCKED** | — | — |
| WISH-01 | Wishlist | Authenticated Wishlist view (`stayo-staging.web.app/account/wishlist`) | Positive | Signed in `GU0000008` | Open `/account/wishlist` | Displays saved property cards cleanly | Displayed saved `Vruksha Vihaar Nature Stay` card, 0 errors | **PASS** | `cceb3774`, `steps/2318/media_0.png` | — |
| NET-01 | Network | Offline mode & online recovery + history navigation | Failure / Recovery | Chrome on `/` | Enable `Offline`, test Back/Forward & reload, restore online | App handles disconnect cleanly & recovers when online | Already-loaded DOM remained intact offline; restoring online & reloading fully recovered `/` + Firestore data (`0` errors) | **PASS** | `cc87d785` | — |
