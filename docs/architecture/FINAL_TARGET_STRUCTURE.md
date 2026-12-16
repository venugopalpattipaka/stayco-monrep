# StayCo Final Target Repository & Deployment Structure

Retaining the existing unified TypeScript + Vite multi-entry architecture avoids risky file churn across `src/` imports while enforcing strict build, runtime, Hosting, and Mobile separation across all 4 roles.

```text
stayco-monrep/
├── apps/
│   ├── guest-web/                # stayco.app / guest target -> dist/guest-web
│   │   ├── index.html
│   │   ├── main.tsx              # createGuestRouter()
│   │   └── well-known/           # assetlinks.json + apple-app-site-association
│   ├── host-web/                 # host.stayco.app / host target -> dist/host-web
│   │   ├── index.html
│   │   ├── main.tsx              # createHostRouter()
│   │   └── well-known/
│   ├── admin-web/                # admin.stayco.app / admin target -> dist/admin-web
│   │   ├── index.html
│   │   ├── main.tsx              # createAdminRouter()
│   │   └── well-known/
│   └── support-web/              # support.stayco.app / support target -> dist/support-web
│       ├── index.html
│       ├── main.tsx              # createSupportRouter()
│       └── well-known/
├── src/
│   ├── apps/                     # Role routers + PortalLoginGate + StayCoAppRoot
│   ├── features/                 # AuthProvider, ProtectedRoute, OwnerRoute, AdminRoute, SupportRoute
│   ├── layouts/                  # AppLayout, AdminLayout, SupportLayout
│   ├── pages/                    # Route-lazy domain pages
│   ├── services/                 # Shared Firebase, auth, booking, payment, session services
│   ├── lib/                      # domainConfig, postLoginRouting, roles, validation, pricing
│   └── platform/                 # Capacitor web/native adapters, push, deep links, lifecycle
├── android/
│   └── app/
│       ├── build.gradle          # 2D flavors: (guest|host|admin|support) x (staging|production)
│       └── src/
│           ├── guest/            # app.stayco.mobile (preserved published ID)
│           ├── host/             # app.stayco.host
│           ├── admin/            # app.stayco.admin
│           └── support/          # app.stayco.support
├── ios/                          # Capacitor iOS shell (app.stayco.mobile + scheme guide for 4 apps)
├── functions/                    # Shared Firebase Cloud Functions Gen 2 (asia-south1)
├── scripts/
│   ├── build-web-app.mjs         # Per-app & all-app Vite builder + .well-known sync
│   ├── build-mobile-app.mjs      # Per-role Capacitor web build + native sync (4 apps)
│   ├── dev-web-app.mjs           # Role-isolated local dev servers (ports 8444-8447)
│   └── setup-android-*.mjs       # Flavor Firebase provisioning for guest/host/admin/support
├── .github/workflows/
│   ├── ci.yml                    # Core lint/typecheck/backend + selective 4-app web matrix
│   └── android-apk.yml           # Role-parameterized (guest|host|admin|support) Android pipeline
├── firebase.json                 # Canonical guest/host/admin/support + env-specific targets
├── .firebaserc                   # Verified staging (stayo-staging) + production (stayco-37344) targets
└── docs/
    ├── architecture/
    ├── deployment/
    ├── mobile/
    └── performance/
```
