import {
  getConfiguredAppOrigins,
  isMultiDomainRoutingEnabled,
  isPinnedAppBuild,
  type AppKey,
} from "@/lib/domainConfig";
import { isNativePlatform } from "@/platform";
import { navigateToApplication } from "@/services/sessionService";

export type PortalEnvironmentLabel = "Staging" | "Local" | "Production";

/**
 * Resolves the environment badge shown in staff portal headers without relying solely on build mode.
 */
export function getPortalEnvironmentLabel(): PortalEnvironmentLabel {
  const isStaging =
    import.meta.env.MODE === "staging" ||
    (typeof window !== "undefined" && window.location.hostname.includes("staging"));
  if (isStaging) return "Staging";
  if (import.meta.env.DEV) return "Local";
  return "Production";
}

/**
 * Formats a URL path segment for breadcrumbs while keeping technical document/reference IDs verbatim.
 */
export function formatBreadcrumbSegment(crumb: string): {
  label: string;
  isTechnicalId: boolean;
} {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(crumb);
  const isOpaqueToken = crumb.length >= 16 && /^[a-zA-Z0-9]+$/.test(crumb);
  const isTechnicalId = crumb.includes("_") || isUuid || isOpaqueToken;
  return {
    isTechnicalId,
    label: isTechnicalId ? crumb : crumb.replace(/-/g, " "),
  };
}

/**
 * Navigates to the public Guest storefront without triggering a cross-domain handoff callable for staff-only accounts.
 */
export function openStorefrontForSession(
  authorizedApps: readonly AppKey[],
  navigate: (to: string) => void,
): void {
  if (isNativePlatform() && !isPinnedAppBuild()) {
    navigate("/");
    return;
  }
  if (authorizedApps.includes("guest") || !isMultiDomainRoutingEnabled()) {
    void navigateToApplication("guest", "/", navigate).catch(() => {
      window.location.assign(`${getConfiguredAppOrigins().guest}/`);
    });
    return;
  }
  window.location.assign(`${getConfiguredAppOrigins().guest}/`);
}
