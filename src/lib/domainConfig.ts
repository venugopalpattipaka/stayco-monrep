import {
  isStaffRole,
  permissions as defaultPermissions,
  staffRoles,
  type StaffPermission,
} from "@/lib/roles";
import type { UserRole } from "@/types/firestore";

export type AppKey = "guest" | "host" | "admin" | "support";

const SUPPORT_ONLY_PERMISSIONS = new Set<StaffPermission>([
  "guests.read",
  "bookings.read",
  "support.manage",
]);

function trimOrigin(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().replace(/\/$/, "");
  if (!cleaned) return "";
  try {
    const parsed = new URL(cleaned);
    if (
      parsed.protocol === "https:" ||
      (parsed.protocol === "http:" &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1"))
    ) {
      return parsed.origin;
    }
  } catch {
    // ignore invalid URL
  }
  return "";
}

export function getCurrentOrigin(): string {
  if (
    typeof window !== "undefined" &&
    window.location?.origin &&
    window.location.origin !== "null"
  ) {
    return window.location.origin;
  }
  return trimOrigin(import.meta.env?.VITE_PUBLIC_SITE_URL) || "https://stayco.app";
}

export function getConfiguredAppOrigins(): Record<AppKey, string> {
  const current = getCurrentOrigin();
  const guest =
    trimOrigin(import.meta.env?.VITE_GUEST_APP_URL) ||
    trimOrigin(import.meta.env?.VITE_PUBLIC_SITE_URL) ||
    current;
  const host = trimOrigin(import.meta.env?.VITE_HOST_APP_URL) || guest;
  const admin = trimOrigin(import.meta.env?.VITE_ADMIN_APP_URL) || guest;
  const support = trimOrigin(import.meta.env?.VITE_SUPPORT_APP_URL) || admin;

  return { guest, host, admin, support };
}

export function isMultiDomainRoutingEnabled(): boolean {
  if (import.meta.env?.VITE_ENABLE_MULTI_DOMAIN_ROUTING === "false") {
    return false;
  }
  if (import.meta.env?.VITE_ENABLE_MULTI_DOMAIN_ROUTING === "true") {
    return true;
  }
  const origins = getConfiguredAppOrigins();
  return new Set(Object.values(origins)).size > 1;
}

export function getAllowedOrigins(): Set<string> {
  const origins = getConfiguredAppOrigins();
  const allowed = new Set<string>(Object.values(origins));
  if (origins.guest === "https://stayco.app") {
    allowed.add("https://www.stayco.app");
  }
  if (import.meta.env?.DEV) {
    for (const port of ["8443", "8444", "8445", "8446", "8447", "4173", "5173", "5000"]) {
      allowed.add(`http://localhost:${port}`);
      allowed.add(`http://127.0.0.1:${port}`);
    }
  }
  return allowed;
}

export function isPinnedAppBuild(): boolean {
  const envRole = import.meta.env?.VITE_APP_ROLE;
  return (
    envRole === "guest" ||
    envRole === "host" ||
    envRole === "admin" ||
    envRole === "support"
  );
}

export function getCurrentAppKey(): AppKey {
  const envRole = import.meta.env?.VITE_APP_ROLE;
  if (envRole === "guest" || envRole === "host" || envRole === "admin" || envRole === "support") {
    return envRole;
  }
  const current = getCurrentOrigin();
  const origins = getConfiguredAppOrigins();
  if (origins.support !== origins.guest && current === origins.support) return "support";
  if (origins.admin !== origins.guest && current === origins.admin) return "admin";
  if (origins.host !== origins.guest && current === origins.host) return "host";
  return "guest";
}

export function authorizedAppsForRoles(
  roles: readonly UserRole[],
  configuredPermissions?: readonly StaffPermission[],
): AppKey[] {
  const apps = new Set<AppKey>();
  const staffRole = roles.find(isStaffRole);

  if (staffRole) {
    const perms: readonly StaffPermission[] =
      configuredPermissions && configuredPermissions.length
        ? configuredPermissions
        : staffRoles.includes(staffRole as (typeof staffRoles)[number])
          ? defaultPermissions[staffRole as (typeof staffRoles)[number]]
          : [];

    const hasSupport =
      staffRole === "super_admin" ||
      staffRole === "operations_admin" ||
      staffRole === "support_agent" ||
      perms.includes("support.manage");

    const hasAdmin =
      staffRole === "super_admin" ||
      perms.some((p) => !SUPPORT_ONLY_PERMISSIONS.has(p)) ||
      (!hasSupport && perms.length > 0);

    if (hasAdmin) apps.add("admin");
    if (hasSupport) apps.add("support");
  }

  if (roles.includes("owner") || roles.includes("supervisor")) {
    apps.add("host");
  }

  if (
    roles.includes("guest") ||
    roles.includes("owner") ||
    roles.includes("supervisor") ||
    apps.size === 0
  ) {
    apps.add("guest");
  }

  return (["admin", "support", "host", "guest"] as const).filter((app) => apps.has(app));
}

export function sanitizeRedirectPath(requested: string | null | undefined): string {
  if (
    !requested ||
    typeof requested !== "string" ||
    !requested.startsWith("/") ||
    requested.startsWith("//") ||
    /[\\\u0000-\u001f]/.test(requested)
  ) {
    return "";
  }
  try {
    const origin = "https://redirect.invalid";
    const url = new URL(requested, origin);
    if (url.origin === origin) {
      return `${url.pathname}${url.search}${url.hash}`;
    }
  } catch {
    // ignore malformed URL
  }
  return "";
}

export function isAllowedRedirectOrigin(candidateUrl: string): URL | null {
  try {
    const parsed = new URL(candidateUrl);
    if (getAllowedOrigins().has(parsed.origin)) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function buildEntryLoginUrl(targetApp: AppKey, returnToPath = "/"): string {
  const origins = getConfiguredAppOrigins();
  const safePath = sanitizeRedirectPath(returnToPath) || "/";
  const currentOrigin = getCurrentOrigin();
  if (!isMultiDomainRoutingEnabled() || currentOrigin === origins.guest) {
    return `/login?app=${targetApp}&redirect=${encodeURIComponent(safePath)}`;
  }
  return `${origins.guest}/login?app=${targetApp}&redirect=${encodeURIComponent(safePath)}`;
}

export const APP_LABELS: Record<AppKey, { name: string; subtitle: string }> = {
  guest: { name: "StayCo Storefront", subtitle: "Browse & manage trips" },
  host: { name: "Host Portal", subtitle: "Properties & operations" },
  admin: { name: "Admin Console", subtitle: "Platform operations" },
  support: { name: "Support Desk", subtitle: "Tickets & resolutions" },
};
