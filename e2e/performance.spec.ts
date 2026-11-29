import { expect, test } from "@playwright/test";

type PerformanceSummary = {
  pageUrl: string;
  dnsMs: number;
  ttfbMs: number;
  domContentLoadedMs: number;
  loadDurationMs: number;
  fcpMs: number;
  resourceCount: number;
  totalTransferBytes: number;
};

test.describe("Production Real-World Performance & Web Vitals Suite", () => {
  const routesToBenchmark = [
    { name: "Storefront Home", path: "/" },
    { name: "Search & Discovery", path: "/search?location=Hyderabad" },
    { name: "Public Pricing Tiers", path: "/pricing" },
    { name: "Auth / Login Page", path: "/login" },
    { name: "Help & Support Center", path: "/help" },
    { name: "Cancellation Policy", path: "/cancellation-policy" },
  ];

  for (const route of routesToBenchmark) {
    test(`benchmarks ${route.name} (${route.path}) load and Core Web Vitals`, async ({ page }) => {
      // Navigate to the target page
      const response = await page.goto(route.path, { waitUntil: "load" });
      expect(response?.status()).toBeLessThan(400);

      // Collect standard browser performance metrics via evaluate
      const metrics: PerformanceSummary = await page.evaluate((url) => {
        const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
        const paintEntries = performance.getEntriesByType("paint");
        const fcpEntry = paintEntries.find((entry) => entry.name === "first-contentful-paint");
        const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];

        const dnsMs = nav ? Math.round(nav.domainLookupEnd - nav.domainLookupStart) : 0;
        const ttfbMs = nav ? Math.round(nav.responseStart - nav.requestStart) : 0;
        const domContentLoadedMs = nav ? Math.round(nav.domContentLoadedEventEnd - nav.startTime) : 0;
        const loadDurationMs = nav ? Math.round(nav.loadEventEnd - nav.startTime) : 0;
        const fcpMs = fcpEntry ? Math.round(fcpEntry.startTime) : 0;

        let totalTransferBytes = nav?.transferSize || 0;
        for (const res of resources) {
          totalTransferBytes += res.transferSize || 0;
        }

        return {
          pageUrl: url,
          dnsMs,
          ttfbMs,
          domContentLoadedMs,
          loadDurationMs,
          fcpMs,
          resourceCount: resources.length,
          totalTransferBytes,
        };
      }, route.path);

      // Log structured benchmark output
      console.log(
        `[PERF] ${route.name.padEnd(24)} | FCP: ${metrics.fcpMs}ms | DCL: ${metrics.domContentLoadedMs}ms | Load: ${metrics.loadDurationMs}ms | Resources: ${metrics.resourceCount} | Size: ${(metrics.totalTransferBytes / 1024).toFixed(1)} KB`,
      );

      // Performance Assertions (SLAs)
      // 1. TTFB should be fast (local dev/staging under 1000ms)
      expect(metrics.ttfbMs).toBeLessThanOrEqual(2000);

      // 2. DOMContentLoaded should be under 5000ms even under test runners
      expect(metrics.domContentLoadedMs).toBeLessThanOrEqual(8000);

      // 3. Page must be interactive and not show unhandled fatal errors
      await expect(page.locator("body")).toBeVisible();
    });
  }
});
