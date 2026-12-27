# 5. Profile Email Verification Report

- **Status:** FIXED
- **Client Issue:** Guest/Host profile required email verification workflow.
- **Root Cause:** `AccountProfilePage.tsx` rendered a disabled email field without Verified/Not verified badge, send/resend verification action, refresh sync, or email update workflow; no trusted backend sync existed to reflect Firebase Auth `emailVerified` state into Firestore `users/{uid}`.
- **Files Inspected:** `src/pages/AccountProfilePage.tsx`, `src/services/authService.ts`, `functions/src/authOtp.ts`, `functions/src/index.ts`, `firestore.rules`.
- **Files Modified:**
  - `functions/src/authOtp.ts` & `functions/src/index.ts`: added `syncEmailVerificationStatus` callable Cloud Function that authenticates `request.auth.uid`, reads authoritative `getAuth().getUser(uid)` from Firebase Admin Auth (never trusting client-provided `emailVerified`), and writes `{ email, emailVerified }` to `users/{uid}`.
  - `src/services/authService.ts`: added 60s resend throttling to `sendVerification()`, added `requestEmailChangeVerification()` using Firebase Auth `verifyBeforeUpdateEmail()`, added `refreshEmailVerificationStatus()` calling `user.reload()` + `user.getIdToken(true)` + `syncEmailVerificationStatus`, and added readable error messages for `auth/expired-action-code`, `auth/invalid-action-code`, `auth/requires-recent-login`.
  - `src/pages/AccountProfilePage.tsx`: added Verified / Not verified status badge, "Verify email" / "Resend verification email" with 60s countdown, "Refresh status" button, and inline "Change email" flow (works for both Guest & Host profiles).
- **Security Preserved:** `firestore.rules` still blocks any direct client write to `emailVerified`.
- **Tests Added & Executed:**
  - `src/pages/ClientIssuesUi.test.tsx` (Not verified -> Verify email -> Refresh status -> Verified via trusted sync) — PASS
  - `src/services/authService.test.ts` (9/9 PASS)
  - `src/layouts/OwnerShell.test.tsx` (6/6 PASS)
- **Remaining Risks:** Deploy `syncEmailVerificationStatus` Cloud Function to staging/production before testing live refresh sync.
