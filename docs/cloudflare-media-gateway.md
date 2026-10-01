# Cloudflare media gateway

The browser upload service can use `VITE_MEDIA_UPLOAD_URL` to upload media to Cloudflare R2. The gateway in `cloudflare/media-worker` verifies Firebase ID tokens, restricts object paths to the authenticated owner, validates image/video types and file size, and keeps owner-application uploads private.

Before deployment:

1. Change `FIREBASE_PROJECT_ID` and `MEDIA_PUBLIC_BASE_URL` in `wrangler.toml`.
2. Create the R2 bucket and bind it as `MEDIA_BUCKET`.
3. Deploy the Worker with Wrangler and set `VITE_MEDIA_UPLOAD_URL` to its URL.
4. Configure R2 custom-domain delivery for `media.stayo.com` and CORS for the application origins.
5. Test owner upload, cross-owner upload rejection, public property reads, private application reads, deletion, and expired/invalid Firebase tokens.

Firebase Storage remains the fallback when `VITE_MEDIA_UPLOAD_URL` is empty, which keeps local development and staged migration safe.
