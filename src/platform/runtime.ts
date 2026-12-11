import { Capacitor } from "@capacitor/core";

/**
 * Returns true when running inside a native iOS or Android Capacitor shell.
 * Always returns false in standard web browsers, SSR, and Vitest/jsdom.
 */
export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Returns the active Capacitor platform ('ios' | 'android' | 'web').
 */
export function getPlatform(): "ios" | "android" | "web" {
  try {
    const platform = Capacitor.getPlatform();
    if (platform === "ios" || platform === "android") return platform;
    return "web";
  } catch {
    return "web";
  }
}

/**
 * Returns the canonical public HTTPS origin for shareable links and invites.
 * On native mobile, window.location.origin resolves to localhost / capacitor://localhost,
 * so we prefer VITE_PUBLIC_SITE_URL (defaulting to https://stayco.app).
 */
export function getPublicSiteOrigin(): string {
  const configured = String(import.meta.env.VITE_PUBLIC_SITE_URL ?? "")
    .trim()
    .replace(/\/$/, "");
  if (isNativePlatform()) {
    return configured && /^https?:\/\//i.test(configured) ? configured : "https://stayco.app";
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return configured || "https://stayco.app";
}
