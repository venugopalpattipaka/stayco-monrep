# StayCo - Cloudflare CDN, DNS Proxy & Global Edge Acceleration Guide

This document describes how to configure Cloudflare CDN & DNS Proxy for the StayCo live production environment to achieve **< 100ms global latency**, automatic Brotli compression, DDoS protection, and SSL encryption.

---

## 1. Cloudflare DNS Setup

1. **Create / Select Cloudflare Account**:
   - Add your custom domain (e.g. `stayco.in` or `stayco.app`).
   - Change your domain's Nameservers at your registrar (GoDaddy, Namecheap, Hostinger, etc.) to Cloudflare's assigned nameservers.

2. **Add Firebase Hosting DNS Records in Cloudflare**:
   - In Firebase Console > Hosting > **Add custom domain**:
   - Firebase will provide two IP addresses for `A` records and a verification `TXT` record.
   - In Cloudflare DNS tab, create the following records:
     | Type | Name | Content / Target | Proxy status | TTL |
     | :--- | :--- | :--- | :--- | :--- |
     | **A** | `@` (root) | `199.36.158.100` *(Firebase IP 1)* | **Proxied (Orange Cloud)** | Auto |
     | **A** | `@` (root) | `199.36.158.100` *(Firebase IP 2)* | **Proxied (Orange Cloud)** | Auto |
     | **CNAME** | `www` | `stayco.in` (or `@`) | **Proxied (Orange Cloud)** | Auto |
     | **TXT** | `@` | `firebase=stayco-37344` *(verification)* | DNS only (Grey Cloud) | Auto |

---

## 2. SSL/TLS Encryption Mode

1. Navigate to **SSL/TLS** in Cloudflare Dashboard.
2. Select **Full (strict)** or **Full**.
   > **Important:** Firebase Hosting provides its own Let's Encrypt SSL certificate at the origin. Using **Full** or **Full (strict)** ensures end-to-end HTTPS encryption between the visitor, Cloudflare Edge, and Firebase.
3. Under **Edge Certificates**:
   - Turn **Always Use HTTPS** ON.
   - Turn **Minimum TLS Version** to `TLS 1.2` or `TLS 1.3`.
   - Turn **Opportunistic Encryption** ON.
   - Turn **Automatic HTTPS Rewrites** ON.

---

## 3. Speed & Caching Optimization Rules

1. Under **Speed > Optimization**:
   - **Brotli Compression**: `ON` (reduces text/JS/CSS payloads by an additional 15-20% beyond gzip).
   - **Early Hints**: `ON` (preloads critical fonts and stylesheets).
   - **HTTP/3 (with QUIC)**: `ON` (enables lightning-fast mobile connections even on packet loss).
   - **0-RTT Connection Resumption**: `ON`.

2. Under **Rules > Page Rules (or Cache Rules)**:
   - **Rule 1: Static Assets Cache Everything**
     - URL Match: `*stayco.in/assets/*`
     - Cache Level: **Cache Everything**
     - Edge Cache TTL: **1 month**
     - Browser Cache TTL: **1 year**
   - **Rule 2: Dynamic Index & Auth Bypass**
     - URL Match: `*stayco.in/index.html`
     - Cache Level: **Bypass** (ensures new deployments take effect instantly without stale caches).

---

## 4. Security & Web Application Firewall (WAF)

1. Under **Security > WAF**:
   - **Security Level**: `Medium` (or `High` during peak traffic).
   - **Bot Fight Mode**: `ON` (blocks malicious scrapers and credential-stuffing bots).
   - **Challenge Passage**: `30 minutes`.

---

## 5. Verification

Once active:
- Test the domain with curl or browser:
  ```bash
  curl -I https://stayco.in/
  ```
- Look for the response headers:
  - `server: cloudflare`
  - `cf-cache-status: HIT` (on `/assets/...` requests)
  - `cf-ray: ...` (processed by your nearest Cloudflare edge PoP e.g. BOM, HYD, MAA).
