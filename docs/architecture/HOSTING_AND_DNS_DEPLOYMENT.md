# Multi-Domain Hosting & DNS Deployment Guide

> **Safety Notice:** Do not run production hosting deployments or modify DNS records without explicit approval. Use staging targets first for verification.

---

## 1. Web Application Build Matrix

| Application | Entry Directory | Build Output | Staging Build Script | Production Build Script |
|---|---|---|---|---|
| **Guest Web** | `apps/guest-web/` | `dist/guest-web` | `pnpm build:guest:staging` | `pnpm build:guest:production` |
| **Host Web** | `apps/host-web/` | `dist/host-web` | `pnpm build:host:staging` | `pnpm build:host:production` |
| **Admin Web** | `apps/admin-web/` | `dist/admin-web` | `pnpm build:admin:staging` | `pnpm build:admin:production` |
| **Support Web** | `apps/support-web/` | `dist/support-web` | `pnpm build:support:staging` | `pnpm build:support:production` |
| **All 4 Web Apps** | `apps/*` | `dist/*-web` | `pnpm build:web:staging` | `pnpm build:web:production` |

---

## 2. Environment Variables Required Before Multi-Domain Cutover

### Frontend (`.env.staging` / `.env.production`)
```env
VITE_GUEST_APP_URL=https://stayco.app
VITE_HOST_APP_URL=https://host.stayco.app
VITE_ADMIN_APP_URL=https://admin.stayco.app
VITE_SUPPORT_APP_URL=https://support.stayco.app
VITE_ENABLE_MULTI_DOMAIN_ROUTING=true
```
(For staging multi-domain testing, point those 4 variables to the staging Hosting domains.)

### Cloud Functions (`functions/.env.stayo-staging` / `functions/.env.stayco-37344`)
```env
GUEST_APP_URL=https://stayco.app
HOST_APP_URL=https://host.stayco.app
ADMIN_APP_URL=https://admin.stayco.app
SUPPORT_APP_URL=https://support.stayco.app
```

---

## 3. One-Time Firebase Hosting Site & DNS Setup (External)

1. **Create Additional Firebase Hosting Sites (if not yet created):**
   - Staging (`stayo-staging`):
     ```powershell
     firebase hosting:sites:create stayo-staging-host --project stayo-staging
     firebase hosting:sites:create stayo-staging-admin --project stayo-staging
     firebase hosting:sites:create stayo-staging-support --project stayo-staging
     ```
   - Production (`stayco-37344`):
     ```powershell
     firebase hosting:sites:create stayco-host --project stayco-37344
     firebase hosting:sites:create stayco-admin --project stayco-37344
     firebase hosting:sites:create stayco-support --project stayco-37344
     ```
2. **Attach Custom Domains in Firebase Hosting Console:**
   - `stayco-37344` → `stayco.app` (existing)
   - `stayco-host` → `host.stayco.app`
   - `stayco-admin` → `admin.stayco.app`
   - `stayco-support` → `support.stayco.app`
3. **DNS Records (Apply in DNS Provider Only After Approval):**
   - Add the `A` / `CNAME` and `TXT` ownership verification records displayed by Firebase Hosting for `host.stayco.app`, `admin.stayco.app`, and `support.stayco.app`.
   - Wait for Firebase SSL certificates (`Managed SSL`) to reach `Active`.
4. **Firebase Auth & OAuth Allowlists:**
   - Add `host.stayco.app`, `admin.stayco.app`, `support.stayco.app` (and staging counterparts) to **Firebase Console → Authentication → Settings → Authorized domains**.
   - Update Google Cloud OAuth 2.0 Client authorized JavaScript origins if using Google Sign-In directly on subdomains.

---

## 4. Independent Deployment & Rollback Commands

### Staging Deployment
```powershell
pnpm build:web:staging
firebase deploy --project staging --only hosting:guest-staging,hosting:host-staging,hosting:admin-staging,hosting:support-staging
```

### Independent App Rollback
- **Instant Hosting Release Rollback:** Use Firebase Console → Hosting → Release History → **Rollback** on the specific site (`stayco-host`, `stayco-admin`, `stayco-support`, or `stayco-37344`).
- **Emergency Single-Domain Fallback:** Set `VITE_ENABLE_MULTI_DOMAIN_ROUTING=false` and redeploy `guest-production` / `production` target so all traffic operates on `stayco.app`.
