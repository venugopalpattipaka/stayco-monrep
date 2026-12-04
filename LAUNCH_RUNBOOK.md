# StayCo Launch Runbook

This runbook is for staging-first promotion. Never place private credentials in `.env.*`, source control, or the browser bundle.

## Preflight

1. Confirm the production Firebase project is `stayco-37344` and staging is `stayo-staging`.
2. Set a live `VITE_RAZORPAY_KEY_ID` for production. Test keys must remain in staging only.
3. Configure Cloud Functions secrets for Razorpay, Brevo, and R2 in the target Firebase project.
4. Confirm `R2_BUCKET`, `R2_PUBLIC_BASE_URL`, and `MEDIA_ALLOWED_ORIGINS` are configured for the target environment.
5. Confirm `media.stayco.app` serves only published property media and applicant media remains private in Firebase.

## Staging Verification

```powershell
corepack pnpm install
corepack pnpm run typecheck
corepack pnpm test
corepack pnpm --filter stayco-functions build
npm run build:staging
npx firebase deploy --project staging --only hosting:staging,functions,firestore:rules,storage
```

Verify anonymously and as each role:

- Search, property details, availability, reservation guard, and checkout.
- Guest, owner, admin, and super-admin authorization boundaries.
- Draft property and applicant uploads cannot be read publicly.
- Approved property images load from R2 and deletes require ownership or staff access.
- OTP throttling, email test delivery, booking confirmation, reminders, cancellation, and review request.
- Payment success, failure, refund, duplicate webhook, and concurrent reservation behavior.

## Production Promotion

```powershell
npm run build:production
npx firebase deploy --project production --only hosting:production,functions,firestore:rules,storage
```

Deploy production only after staging verification is recorded. Run the existing-image migration from the admin dashboard after confirming the R2 report completes successfully. Do not delete Firebase originals until the report shows verified R2 objects and zero migration errors.

## Domain Checks

- `https://stayco.app` and `https://www.stayco.app` resolve to the production hosting service.
- `https://stayo-staging.web.app` remains staging-only and is not indexed.
- Firebase aliases and Cloudflare Pages preview URLs redirect to the canonical production domain where configured.
- HSTS, CSP, cache headers, SSL, SPF, DKIM, and DMARC are present and verified.

## Change Reference

After staging passes, add a tracker entry in the form `YYYYMMDD#NN_task-name`, record the commit, and only then promote the same reference to production.

## Rollback

Keep the previous Firebase Hosting release, Functions revision, Firestore rules version, and environment secret versions available. If checkout, authorization, media privacy, or payment verification fails, disable live booking, restore the previous Hosting release, and revert Functions/rules to the last verified reference before investigating further.
