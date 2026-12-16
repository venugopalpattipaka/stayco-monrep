# Firebase Hosting Deployment Plan

> **Important:** Production (`stayco-37344`) deployments, custom domain bindings, and DNS edits require explicit approval and project-owner IAM permissions (`firebase hosting:sites:list --project stayco-37344` currently returns HTTP 403 for this CLI session).

---

## 1. Canonical Targets & Site Mapping

| Role App | Production Domain | Hosting Target (`canonical` / `env-specific`) | Verified Staging Site (`stayo-staging`) | Expected Prod Site (`stayco-37344`, unverified 403) | Output Dir |
|---|---|---|---|---|---|
| **Common / Guest** | `https://stayco.app` | `guest` / `guest-staging` / `guest-production` | `stayo-staging` | `stayco-37344` | `dist/guest-web` |
| **Host / Supervisor** | `https://host.stayco.app` | `host` / `host-staging` / `host-production` | `stayo-staging-host` | `stayco-host` *(requires creation/verification)* | `dist/host-web` |
| **Admin** | `https://admin.stayco.app` | `admin` / `admin-staging` / `admin-production` | `stayo-staging-admin` | `stayco-admin` *(requires creation/verification)* | `dist/admin-web` |
| **Support** | `https://support.stayco.app` | `support` / `support-staging` / `support-production` | `stayo-staging-support` | `stayco-support` *(requires creation/verification)* | `dist/support-web` |

---

## 2. Independent Build & Deploy Commands

Using the active project alias (`firebase use staging` for staging, or explicit `--project staging`):

```powershell
# Common / Guest
pnpm build:guest
pnpm exec firebase deploy --only hosting:guest

# Host
pnpm build:host
pnpm exec firebase deploy --only hosting:host

# Admin
pnpm build:admin
pnpm exec firebase deploy --only hosting:admin

# Support
pnpm build:support
pnpm exec firebase deploy --only hosting:support
```

Mode-specific overrides are supported via `STAYCO_BUILD_MODE=production pnpm build:guest` or `pnpm build:guest:production` / `pnpm build:guest:staging`.

---

## 3. Hosting Behavior & Headers
- **SPA Fallback:** All 4 targets rewrite `** -> /index.html`.
- **Caching:** `/index.html` uses `Cache-Control: no-store, max-age=0`; `/assets/**` uses `Cache-Control: public, max-age=31536000, immutable`.
- **Security Headers:** Strict `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy` aligned to Firebase/Razorpay/R2/OSM origins; `host`, `admin`, and `support` include `X-Robots-Tag: noindex, nofollow`.
- **Deep Link Headers:** `/.well-known/apple-app-site-association` serves `Content-Type: application/json` with `Cache-Control: no-cache` on all 4 targets.
