import type { AppKey } from "../environmentSafety.js";

export const STAFF_ROLES = [
  "super_admin",
  "operations_admin",
  "property_reviewer",
  "finance_admin",
  "support_agent",
  "content_manager",
  "analyst",
] as const;

export type StaffRoleName = (typeof STAFF_ROLES)[number];
export type CustomStaffRoleName = `custom_${string}`;

export const CUSTOM_STAFF_ROLE_PATTERN = /^custom_[a-z0-9_]{3,40}$/;

const SUPPORT_ONLY_PERMISSIONS = new Set(["guests.read", "bookings.read", "support.manage"]);

export const DEFAULT_STAFF_PERMISSIONS: Record<StaffRoleName, readonly string[]> = {
  super_admin: [
    "properties.read",
    "properties.review",
    "properties.approve",
    "properties.publish",
    "properties.suspend",
    "owners.read",
    "owners.verify",
    "owners.suspend",
    "guests.read",
    "guests.suspend",
    "bookings.read",
    "bookings.manage",
    "bookings.cancel",
    "payments.read",
    "refunds.initiate",
    "refunds.approve",
    "payouts.manage",
    "support.manage",
    "content.manage",
    "reports.export",
    "staff.manage",
    "roles.manage",
    "settings.manage",
    "audit.read",
    "system.emergency_control",
  ],
  operations_admin: [
    "properties.read",
    "properties.review",
    "properties.approve",
    "properties.publish",
    "properties.suspend",
    "owners.read",
    "owners.verify",
    "owners.suspend",
    "guests.read",
    "guests.suspend",
    "bookings.read",
    "bookings.manage",
    "bookings.cancel",
    "support.manage",
    "audit.read",
  ],
  property_reviewer: ["properties.read", "properties.review", "properties.approve", "owners.read"],
  finance_admin: [
    "payments.read",
    "refunds.initiate",
    "refunds.approve",
    "payouts.manage",
    "reports.export",
    "audit.read",
  ],
  support_agent: ["guests.read", "bookings.read", "support.manage"],
  content_manager: ["content.manage"],
  analyst: ["reports.export"],
};

export function isStaffRoleName(role: unknown): role is StaffRoleName | CustomStaffRoleName {
  if (typeof role !== "string") return false;
  return (STAFF_ROLES as readonly string[]).includes(role) || CUSTOM_STAFF_ROLE_PATTERN.test(role);
}

export function isKnownRole(role: unknown): role is string {
  return role === "guest" || role === "owner" || role === "supervisor" || isStaffRoleName(role);
}

export function normalizeRoleSet(
  rawRoles: Array<unknown>,
  options: { hasActiveSupervisor?: boolean; includeGuest?: boolean } = {},
): string[] {
  const valid = new Set<string>();
  for (const r of rawRoles) {
    if (isKnownRole(r)) valid.add(r);
  }
  if (options.hasActiveSupervisor) {
    valid.add("supervisor");
  }
  if (options.includeGuest || valid.size === 0) {
    valid.add("guest");
  }
  // Order deterministically: staff first, then owner, supervisor, guest
  const ordered: string[] = [];
  for (const r of valid) {
    if (isStaffRoleName(r)) ordered.push(r);
  }
  if (valid.has("owner")) ordered.push("owner");
  if (valid.has("supervisor")) ordered.push("supervisor");
  if (valid.has("guest")) ordered.push("guest");
  return ordered;
}

export function resolvePrimaryRole(roles: readonly string[]): string {
  return (
    roles.find((r) => isStaffRoleName(r)) ??
    roles.find((r) => r === "owner") ??
    roles.find((r) => r === "supervisor") ??
    roles.find((r) => r === "guest") ??
    "guest"
  );
}

/**
 * Resolves the authoritative role set from verified Firebase Auth custom claims
 * and safe Firestore fallbacks without leaking `guest` into staff-only accounts.
 */
export function resolveVerifiedRoleSet(params: {
  customClaims?: { role?: unknown; roles?: unknown } | null;
  profileRole?: unknown;
  profileRoles?: unknown;
  hasActiveSupervisor?: boolean;
  forceStaffRole?: string | null;
}): { role: string; roles: string[] } {
  const {
    customClaims,
    profileRole,
    profileRoles,
    hasActiveSupervisor = false,
    forceStaffRole = null,
  } = params;

  if (forceStaffRole && isStaffRoleName(forceStaffRole)) {
    const roles = normalizeRoleSet([forceStaffRole], {
      hasActiveSupervisor,
      includeGuest: false,
    });
    return { role: resolvePrimaryRole(roles), roles };
  }

  const claimedRoles: unknown[] = [];
  if (Array.isArray(customClaims?.roles)) {
    claimedRoles.push(...customClaims.roles);
  }
  if (customClaims?.role) {
    claimedRoles.push(customClaims.role);
  }

  // Only non-staff customer roles (guest/owner) may fall back to server-protected Firestore profile fields
  // if custom claims are missing during legacy migration; staff privileges strictly require custom claims.
  const hasStaffClaim = claimedRoles.some((r) => isStaffRoleName(r));
  if (!hasStaffClaim) {
    if (profileRole === "owner" || profileRole === "guest") {
      claimedRoles.push(profileRole);
    }
    if (Array.isArray(profileRoles)) {
      for (const r of profileRoles) {
        if (r === "owner" || r === "guest") claimedRoles.push(r);
      }
    }
  }

  const roles = normalizeRoleSet(claimedRoles, {
    hasActiveSupervisor,
    includeGuest: !hasStaffClaim || claimedRoles.includes("guest"),
  });
  return { role: resolvePrimaryRole(roles), roles };
}

