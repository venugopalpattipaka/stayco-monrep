# Domain and Role Routing Specification

---

## 1. Domain Configuration Matrix

All domains MUST be driven by environment configuration—never hardcoded in components or Cloud Functions.

| Logical App | Env Var (Frontend / Backend) | Production Default | Staging Target (Configurable) |
|---|---|---|---|
| **Guest / Public** | `VITE_GUEST_APP_URL` / `GUEST_APP_URL` | `https://stayco.app` | `https://stayo-staging.web.app` |
| **Host Portal** | `VITE_HOST_APP_URL` / `HOST_APP_URL` | `https://host.stayco.app` | `https://host-staging.stayco.app` (or `stayo-staging-host.web.app`) |
| **Admin Console** | `VITE_ADMIN_APP_URL` / `ADMIN_APP_URL` | `https://admin.stayco.app` | `https://admin-staging.stayco.app` (or `stayo-staging-admin.web.app`) |
| **Support Desk** | `VITE_SUPPORT_APP_URL` / `SUPPORT_APP_URL` | `https://support.stayco.app` | `https://support-staging.stayco.app` (or `stayo-staging-support.web.app`) |

Local development supports distinct ports or local hostnames (`http://localhost:8443` guest, `8444` host, `8445` admin, `8446` support, or `*.stayco.local`) explicitly included in the local dev allowlist only when `import.meta.env.DEV` / emulator mode is active.

---

## 2. Canonical Role Taxonomy & Multi-Role Rules

A single Firebase Auth account (`uid`) can hold one or more authorized roles in Firebase Custom Claims (`roles: string[]` + primary `role: string`):

| Role Key | Category | Authorized Domains | Permission Scope |
|---|---|---|---|
| `guest` | Customer | `stayco.app` | Browse, book, pay, review, wishlist, manage own profile & trips; apply to host (`/host/onboarding`) |
| `owner` | Host | `host.stayco.app`, `stayco.app` | Full management of own properties, units, calendar, bookings, approvals, staff delegation, earnings, payouts, coupons, subscriptions |
| `supervisor` | Property Staff | `host.stayco.app` (restricted), `stayco.app` (guest) | Operational access ONLY to properties with active `propertyStaff/{propertyId}_{uid}` (`status == "active"`) and granted `PropertyPermission[]`. **Blocked** from `/host/earnings`, `/host/reports`, `/host/coupons`, `/host/subscription`, `/host/staff`, `/host/properties/new`, `/host/properties/:id/edit`. |
| `support_agent` | Staff | `support.stayco.app`, (`stayco.app` if also guest) | Tickets, guest/host complaints, read-only booking/review lookup (`guests.read`, `bookings.read`, `support.manage`). **Blocked** from financial payouts, refunds approval, role management, settings. |
| `operations_admin` | Staff | `admin.stayco.app`, `support.stayco.app` | Property review/publish/suspend, owner verification, booking management, support management, audit logs. |
| `property_reviewer` | Staff | `admin.stayco.app` | Property review, approval, owner read. |
| `finance_admin` | Staff | `admin.stayco.app` | Payments, refunds, payouts, reconciliation, reports export, audit read. |
| `content_manager` | Staff | `admin.stayco.app` | Content & mail templates. |
| `analyst` | Staff | `admin.stayco.app` | Reports export. |
| `super_admin` | Staff | `admin.stayco.app`, `support.stayco.app` | Full platform governance, role/permission management, staff provisioning, emergency controls. |
| `custom_*` | Staff | `admin.stayco.app` (and `support.stayco.app` only if `support.manage` granted) | Permissions loaded from `roleDefinitions/{role}`. |

---

## 3. Post-Login Role Resolution & Routing Flow

### Step-by-Step Login Flow (`https://stayco.app/login`)
1. User navigates to `https://stayco.app` and clicks **Login / Register** (or clicks Host/Admin/Support portal login link which routes to `https://stayco.app/login?app=<target_app>&redirect=<encoded_path>`).
2. User authenticates via **Email OTP**, **Mobile OTP**, or **Google Sign-In**.
3. Client obtains fresh Firebase ID token (`getIdTokenResult(true)`).
4. **Server-verified role resolution**: Client calls `resolveAuthorizedSession` Cloud Function (or reads verified custom claims + server-verified active `propertyStaff` / `users.status`), which verifies:
   - Account is not `disabled` in Firebase Auth and `users/{uid}.status` is `"active"` (not `"suspended"`/`"disabled"`).
   - Token `auth_time` is valid against `tokensValidAfterTime`.
   - Authoritative list of authorized applications (`["guest", "host", "admin", "support"]`) derived strictly on the server.
