# StayCo Markdown Files & Production Build Performance Audit

**Audit Date:** 2026-12-14  
**Repository:** `c:\Users\lgane\stayco-monrep`  
**Audit Type:** Read-Only Static & Production Build Audit (no code deleted or altered; no production deploy)

---

## 1. Executive Summary

- **Total Markdown files inventoried (excluding `node_modules`, `.git`, `dist`, native build artifacts):** **68 `.md` files** (**0 `.mdx` files**), totaling **449.6 KB** across root (`21` files) and `docs/` (`47` files). *(Note: creating this report brings the count to 69.)*
- **Runtime-imported Markdown files:** **0**.
- **Production JS bundle impact:** **0 bytes** (`MD_IN_DIST=0`, `MAP_IN_DIST=0`, `DOC_STRING_HITS=0`).
- **Browser loading speed impact:** **None (0 ms)**.
- **Deployment impact (Firebase Hosting & Cloud Functions):** **0 bytes** (`hosting` serves `dist/` and `dist/{guest,host,admin,support}-web/`; `functions/` contains `0` non-`node_modules` `.md` files).
- **Fixes implemented:** **None required** — no runtime or build performance issue caused by Markdown exists.

---

## 2. Complete Categorized Inventory (`68` Audited Files)

All audited files live at the repository root (`21` files) or inside `docs/` (`47` files). Zero `.md`/`.mdx` files exist inside `src/`, `apps/`, `public/`, `functions/src/`, `functions/tests/`, `.github/`, or `scripts/`.

| Category | Count | Files |
|---|---|---|
| **Project Documentation** | **9** | `README.md`, `CHANGELOG.md`, `CHANGE_TRACKER.md`, `APPLICATION_AUDIT.md`, `DEPENDENCY_CHANGES.md`, `BOOKING_OWNER_APPROVAL_FLOW.md`, `PROPERTY_SUPERVISOR_IMPLEMENTATION.md`, `docs/ADMIN_OPERATIONS.md`, `docs/INDIVIDUAL_UNIT_MVP.md` |
| **Architecture Documentation** | **25** | `PERFORMANCE_AUDIT.md`, `UI_UX_AUDIT.md`, `RESPONSIVE_AUDIT.md`, `docs/MULTI_UNIT_ARCHITECTURE_AND_PLAN.md`, `docs/MULTI_UNIT_PHASE_2.md`, `docs/MULTI_UNIT_PHASE_3.md`, `docs/SUBSCRIPTION_ARCHITECTURE.md`, `docs/SUBSCRIPTION_CODEBASE_AUDIT.md`, `docs/SUBSCRIPTION_ENTITLEMENTS.md`, `docs/SUBSCRIPTION_FIRESTORE_SCHEMA.md`, `docs/architecture/{BACKEND_INFRASTRUCTURE_AND_MONITORING,CROSS_DOMAIN_AUTH_DESIGN,DOMAIN_AND_ROLE_ROUTING,EXISTING_ARCHITECTURE_AUDIT,FINAL_IMPLEMENTATION_REPORT,FINAL_TARGET_STRUCTURE,IMPLEMENTATION_GAP_REPORT,IMPLEMENTATION_PHASES,MOBILE_APPLICATION_STRATEGY,MULTI_APP_FINAL_IMPLEMENTATION_REPORT,MULTI_APP_IMPLEMENTATION_AUDIT,REPOSITORY_MIGRATION_PLAN,REQUIREMENT_GAP_ANALYSIS,RISK_AND_ROLLBACK_PLAN,TARGET_ARCHITECTURE}.md` |
| **API & Integration Documentation** | **5** | `docs/brevo-email-setup.md`, `docs/cloudflare-media-gateway.md`, `docs/CLOUDFLARE_SETUP.md`, `docs/workflow-emails.md`, `docs/SUBSCRIPTION_RAZORPAY_INTEGRATION.md` |
| **Deployment Documentation** | **9** | `LAUNCH_RUNBOOK.md`, `docs/MOBILE_RELEASE_RUNBOOK.md`, `docs/SUBSCRIPTION_RELEASE_READINESS.md`, `docs/SUBSCRIPTION_ROLLBACK.md`, `docs/SUBSCRIPTION_STAGING_DEPLOYMENT.md`, `docs/architecture/HOSTING_AND_DNS_DEPLOYMENT.md`, `docs/architecture/PRODUCTION_READINESS_REPORT.md`, `docs/deployment/DEPLOYMENT_AND_ROLLBACK_GUIDE.md`, `docs/deployment/FIREBASE_HOSTING_DEPLOYMENT_PLAN.md` |
| **Testing, QA & Performance Docs** | **15** | `FINAL_TEST_REPORT.md`, `PROPERTY_SUPERVISOR_TEST_REPORT.md`, `PROPERTY_SUPERVISOR_RBAC_MATRIX.md`, `TEST_PLAN.md`, `TEST_REPORT.md`, `docs/MULTI_UNIT_PHASE_3_VERIFICATION.md`, `docs/PHASE_3_ISOLATED_VERIFICATION.md`, `docs/STAGING_MVP_SMOKE_TEST.md`, `docs/STAGING_SMOKE_TEST_RESULTS.md`, `docs/SUBSCRIPTION_TEST_PLAN.md`, `docs/architecture/FINAL_QA_REPORT.md`, `docs/mobile/MOBILE_APPLICATION_AUDIT.md`, `docs/performance/APP_BUNDLE_COMPARISON.md`, `docs/performance/BASELINE_PERFORMANCE_REPORT.md`, `docs/performance/POST_IMPLEMENTATION_PERFORMANCE_REPORT.md` |
| **Developer Guides / Agent Instructions** | **2** | `AGENTS.md`, `CLAUDE.md` |
| **Runtime-Imported Markdown** | **0** | *(None)* |
| **Overlapping / Historical Issue Trackers** *(preserved safely)* | **3** | `BUG_TRACKER.md`, `KNOWN_ISSUES.md`, `REMAINING_ISSUES.md` *(early phase trackers superseded by newer QA/readiness docs)* |
| **Total Audited** | **68** | **Total size: `449.6 KB` (`68` `.md`, `0` `.mdx`)** |

