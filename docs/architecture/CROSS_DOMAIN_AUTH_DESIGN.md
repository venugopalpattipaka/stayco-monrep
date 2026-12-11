# Cross-Domain Authentication & Session Design

---

## 1. Problem Statement & Verified Firebase Auth Behavior

In the existing codebase (`src/features/auth/AuthProvider.tsx` line 78):
```ts
setPersistence(auth, browserLocalPersistence)
```
Firebase Web SDK `browserLocalPersistence` stores the user's refresh token and ID token inside **IndexedDB** (`firebaseLocalStorageDb`), which browsers strictly isolate **per origin** (`scheme + host + port`).

Therefore:
- Signing in on `https://stayco.app` **does NOT** automatically sign the user in on `https://host.stayco.app`, `https://admin.stayco.app`, or `https://support.stayco.app`.
- Firebase Auth's `authDomain` (`stayco-37344.firebaseapp.com`) only hosts the OAuth popup/redirect handler (`/__/auth/handler`); it does not synchronize IndexedDB sessions across custom subdomains.
- Passing Firebase ID tokens, refresh tokens, passwords, or OTPs in URL query strings, hash fragments, or `document.domain` tricks is **insecure and forbidden**.

---

## 2. Evaluated Options

| Option | Mechanism | Security & UX Assessment | Decision |
|---|---|---|---|
| **A. Independent per-domain login only** | Each subdomain asks the user to log in separately | Fails primary requirement: user logs in at `stayco.app` and must land seamlessly in `host.stayco.app` / `admin.stayco.app` / `support.stayco.app` without re-entering OTP. | **Rejected** |
| **B. Server-Issued One-Time Auth Handoff + Firebase Custom Token** | `stayco.app` (or any authenticated app) calls `createSessionHandoff` Cloud Function → gets opaque, single-use, 60s TTL `handoffId` + `code` bound to target origin → redirects to `https://<target>.stayco.app/auth/callback?code=<opaque_id>` → target app exchanges `code` via `exchangeSessionHandoff` Cloud Function → receives short-lived Firebase Custom Token → calls `signInWithCustomToken()` | **High security, zero credentials in URL, works with Firebase Hosting static SPAs & Cloud Functions Gen 2 without needing custom reverse proxies.** Each subdomain gets a real, persistent, auto-refreshing Firebase Auth session in its own IndexedDB. | **Recommended (Phase 1A)** |
| **C. HttpOnly `__session` Cookie on `.stayco.app` via Cloud Run / Hosting SSR** | Backend sets `Set-Cookie: __session=...; Domain=.stayco.app; HttpOnly; Secure; SameSite=Lax` | Firebase Hosting strips all cookies except `__session` and does not natively validate cookies for static SPAs without an edge worker or SSR proxy on every domain. Also complicates local dev & Capacitor hybrid apps, and requires custom CSRF middleware for all state-changing requests. | **Optional future enhancement (not needed for static SPAs)** |

---

## 3. Selected Architecture: Opaque One-Time Handoff + `signInWithCustomToken` + Unified Logout Watermark

### 3.1 Cross-Domain Sign-In Handoff Flow

```
User on https://stayco.app (Authenticated with Firebase Auth)
  │
  ├─ 1. User needs https://host.stayco.app (post-login or App Switcher)
  │
  ├─ 2. Client calls callable `createAuthHandoff({ targetOrigin, redirectPath })`
  │     with valid Firebase ID Token in Authorization header.
  │
  ├─ 3. Backend (`createAuthHandoff`):
  │     • Verifies ID token + checks `user.disabled === false` + `auth_time >= tokensValidAfterTime`.
  │     • Validates `targetOrigin` against explicit allowlist (`GUEST_APP_URL`, `HOST_APP_URL`, `ADMIN_APP_URL`, `SUPPORT_APP_URL`).
  │     • Validates user is authorized for `targetOrigin` (server-side role check).
  │     • Generates cryptographically random 32-byte opaque `handoffCode` (stored as SHA-256 hash in Firestore `authHandoffs/{hash}`).
  │     • Stores `{ uid, targetOrigin, redirectPath, nonce, expiresAt: now + 60_000, consumed: false }`.
  │     • Sets a short-lived HttpOnly, Secure, SameSite=Lax binding cookie or returns `handoffCode` (never a Firebase token!).
  │
  ├─ 4. Browser navigates to:
  │     `https://host.stayco.app/auth/callback?handoff=<opaque_code>`
  │     (Contains NO Firebase ID token, NO refresh token, NO PII, NO role params)
  │
  ├─ 5. Target app (`host.stayco.app`) `/auth/callback` calls `exchangeAuthHandoff({ handoff })`:
  │     • Runs inside a Firestore transaction:
  │       - Looks up `authHandoffs/{sha256(handoff)}`.
  │       - Verifies `!consumed`, `now < expiresAt`, `requestOrigin === record.targetOrigin`.
  │       - Marks `consumed: true` (strict single-use; replay fails immediately).
  │       - Re-verifies Firebase Auth user (`!disabled`, active roles for `targetOrigin`).
  │     • Mints Firebase Custom Token (`auth.createCustomToken(uid, verifiedClaims)`).
  │     • Returns `{ customToken, redirectPath }`.
  │
  └─ 6. Target app calls `signInWithCustomToken(firebaseAuth, customToken)`:
        • Firebase Auth creates a standard persistent session (`browserLocalPersistence`) on `host.stayco.app`.
        • Target app verifies `AuthProvider` roles match `host.stayco.app` and navigates to `redirectPath`.
