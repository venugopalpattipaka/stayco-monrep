# Known Issues

## P1 - External launch configuration required

The application code and automated tests are healthy, but production Firebase, Razorpay, email delivery, Cloudflare R2, custom domains, legal business details, and monitoring still require deployment-specific credentials and verification. These cannot be safely fabricated in source control.

## P1 - Production payment and authenticated-flow verification required

The repository test suite covers the payment and inventory state machine with mocks. A staging Firebase project and Razorpay test account are still required to verify real checkout signatures, webhook delivery, refund callbacks, email delivery, authenticated owner flows, and concurrent reservations.

## P2 - Restricted administration workflows

Owner verification controls, guest suspension/export/deletion requests, and revisioned content publishing remain intentionally read-only or unavailable until their audited server-side workflows are implemented. Do not expose those controls as complete production features.

## P2 - Bundle size

The production client bundle remains over the 500 kB warning threshold. Route-level lazy loading is recommended before a high-traffic launch.

## P2 - Cloudflare media gateway deployment

The client and authenticated Worker implementation are present under `cloudflare/media-worker`. Deploy the Worker, bind the R2 bucket, configure the custom domain and CORS, and set `VITE_MEDIA_UPLOAD_URL` before switching production uploads from Firebase Storage.