---

## 3. Runtime Dependency Audit

Inspected `src/`, `apps/`, `functions/src/`, `public/`, [package.json](file:///c:/Users/lgane/stayco-monrep/package.json), [vite.config.ts](file:///c:/Users/lgane/stayco-monrep/vite.config.ts), and [src/index.css](file:///c:/Users/lgane/stayco-monrep/src/index.css):

- **Markdown Imports / Dynamic `import()`:** `0` matches for `.md` or `.mdx` imports across `src/`, `apps/`, `functions/src/`, and `public/`.
- **Markdown Parsing Libraries:** `react-markdown`, `marked`, `remark`, `rehype`, and `@mdx-js` are absent from `package.json` and `functions/package.json`.
- **Content Pages ([HelpPage.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/HelpPage.tsx), [AboutPage.tsx](file:///c:/Users/lgane/stayco-monrep/src/pages/AboutPage.tsx)):** Authored directly in TypeScript/JSX data structures; no Markdown fetching or parsing APIs exist.
- **Tailwind CSS v4 `@source` Directives ([src/index.css](file:///c:/Users/lgane/stayco-monrep/src/index.css#L1-L4)):** Scoped exclusively to `./`, `../apps`, and `../index.html`. Neither root docs nor `docs/` are scanned during CSS generation.
- **Vite Dev & Build Plugins ([vite.config.ts](file:///c:/Users/lgane/stayco-monrep/vite.config.ts)):** `figmaMakeKitPlugin` uses `apply: "serve"` with `storiesGlob: "/src/**/*.stories.{ts,tsx,js,jsx}"`, skipped completely in production builds.

---

## 4. Production Build & Verification Results

Executed safe production-mode builds (`pnpm build:production` and `pnpm build:web:production`), TypeScript typecheck, and output inspection:

| Target (`vite build --mode production`) | Build Time | Files (`assets/`) | Total JS (uncompressed) | Total CSS (uncompressed) | Total `dist` Footprint | `.md` / `.mdx` in Output | `.map` Files |
|---|---|---|---|---|---|---|---|
| **Root compatibility (`dist/`)** | `9.34 s` | `136` | `2661.8 KB` | `163.6 KB` | — | `0` | `0` |
| **Guest Web (`dist/guest-web/`)** | `3.57 s` | `91` | `2044.5 KB` | `163.6 KB` | `2223.5 KB` | `0` | `0` |
| **Host Web (`dist/host-web/`)** | `3.81 s` | `64` | `1842.8 KB` | `163.6 KB` | `2020.9 KB` | `0` | `0` |
| **Admin Web (`dist/admin-web/`)** | `2.72 s` | `62` | `1786.3 KB` | `163.6 KB` | `1964.5 KB` | `0` | `0` |
| **Support Web (`dist/support-web/`)** | `2.32 s` | `29` | `1232.8 KB` | `148.8 KB` | `1395.9 KB` | `0` | `0` |

- `Select-String` across all compiled JS chunks in `dist/{guest,host,admin,support}-web/assets/*.js` found `0` Markdown filename or doc string leaks (`DOC_STRING_HITS=0`).
- `pnpm typecheck` (`tsc --noEmit`): passed (`0` errors).
- Regression unit tests run after audit build (`src/apps/__tests__/appSeparation.test.tsx`, `src/services/authService.test.ts`, `src/pages/LoginPage.test.tsx`, `functions/tests/rolePolicy.test.ts`): all verified passing cleanly.

---

## 5. Impact Analysis (Runtime vs. Build vs. Tooling)

| Dimension | Impact of `68` Markdown Files | Evidence |
|---|---|---|
| **Runtime & Browser Loading Speed** | **None (`0 ms`, `0 B`)** | No `.md`/`.mdx` module or parser enters the Vite module graph or browser network waterfall. |
| **Production Bundle & Hosting Deployment Size** | **None (`0 B`)** | `MD_IN_DIST=0`; Firebase Hosting uploads only `dist/*` and Cloud Functions ignores `node_modules`. |
| **Vite / TypeScript Build Time** | **Negligible / None** | Vite resolves strictly from `index.html` -> `main.tsx` and Tailwind `@source`; `tsc` compiles `.ts`/`.tsx` only. |
| **Dev Tooling Impact (`oxfmt --check .`)** | **Minor local lint delay (`~1.8s`)** | Running `pnpm format:check` (`oxfmt --check .`) checks all files including root `*.md` and `docs/*.md`, adding ~0.5–1.0s and flagging Markdown style diffs unrelated to runtime code. |

---

## 6. Issues Identified, Fixes Implemented & Final Recommendation

- **Issues identified:**
  1. Zero runtime, bundle, or deployment issues caused by Markdown files.
  2. Two minor maintainability observations only: (a) 3 historical root tracker files (`BUG_TRACKER.md`, `KNOWN_ISSUES.md`, `REMAINING_ISSUES.md`) overlap newer QA/readiness docs under `docs/`; (b) `oxfmt` scans `.md` files unless restricted to code directories (`src apps functions/src scripts`).
- **Fixes implemented:** **None** — per audit rules, since no measurable runtime/build defect exists and deleting documentation unnecessarily is disallowed, zero application or documentation files were altered or removed.
- **Final Recommendation:**
  1. Keep all architectural, QA, deployment, and compliance Markdown documentation intact outside `public/` and `src/`.
  2. Never add Markdown files under `public/` (which is copied verbatim to `dist/`) or import `.md` directly into React components.
  3. Optionally archive historical root tracker docs (`BUG_TRACKER.md`, `KNOWN_ISSUES.md`, `REMAINING_ISSUES.md`) into `docs/archive/` in a cleanup PR if cleaner root navigation is desired, and scope formatting scripts (`package.json`) to source directories when running strict format checks in CI.