```

### 3.2 Security Properties of This Design
1. **Zero secrets in URLs:** The `handoff` parameter is a random 256-bit single-use nonce (`60s` TTL), useless if intercepted after consumption or outside the target origin.
2. **Origin binding:** `exchangeAuthHandoff` verifies the request's `Origin` header matches `record.targetOrigin` in the allowlist.
3. **Never trusts frontend roles:** Roles and permissions are re-evaluated server-side from Firebase Auth Custom Claims (`getAuth().getUser(uid)`) and Firestore (`propertyStaff`, `roleDefinitions`, `users/{uid}.status`) during both `createAuthHandoff` and `exchangeAuthHandoff`.
4. **Refresh & Persistence:** Once signed in via `signInWithCustomToken`, each subdomain holds an independent Firebase refresh token managed natively by Firebase JS SDK (`onIdTokenChanged` auto-refreshes every ~55 minutes).
5. **OAuth / Phone Auth Consolidation:** Because all authentication (Email OTP, Phone OTP, Google OAuth) happens on the canonical entry domain `https://stayco.app` (and optionally `host.stayco.app` only if authorized domains are added), Firebase Auth Authorized Domains and reCAPTCHA enterprise/v2 domain lists remain tightly controlled.

### 3.3 Cross-Domain Logout & Session Revocation
Because each subdomain has its own IndexedDB Firebase session, signing out on `host.stayco.app` alone would leave `stayco.app` signed in unless synchronized.

**Solution: Server Token Revocation + Cross-Domain Logout Propagation**
1. **Server-Side Revocation (`signOutSession` Cloud Function):**
   - When the user clicks **Sign Out** on any domain, the client calls `signOutSession` (which calls `getAuth().revokeRefreshTokens(uid)` and records `users/{uid}.sessionRevokedAt = serverTimestamp()`) and then runs local `signOut(firebaseAuth)`.
   - On all protected backend endpoints, verify `token.auth_time * 1000 >= Date.parse(user.tokensValidAfterTime)` (already implemented in `adminOperation` and `adminWorkspace`; extend to a shared `requireVerifiedUser` middleware helper used across all sensitive callables).
   - On all frontend apps, `AuthProvider` subscribes to `users/{uid}` (already read on auth) or checks `getIdTokenResult(true)` on window focus / visibility change: if token refresh fails (`auth/user-token-expired` / `auth/user-disabled`) or `sessionRevokedAt > token.authTime`, immediately call `signOut(firebaseAuth)` locally.
2. **Explicit Cross-Domain Logout Redirect (Optional UX polish):**
   - Signing out from `host.stayco.app`, `admin.stayco.app`, or `support.stayco.app` calls `signOutSession()`, clears local Firebase Auth, and redirects to `https://stayco.app/logout?reason=signed_out` which ensures `stayco.app`'s local IndexedDB session is also cleared before returning to `/`.

### 3.4 Custom Claims & Rules Synchronization Fix
To support multi-role users safely without breaking existing `firestore.rules`:
1. Standardize a single backend helper `syncUserClaims(uid, { roles, primaryRole })` that **always** writes both `role` (highest-precedence or primary role for backward-compatible rules) AND `roles: string[]` (complete deduplicated array of authorized roles).
2. Update `firestore.rules` helpers so `roleIs(r)` checks `(request.auth.token.role == r || ('roles' in request.auth.token && r in request.auth.token.roles))`—preserving 100% compatibility with existing tokens while enabling multi-role claims.
3. Update `storage.rules` similarly (`request.auth.token.role == 'owner' || ('roles' in request.auth.token && 'owner' in request.auth.token.roles)`).
4. **Never trust client-written Firestore `users/{uid}.role` for Admin/Staff privilege:** Staff and Admin access must strictly require verified Custom Claims (`super_admin`, `operations_admin`, etc.), never Firestore profile fallback alone.
5. **Remove hardcoded bootstrap email vulnerability (`authOtp.ts`):** Gate any emergency super-admin bootstrap behind an explicit environment secret/flag (`ALLOW_BOOTSTRAP_SUPER_ADMIN=false` in production after initial setup) and read `process.env.SUPER_ADMIN_EMAIL` rather than a hardcoded string.