5. **Destination Selection Priority**:
   - If the user explicitly came from a valid requested `redirect` or `app` parameter **AND** is authorized for that target domain:
     - Validate target origin against the **explicit domain allowlist** and sanitize relative path (`loginDestination` rules: starts with `/`, no `//`, no `\`, no control chars).
     - Redirect to that allowlisted domain + path.
   - Otherwise, apply default landing precedence based on highest operational role:
     1. `super_admin`, `operations_admin`, `property_reviewer`, `finance_admin`, `content_manager`, `analyst`, `custom_*` (without exclusive `support_agent`) → **`https://admin.stayco.app`**
     2. `support_agent` (or staff with `support.manage` only) → **`https://support.stayco.app`**
     3. `owner` → **`https://host.stayco.app/dashboard`** (or `/host/dashboard` path mapping)
     4. `supervisor` (verified active `propertyStaff` assignment) → **`https://host.stayco.app/dashboard`** (restricted supervisor permissions)
     5. `guest` (default) → **`https://stayco.app`** (or `/search` / requested guest path)
6. **Cross-Domain Handoff**: If destination origin !== `window.location.origin`, initiate the short-lived server-signed cross-domain handoff (see `CROSS_DOMAIN_AUTH_DESIGN.md`) before navigating. If destination origin === `window.location.origin`, navigate via React Router.

---

## 4. Direct URL Access & Unauthorized Domain Protection

Every application checks session & role **before** rendering protected routes:

| User Role | Direct Visit to `stayco.app` | Direct Visit to `host.stayco.app` | Direct Visit to `admin.stayco.app` | Direct Visit to `support.stayco.app` |
|---|---|---|---|---|
| **Unauthenticated** | Public pages allowed; `/account/*`, `/checkout/*` redirect to `/login` | Redirect to `https://stayco.app/login?app=host&redirect=...` | Redirect to `https://stayco.app/login?app=admin&redirect=...` | Redirect to `https://stayco.app/login?app=support&redirect=...` |
| **Guest only** | Allowed | **Blocked** ("Host Access Required" / link to become a host on `stayco.app/host/onboarding` or return to `stayco.app`) | **Blocked** (403 "Admin Access Required" — no data fetched, no admin sidebar rendered) | **Blocked** (403 "Support Access Required" — link to `stayco.app/contact` or `stayco.app`) |
| **Owner** | Allowed (Guest booking mode) | Allowed (Full Host Portal) | **Blocked** | **Blocked** |
| **Supervisor** | Allowed (Guest booking mode) | Allowed (Restricted to assigned properties; financial/staff routes blocked) | **Blocked** | **Blocked** |
| **Support Agent** | Allowed (if guest enabled) or redirected to `support.stayco.app` | **Blocked** | **Blocked** (unless granted additional admin permissions) | Allowed (Support Desk) |
| **Operations / Super Admin** | Allowed | **Blocked** (unless explicitly dual-roled as Owner, which current policy disallows) | Allowed | Allowed (`support.manage`) |

---

## 5. Multi-Role & Account/App Switcher Rules

- **Allowed Multi-Role Combinations:**
  - `guest` + `owner` (every owner can book stays as a guest on `stayco.app`).
  - `guest` + `supervisor` (every supervisor can book stays as a guest on `stayco.app`).
  - `owner` + `supervisor` (an owner of Property A may be invited as supervisor of Property B; UI and backend must isolate Property A owner actions from Property B supervisor-only actions).
  - Staff roles (`operations_admin`, `super_admin`) accessing both `admin.stayco.app` and `support.stayco.app`.
- **Restricted Combinations (Existing Business Rule Preserved):**
  - Staff accounts (`isStaffRole`) cannot be approved as property hosts (`adminOperation` `owner_application_status`, `property_create`, `owner_manual_create`).
- **App Switcher UX:**
  - Header/Shell account menu renders an **"Applications"** section showing *only* the domains returned by the server's `authorizedApps` list (e.g., an Owner sees "StayCo Guest (`stayco.app`)" and "Host Portal (`host.stayco.app`)"; a Guest sees no Admin/Support/Host portal switchers).
  - Switching applications uses the same cross-domain handoff endpoint so the user does not have to re-enter OTP when jumping from `stayco.app` to `host.stayco.app`.
  - Switching apps or views **never** elevates privileges; every backend endpoint re-verifies Firebase ID token claims + resource ownership/assignment.

---

## 6. Open Redirect Prevention

- Maintain a strict server- and client-side allowlist built exclusively from configured app URLs (`GUEST_APP_URL`, `HOST_APP_URL`, `ADMIN_APP_URL`, `SUPPORT_APP_URL`).
- Any `redirect` or `returnTo` URL must:
  1. Be either a relative path starting with `/` (not `//`, no `\`, no control characters) **or** an absolute HTTPS URL whose `url.origin` strictly equals one of the allowlisted app origins.
  2. Never accept arbitrary `*.stayco.app` wildcards without explicit origin match (prevents compromised/unregistered subdomain abuse).
  3. Reject `javascript:`, `data:`, `http:` (outside local dev), and userinfo (`@`) URLs.
