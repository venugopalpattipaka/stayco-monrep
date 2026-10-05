# StayCo Change Tracker

Reference format: `YYYYMMDD#NN_task-name`

Use the reference in deployment notes, testing records, and production migration requests. A reference is added only after the change has passed its checks and staging deployment.

## Completed Staging Changes

| Reference | Change | Commit | Production status |
| --- | --- | --- | --- |
| `20261005#01_r2-media-gateway` | Added the Cloudflare R2 media gateway, signed uploads, delete support, staging/production media configuration, and R2 client dependencies. | `29d968b` | Pending production deployment |
| `20261005#02_unit-images-r2` | Routed property unit thumbnails and unit detail images through the R2 upload flow. | `2e6414d` | Pending production deployment |
| `20261005#03_pending-images-private` | Kept onboarding and pending property images private in Firebase; added reviewer access and promotion to public R2 only when a property is published. | `1f280f3` | Pending production deployment |
| `20261005#04_workspace-home-navigation` | Added home navigation for admin, host, and workspace layouts. | `851b44a`, `fb2e73a` | Pending production deployment |
| `20261003#01_reserve-date-validation` | Prevented reservation navigation until check-in and check-out dates are selected. | `5ae080b`, `675d2b4` | Pending production deployment |
| `20261001#01_guest-picker-layout` | Fixed guest picker stacking and layout behavior. | `5e92c6e` | Pending production deployment |
| `20261002#01_stayco-brand-migration` | Migrated cleaned StayCo branding/logo updates to production configuration. | `18bb86d`, `c39c436` | Previously migrated |
| `20261005#05_change-tracker` | Added this change and production migration reference tracker. | `4ec61d9` | Documentation complete |
| `20261005#06_safe-public-media-migration` | Added a Super Admin migration action that copies published property/unit images to R2, verifies each object, and updates Firestore without deleting Firebase originals. | `11aff42` | Staging deployed; migration ready to run |
| `20261005#07_full-published-media-scan` | Expanded migration to scan all Firebase `property-images/` and `stay-type-images/` objects, not only Firestore-referenced URLs. | `62bdb23` | Staging deployed; migration ready to run |
| `20261005#08_resumable-media-migration` | Fixed undefined Firestore updates, increased migration timeout, and exposed actionable migration errors in the admin dashboard. | `880df64` | Staging deployed; retry required |
| `20261005#09_media-migration-report` | Added persistent `mediaMigrationReports` records with migration counts, status, report ID, and failure details for admin review. | `2601fb4`, `d89a621` | Staging deployed; retry required |
| `20261005#10_resumable-media-batches` | Changed migration to five-image batches with automatic continuation, saved progress, and timeout-safe reporting. | `5ff8ad0` | Staging deployed; retry required |

## R2 Migration Status

- New pending uploads: private Firebase Storage until publication.
- New published property/unit uploads: Cloudflare R2.
- Existing Firebase images: not migrated yet.
- Existing-image migration must copy, verify Firestore URLs, and delete Firebase originals only after successful verification.

## Reference Workflow

1. Implement the change.
2. Run typecheck/build/tests.
3. Deploy to staging.
4. Verify the staging behavior.
5. Add a dated reference and commit ID here.
6. Migrate the same reference to production and record the production deployment date.
