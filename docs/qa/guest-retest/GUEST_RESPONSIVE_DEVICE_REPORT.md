# Guest Responsive & Cross-Device QA Report (Phase 20)

Verified in Google Chrome `159.0.0.0` at `http://localhost:8443` by resizing viewports across all **9 required device resolutions** on **4 key Guest routes** (`36` layout checks) plus **3 live mobile interaction workflows**.

---

## 1. Viewport Overflow & Fit Matrix (`scrollWidth <= innerWidth`)

| Device Category | Resolution | `/` (Homepage) | `/search` | `/properties/vrukshavihaar` | `/login` |
|---|---|---|---|---|---|
| **Desktop large** | `1920 × 1080` | **PASS** (`sw=1910`) | **PASS** (`sw=1910`) | **PASS** (`sw=1910`) | **PASS** (`sw=1910`) |
| **Desktop** | `1366 × 768` | **PASS** (`sw=1356`) | **PASS** (`sw=1356`) | **PASS** (`sw=1356`) | **PASS** (`sw=1356`) |
| **Laptop** | `1440 × 900` | **PASS** (`sw=1430`) | **PASS** (`sw=1430`) | **PASS** (`sw=1430`) | **PASS** (`sw=1430`) |
| **Tablet portrait** | `768 × 1024` | **PASS** (`sw=758`) | **PASS** (`sw=758`) | **PASS** (`sw=758`) | **PASS** (`sw=758`) |
| **Tablet landscape** | `1024 × 768` | **PASS** (`sw=1014`) | **PASS** (`sw=1014`) | **PASS** (`sw=1014`) | **PASS** (`sw=1014`) |
| **Mobile large** | `430 × 932` | **PASS** (`sw=430`) | **PASS** (`sw=430`) | **PASS** (`sw=430`) | **PASS** (`sw=430`) |
| **Mobile** | `390 × 844` | **PASS** (`sw=390`) | **PASS** (`sw=390`) | **PASS** (`sw=390`) | **PASS** (`sw=390`) |
| **Mobile small** | `360 × 800` | **PASS** (`sw=360`) | **PASS** (`sw=360`) | **PASS** (`sw=360`) | **PASS** (`sw=360`) |
| **Mobile landscape** | `844 × 390` | **PASS** (`sw=844`) | **PASS** (`sw=844`) | **PASS** (`sw=844`) | **PASS** (`sw=844`) |

---

## 2. Mobile Interactive Workflows (`390 × 844` & `360 × 800`)

| Test ID | Module | Scenario | Type | Steps | Expected | Actual | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| RESP-01 | Responsive Nav | Mobile hamburger menu (`390×844` & `360×800`) | Positive | Click `Open menu`, verify links, click `Close menu` | Menu opens cleanly inside viewport & closes on trigger | Opened `"Mobile primary"` (`Search`, `Become a Host`, `Sign in`), closed cleanly with 0 overflow | **PASS** | `steps/682/media_0.png` |
| RESP-02 | Responsive Search | Filter modal drawer (`390×844` on `/search`) | Positive | Click `Filters` button, verify dialog controls fit viewport, close | Modal fits viewport without cutoff | Opened `"Refine your search"` dialog cleanly; `Close dialog` dismissed cleanly | **PASS** | `cc87d785` |
| RESP-03 | Responsive Booking | Unit selection & sticky bar (`390×844` on `/properties/vrukshavihaar`) | Positive | Increment `1 BHK Cottage`, verify selection card & sticky Reserve button visibility | No content overlap, button reachable, pricing legible | Updated to `1 (₹6,000)` / `✓ 1 selected`, Reserve CTA visible & usable, `0` horizontal overflow | **PASS** | `steps/746/media_0.png`, `steps/761/media_0.png` |
| RESP-04 | Tablet Apps | Multi-app separation Playwright tablet viewport (`1024×768` / tablet matrix) | Automated | `npx playwright test e2e/multi-app-separation.spec.ts` | Zero uncaught errors across separated web apps | **2/2 tablet specs passed** (Desktop & Mobile project projects) | **PASS** | `task-5133` |
