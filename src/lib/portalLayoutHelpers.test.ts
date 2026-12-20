// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { formatBreadcrumbSegment, openStorefrontForSession } from "./portalLayoutHelpers";

const { navigateToApplication, assignMock } = vi.hoisted(() => ({
  navigateToApplication: vi.fn().mockResolvedValue(undefined),
  assignMock: vi.fn(),
}));

vi.mock("@/services/sessionService", () => ({
  navigateToApplication,
}));

vi.mock("@/lib/domainConfig", () => ({
  getConfiguredAppOrigins: () => ({
    guest: "https://stayo-staging.web.app",
    host: "https://stayo-staging-host.web.app",
    admin: "https://stayo-staging-admin.web.app",
    support: "https://stayo-staging-support.web.app",
  }),
  isMultiDomainRoutingEnabled: () => true,
  isPinnedAppBuild: () => true,
}));

describe("portalLayoutHelpers", () => {
  it("preserves technical IDs in breadcrumbs without capitalization", () => {
    expect(formatBreadcrumbSegment("iu_ffe789a7310f72022671b22fb8ea28b6")).toEqual({
      isTechnicalId: true,
      label: "iu_ffe789a7310f72022671b22fb8ea28b6",
    });
    expect(formatBreadcrumbSegment("MIoCVt1SBuY4Y1ivC2HQ")).toEqual({
      isTechnicalId: true,
      label: "MIoCVt1SBuY4Y1ivC2HQ",
    });
    expect(formatBreadcrumbSegment("property-submissions")).toEqual({
      isTechnicalId: false,
      label: "property submissions",
    });
  });

  it("navigates directly to guest origin for staff-only sessions instead of triggering handoff", () => {
    const originalLocation = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...originalLocation, assign: assignMock },
    });
    try {
      const navigate = vi.fn();
      openStorefrontForSession(["admin", "support"], navigate);
      expect(navigateToApplication).not.toHaveBeenCalled();
      expect(assignMock).toHaveBeenCalledWith("https://stayo-staging.web.app/");

      assignMock.mockClear();
      openStorefrontForSession(["admin", "support", "guest"], navigate);
      expect(navigateToApplication).toHaveBeenCalledWith("guest", "/", navigate);
    } finally {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: originalLocation,
      });
    }
  });
});