export function effectiveStaffPermissions(
  roles: readonly string[],
  configuredPermissions?: readonly string[] | null,
): string[] {
  const staffRole = roles.find((r) => isStaffRoleName(r));
  if (!staffRole) return [];
  if (staffRole === "super_admin") {
    return [...DEFAULT_STAFF_PERMISSIONS.super_admin];
  }
  if (Array.isArray(configuredPermissions)) {
    return configuredPermissions.filter((p): p is string => typeof p === "string");
  }
  if ((STAFF_ROLES as readonly string[]).includes(staffRole)) {
    return [...DEFAULT_STAFF_PERMISSIONS[staffRole as StaffRoleName]];
  }
  return [];
}

export function authorizedAppsForRoles(
  roles: readonly string[],
  staffPermissions: readonly string[] = [],
): AppKey[] {
  const apps = new Set<AppKey>();
  const staffRole = roles.find((r) => isStaffRoleName(r));

  if (staffRole) {
    const perms = staffPermissions.length
      ? staffPermissions
      : effectiveStaffPermissions(roles, null);
    const hasSupport =
      staffRole === "super_admin" ||
      staffRole === "operations_admin" ||
      staffRole === "support_agent" ||
      perms.includes("support.manage");
    const hasAdmin =
      staffRole === "super_admin" ||
      perms.some((perm) => !SUPPORT_ONLY_PERMISSIONS.has(perm)) ||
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

export function primaryAppForUser(authorizedApps: readonly AppKey[]): AppKey {
  if (authorizedApps.includes("admin")) return "admin";
  if (authorizedApps.includes("support")) return "support";
  if (authorizedApps.includes("host")) return "host";
  return "guest";
}

export function defaultPathForApp(app: AppKey): string {
  switch (app) {
    case "admin":
      return "/admin";
    case "support":
      return "/admin/support";
    case "host":
      return "/host/dashboard";
    case "guest":
    default:
      return "/search";
  }
}

export function sanitizeRelativePath(requested: string | null | undefined): string {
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
    const parsed = new URL(requested, origin);
    if (parsed.origin !== origin) return "";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "";
  }
}

export function appForRequestedPath(path: string): AppKey | null {
  if (!path) return null;
  if (
    path === "/admin/support" ||
    path.startsWith("/admin/support/") ||
    path.startsWith("/support")
  ) {
    return "support";
  }
  if (path === "/admin" || path.startsWith("/admin/") || path.startsWith("/admin?")) {
    return "admin";
  }
  if (
    (path.startsWith("/host/") &&
      !path.startsWith("/host/onboarding") &&
      !path.startsWith("/host/pricing")) ||
    path.startsWith("/host?") ||
    path.startsWith("/supervisor/")
  ) {
    return "host";
  }
  return null;
}

export function resolveDestinationForUser(params: {
  authorizedApps: readonly AppKey[];
  primaryApp: AppKey;
  appOrigins: Record<AppKey, string>;
  requestedApp?: AppKey | null;
  requestedPath?: string | null;
}): { app: AppKey; origin: string; path: string; url: string } {
  const safePath = sanitizeRelativePath(params.requestedPath);
  const pathApp = appForRequestedPath(safePath);

  let targetApp: AppKey = params.primaryApp;
  if (params.requestedApp && params.authorizedApps.includes(params.requestedApp)) {
    targetApp = params.requestedApp;
  } else if (pathApp && params.authorizedApps.includes(pathApp)) {
    targetApp = pathApp;
  }

  let finalPath = defaultPathForApp(targetApp);
  if (safePath) {
    const isPathMatchingApp =
      (targetApp === "admin" && (pathApp === "admin" || pathApp === "support")) ||
      (targetApp === "support" && pathApp === "support") ||
      (targetApp === "host" &&
        (pathApp === "host" ||
          safePath.startsWith("/account/") ||
          safePath.startsWith("/booking/") ||
          safePath.startsWith("/booking-invoice"))) ||
      (targetApp === "guest" &&
        (pathApp === null ||
          safePath.startsWith("/host/onboarding") ||
          safePath.startsWith("/host/pricing")));
    if (isPathMatchingApp) {
      finalPath = safePath;
    }
  }

  const origin = params.appOrigins[targetApp];
  return {
    app: targetApp,
    origin,
    path: finalPath,
    url: `${origin}${finalPath}`,
  };
}
