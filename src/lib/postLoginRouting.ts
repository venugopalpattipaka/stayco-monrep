import { loginDestination } from "@/lib/loginDestination";
import {
  authorizedAppsForRoles,
  getConfiguredAppOrigins,
  getCurrentOrigin,
  isMultiDomainRoutingEnabled,
  sanitizeRedirectPath,
  type AppKey,
} from "@/lib/domainConfig";
import type { StaffPermission } from "@/lib/roles";
import { isStaffRole } from "@/lib/roles";
import type { UserRole } from "@/types/firestore";

export type PostLoginTarget = {
  app: AppKey;
  path: string;
  origin: string;
  url: string;
  isCrossOrigin: boolean;
};

function inferRequestedApp(
  requestedAppParam: string | null | undefined,
  safePath: string,
): AppKey | null {
  if (
    requestedAppParam === "guest" ||
    requestedAppParam === "host" ||
    requestedAppParam === "admin" ||
    requestedAppParam === "support"
  ) {
    return requestedAppParam;
  }
  if (!safePath) return null;
  if (
    safePath === "/admin/support" ||
    safePath.startsWith("/admin/support/") ||
    safePath.startsWith("/support")
  ) {
    return "support";
  }
  if (safePath === "/admin" || safePath.startsWith("/admin/") || safePath.startsWith("/admin?")) {
    return "admin";
  }
  if (
    (safePath.startsWith("/host/") &&
      !safePath.startsWith("/host/onboarding") &&
      !safePath.startsWith("/host/pricing")) ||
    safePath.startsWith("/host?") ||
    safePath.startsWith("/supervisor/")
  ) {
    return "host";
  }
  return null;
}

function defaultPathForApp(app: AppKey): string {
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

export function resolvePostLoginTarget(params: {
  requestedRedirect: string | null;
  requestedApp?: string | null;
  roles: readonly UserRole[];
  permissions?: readonly StaffPermission[];
  authorizedApps?: readonly AppKey[];
  appOrigins?: Record<AppKey, string>;
  currentOrigin?: string;
  multiDomainEnabled?: boolean;
}): PostLoginTarget {
  const safePath = sanitizeRedirectPath(params.requestedRedirect);
  const authorizedApps =
    params.authorizedApps && params.authorizedApps.length
      ? params.authorizedApps
      : authorizedAppsForRoles(params.roles, params.permissions);
  const appOrigins = params.appOrigins ?? getConfiguredAppOrigins();
  const currentOrigin = params.currentOrigin ?? getCurrentOrigin();
  const multiDomain = params.multiDomainEnabled ?? isMultiDomainRoutingEnabled();

  const isStaff = params.roles.some(isStaffRole);
  const isHost = params.roles.includes("owner");
  const isSupervisor = params.roles.includes("supervisor");

  const primaryApp: AppKey = authorizedApps.includes("admin")
    ? "admin"
    : authorizedApps.includes("support")
      ? "support"
      : authorizedApps.includes("host")
        ? "host"
        : "guest";

  const requestedApp = inferRequestedApp(params.requestedApp, safePath);
  const targetApp: AppKey =
    requestedApp && authorizedApps.includes(requestedApp) ? requestedApp : primaryApp;

  let path: string;
  if (!multiDomain) {
    if (targetApp === "support" && !safePath.startsWith("/admin/support")) {
      path = "/admin/support";
    } else {
      path = loginDestination(params.requestedRedirect, isStaff, isHost, isSupervisor);
    }
  } else {
    const pathApp = inferRequestedApp(null, safePath);
    const matchesTarget =
      safePath &&
      ((targetApp === "admin" && (pathApp === "admin" || pathApp === "support")) ||
        (targetApp === "support" && pathApp === "support") ||
        (targetApp === "host" &&
          (pathApp === "host" ||
            safePath.startsWith("/account/") ||
            safePath.startsWith("/booking/") ||
            safePath.startsWith("/booking-invoice"))) ||
        (targetApp === "guest" &&
          (pathApp === null ||
            safePath.startsWith("/host/onboarding") ||
            safePath.startsWith("/host/pricing"))));
    path = matchesTarget ? safePath : defaultPathForApp(targetApp);
  }

  const origin = multiDomain ? appOrigins[targetApp] : currentOrigin;
  return {
    app: targetApp,
    path,
    origin,
    url: `${origin}${path}`,
    isCrossOrigin: multiDomain && origin !== currentOrigin,
  };
}

/**
 * Resolves post-login navigation inside Capacitor native builds.
 * Isolated flavor apps (`pinnedApp !== null`) stay inside their portal;
 * unified builds (`pinnedApp === null`) route automatically by authorized role,
 * mirroring the common entry website (`stayco.app`).
 */
export function resolveNativeAppPath(params: {
  pinnedApp: AppKey | null;
  requestedRedirect: string | null;
  requestedApp?: string | null;
  roles: readonly UserRole[];
  permissions?: readonly StaffPermission[];
  authorizedApps?: readonly AppKey[];
}): string {
  const safeRequestedRedirect = sanitizeRedirectPath(params.requestedRedirect);

  if (params.pinnedApp === "host") {
    if (
      safeRequestedRedirect &&
      (safeRequestedRedirect === "/" ||
        safeRequestedRedirect.startsWith("/host/") ||
        safeRequestedRedirect.startsWith("/booking/") ||
        safeRequestedRedirect.startsWith("/booking-invoice") ||
        safeRequestedRedirect.startsWith("/invitation/"))
    ) {
      return safeRequestedRedirect;
    }
    const isHostCapable =
      params.authorizedApps?.includes("host") ||
      params.roles.includes("owner") ||
      params.roles.includes("supervisor");
    return isHostCapable ? "/host/dashboard" : "/";
  }

  if (params.pinnedApp === "admin") {
    if (
      safeRequestedRedirect &&
      (safeRequestedRedirect === "/" || safeRequestedRedirect.startsWith("/admin"))
    ) {
      return safeRequestedRedirect;
    }
    return "/admin";
  }

  if (params.pinnedApp === "support") {
    if (
      safeRequestedRedirect &&
      (safeRequestedRedirect === "/" ||
        safeRequestedRedirect.startsWith("/tickets") ||
        safeRequestedRedirect.startsWith("/bookings") ||
        safeRequestedRedirect.startsWith("/admin/support"))
    ) {
      return safeRequestedRedirect;
    }
    return "/";
  }

  if (params.pinnedApp === "guest") {
    if (
      safeRequestedRedirect &&
      !safeRequestedRedirect.startsWith("/admin") &&
      (!safeRequestedRedirect.startsWith("/host/") ||
        safeRequestedRedirect.startsWith("/host/onboarding") ||
        safeRequestedRedirect.startsWith("/host/pricing"))
    ) {
      return safeRequestedRedirect;
    }
    return "/";
  }

  const target = resolvePostLoginTarget({
    requestedRedirect: params.requestedRedirect,
    requestedApp: params.requestedApp,
    roles: params.roles,
    permissions: params.permissions,
    authorizedApps: params.authorizedApps,
    multiDomainEnabled: false,
  });

  if (target.app === "guest") {
    const isGuestAllowedRedirect =
      Boolean(safeRequestedRedirect) &&
      !safeRequestedRedirect.startsWith("/admin") &&
      !safeRequestedRedirect.startsWith("/tickets") &&
      (!safeRequestedRedirect.startsWith("/host/") ||
        safeRequestedRedirect.startsWith("/host/onboarding") ||
        safeRequestedRedirect.startsWith("/host/pricing"));
    return isGuestAllowedRedirect ? safeRequestedRedirect : "/";
  }
  return target.path;
}
