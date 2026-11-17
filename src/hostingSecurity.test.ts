import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

type HostingConfig = {
  target: string;
  rewrites: { source: string; destination: string }[];
  headers: { source: string; headers: { key: string; value: string }[] }[];
};

const firebaseConfig = JSON.parse(
  readFileSync(new URL("../firebase.json", import.meta.url), "utf8"),
) as { hosting: HostingConfig[] };

function getHosting(target: string) {
  const hosting = firebaseConfig.hosting.find((entry) => entry.target === target);
  expect(hosting, `missing ${target} hosting target`).toBeDefined();
  return hosting!;
}

function getHeader(hosting: HostingConfig, source: string, key: string) {
  const rule = hosting.headers.find((entry) => entry.source === source);
  return rule?.headers.find((header) => header.key === key)?.value;
}

it("keeps the report-only security candidate staging-only", () => {
  const staging = getHosting("staging");
  const production = getHosting("production");
  const candidate = getHeader(staging, "**", "Content-Security-Policy-Report-Only");

  expect(candidate).toBeTruthy();
  expect(candidate).toContain("default-src 'self'");
  expect(candidate).toContain("object-src 'none'");
  expect(candidate).toContain("frame-ancestors 'none'");
  expect(candidate).toContain("require-trusted-types-for 'script'");
  expect(candidate).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  expect(candidate).not.toContain("'unsafe-eval'");
  expect(candidate).not.toMatch(/\*\./);
  expect(getHeader(production, "**", "Content-Security-Policy-Report-Only")).toBeUndefined();
  expect(getHeader(staging, "**", "Cross-Origin-Opener-Policy-Report-Only")).toBe(
    "same-origin-allow-popups",
  );
  expect(getHeader(production, "**", "Cross-Origin-Opener-Policy-Report-Only")).toBeUndefined();
});

it("preserves enforced protections, SPA scope and versioned asset caching", () => {
  const staging = getHosting("staging");
  const production = getHosting("production");
  const enforced = getHeader(staging, "**", "Content-Security-Policy");

  expect(enforced).toContain("script-src 'self' 'unsafe-inline'");
  expect(getHeader(staging, "**", "X-Content-Type-Options")).toBe("nosniff");
  expect(getHeader(staging, "**", "X-Frame-Options")).toBe("DENY");
  expect(getHeader(staging, "**", "X-Robots-Tag")).toBe("noindex, nofollow");
  expect(getHeader(staging, "/index.html", "Cache-Control")).toBe("no-store, max-age=0");
  expect(getHeader(staging, "/assets/**", "Cache-Control")).toContain("immutable");
  expect(getHeader(staging, "/hero/**", "Cache-Control")).toContain("immutable");
  expect(getHeader(staging, "/fonts/**", "Cache-Control")).toContain("immutable");
  expect(getHeader(staging, "/brand/**", "Cache-Control")).toContain("immutable");
  expect(staging.rewrites).toEqual([{ source: "**", destination: "/index.html" }]);
  expect(production.rewrites).toEqual([{ source: "**", destination: "/index.html" }]);
  expect(getHeader(production, "**", "Content-Security-Policy-Report-Only")).toBeUndefined();
});

it("keeps the static sitemap production-only and bounded to approved public routes", () => {
  const sitemap = readFileSync(new URL("../public/sitemap.xml", import.meta.url), "utf8");
  expect(sitemap).toContain("https://stayco.app/");
  expect(sitemap).not.toContain("stayo-staging.web.app");
  expect(sitemap).not.toContain("https://stayco.app/search");
  expect(sitemap).not.toMatch(/https:\/\/stayco\.app\/(admin|host\/dashboard|account|checkout|booking)/);
});
