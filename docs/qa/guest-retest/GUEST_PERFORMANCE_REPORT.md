# Guest Module Performance Measurement Report (Phase 19)

*Notice per QA rule 22: All measurements below reflect **local development (`http://localhost:8443`)** and **local built preview (`http://127.0.0.1:4173`, `dist/guest-web`)**. Production RUM (`stayco-37344`) was NOT measured.*

---

## 1. Real Chrome DevTools Measurements (`http://localhost:8443` — Vite Unbundled Dev Mode)
Captured by `cc87d785` (`Chrome 159.0.0.0`):

| Route | Mode | TTFB (ms) | FCP (ms) | LCP (ms) | CLS | DCL (ms) | Load (ms) | Requests | JS Transfer / Encoded (KB) | CSS Transfer / Encoded (KB) | Img Transfer / Encoded (KB) | Long Tasks (>50ms) | Console / HTTP >=400 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|---|---|---|---|
| `/` | Cold | 10 | 752 | 3068 | 0 | 620 | 835 | 113 | 19,325.8 / — | 112.5 / — | 791.9 / — | 14 (`55–388ms`) | 0 / 0 |
| `/` | Warm | 10 | 804 | 3252 | 0 | 674 | 862 | 114 | 18.5 / 20,849.9 | 0 / 192.2 | 0.3 / 791.6 | 16 (`58–409ms`) | 0 / 0 |
| `/search?destination=Hanamkonda` | Warm | 14 | 836 | 6280 | 0 | 705 | 906 | 115 | 19.9 / 21,060.6 | 0 / 192.2 | 0.3 / 0 | 13 (`64–542ms`) | 0 / 0 |
| `/properties/vrukshavihaar?...` | Warm | 16 | 792 | 6600 | 0 | 658 | 843 | 154 | 22.9 / 22,656.9 | 0 / 192.2 | 0.3 / 0 | 15 (`51–835ms`) | 0 / 0 |
| `/login` | Warm | 10 | 676 | 1176 | 0.0009 | 544 | 762 | 82 | 12.9 / 18,121.3 | 0 / 192.2 | 0.3 / 0 | 7 (`55–416ms`) | 0 / 0 |
| `/contact` | Warm | 7 | 624 | 1056 | 0 | 497 | 693 | 79 | 49.8 / 12,610.3 | 0 / 192.2 | 0.3 / 0 | 5 (`54–405ms`) | 0 / 0 |
| `/help` | Warm | 8 | 680 | 1212 | 0.0009 | 564 | 751 | 78 | 12.0 / 11,502.2 | 0 / 192.2 | 0.3 / 0 | 7 (`53–437ms`) | 0 / 0 |

---

## 2. Playwright Production-Build Preview Benchmarks (`http://127.0.0.1:4173`, `dist/guest-web`, `STAYCO_PREVIEW=1`)
Captured directly from `e2e/performance.spec.ts` (`steps/5099/output.txt`):

| Viewport | Route | FCP (ms) | DCL (ms) | Load (ms) | Resources | Transfer Size (KB) |
|---|---|---:|---:|---:|---:|---:|
| Desktop | `/` (Storefront Home) | 2688 | 2394 | 2419 | 16 | 370.2 |
| Desktop | `/search?location=Hyderabad` | 1764 | 1631 | 1642 | 17 | 370.2 |
| Desktop | `/pricing` | 1592 | 1474 | 1485 | 17 | 370.2 |
| Desktop | `/login` | 984 | 858 | 870 | 20 | 381.0 |
| Desktop | `/help` | 952 | 826 | 835 | 17 | 370.2 |
| Desktop | `/cancellation-policy` | 948 | 856 | 866 | 17 | 370.2 |
| Mobile (`iPhone 13`) | `/` (Storefront Home) | 368 | 261 | 269 | 28 | 401.0 |
| Mobile (`iPhone 13`) | `/search?location=Hyderabad` | 412 | 317 | 326 | 29 | 408.1 |
| Mobile (`iPhone 13`) | `/pricing` | 448 | 347 | 356 | 20 | 377.4 |
| Mobile (`iPhone 13`) | `/login` | 476 | 372 | 382 | 20 | 381.0 |
| Mobile (`iPhone 13`) | `/help` | 404 | 314 | 323 | 19 | 377.5 |
| Mobile (`iPhone 13`) | `/cancellation-policy` | 372 | 277 | 286 | 19 | 375.2 |

*(Note: Mobile run hit warm browser/server cache after desktop workers; Desktop cold `Storefront Home` FCP `2688ms` vs subsequent warm routes `948–1764ms`.)*

---

## 3. Target Comparison & Slowest Screens Analysis

| Reference Target | Local Result | Assessment |
|---|---|---|
| **LCP <= 2.5 s** | Dev mode: `/login` `1.18s`, `/contact` `1.06s`, `/help` `1.21s` (**Pass**); `/` `3.07s–3.25s`, `/search` `6.28s`, `/properties/vrukshavihaar` `6.60s` (**Slow in unbundled dev mode** waiting on async Firestore + `media-staging.stayco.app` gallery image decode) | Preview build reduces JS transfer from ~20MB unbundled dev to `370–408 KB` total; `/search` & `/properties/:slug` LCP remains network-bound by live Firestore query + large hero image fetch. |
| **CLS <= 0.1** | `0` to `0.0009` across all measured pages | **PASS** — Excellent visual layout stability. |
| **Critical API / Network Failures** | `0` failed API calls (`status >= 400`) across all tested Guest flows (`1` minor `/favicon.ico 404` on localhost) | **PASS** |
| **Booking / Availability API p95** | Backend emulator unit runs (`phase5QaAndLoad` `302ms` total for 3 concurrency tests; `[availability.performance]` `0–2ms` unit checks locally). Staging live API p95 load testing under sustained traffic was **NOT TESTED** in browser-only run. | **INCOMPLETE** (Requires staging load telemetry) |
