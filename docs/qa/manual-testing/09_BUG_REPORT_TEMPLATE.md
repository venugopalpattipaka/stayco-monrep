# 09 – Bug Report Template

Copy this section for each defect discovered during manual QA or performance testing (`BUG-001`, `BUG-002`, etc.).

---

## Bug Header

| Field | Value |
|---|---|
| **Bug ID** | `BUG-001` |
| **Title** | `<Short imperative summary of defect>` |
| **Linked Test ID(s)** | `<e.g., GST-011 / E2E-05>` |
| **Severity** | `<S1 Blocker | S2 Critical | S3 Major | S4 Minor>` |
| **Category** | `<Functional | Security | Double-Booking / Payment | Performance | Responsive / UI>` |
| **Status** | `<Open | In Progress | Fixed – Ready for Retest | Verified Closed | Won't Fix>` |
| **Reported By** | `<Tester Name>` |
| **Date Reported** | `<YYYY-MM-DD>` |

---

## Environment Details

| Field | Value |
|---|---|
| **Environment** | `<stayo-staging | Local Emulator | Android Staging APK>` |
| **App / Domain** | `<guest (stayo-staging.web.app) | host | admin | support>` |
| **Route / URL** | `<exact URL without tokens/secrets>` |
| **Role Used** | `<Anonymous | Guest | Host | Supervisor | Support | Admin>` |
| **Browser / Device** | `<e.g., Chrome 131 Windows 1920x1080 / Edge / Pixel Android 14 390x844>` |

---

## Steps to Reproduce

1. `...`
2. `...`
3. `...`

---

## Expected Result

- `<What should happen per manual test case & security/business rules>`

## Actual Result

- `<Exact observed behavior, UI error toast, HTTP status, or timing>`

---

## Evidence & Telemetry

- **Screenshot / Screen Recording:** `<filename or link>`
- **Console Error(s):**
  ```text
  <paste sanitized console error>
  ```
- **Network / Cloud Function Failure (HAR / Logs — redact tokens):**
  ```text
  Endpoint: <function or API path>
  HTTP Status / Error Code: <e.g., 400 FAILED_PRECONDITION>
  Latency: <ms>
  ```

---

## Retest Verification

| Field | Value |
|---|---|
| **Fix Commit / Build** | `<commit SHA or staging deploy timestamp>` |
| **Retested By** | `<Tester Name>` |
| **Retest Date** | `<YYYY-MM-DD>` |
| **Retest Outcome** | `<Pass | Fail>` |
| **Notes** | `<Any regression checks executed alongside>` |
