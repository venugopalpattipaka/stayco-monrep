import { describe, expect, it } from "vitest";
import {
  authorizedAppsForRoles,
  normalizeRoleSet,
  primaryAppForUser,
  resolveDestinationForUser,
  resolvePrimaryRole,
  resolveVerifiedRoleSet,
  sanitizeRelativePath,
} from "../src/auth/rolePolicy";

const appOrigins = {
  guest: "https://stayco.app",
  host: "https://host.stayco.app",
  admin: "https://admin.stayco.app",
  support: "https://support.stayco.app",
};

describe("Role policy & cross-domain routing", () => {
  it("resolves authorized applications per role without privilege leakage", () => {
    expect(authorizedAppsForRoles(["guest"])).toEqual(["guest"]);
    expect(authorizedAppsForRoles(["owner", "guest"])).toEqual(["host", "guest"]);
    expect(authorizedAppsForRoles(["supervisor", "guest"])).toEqual(["host", "guest"]);
    expect(authorizedAppsForRoles(["owner", "supervisor", "guest"])).toEqual(["host", "guest"]);
    expect(authorizedAppsForRoles(["support_agent"])).toEqual(["support"]);
    expect(authorizedAppsForRoles(["finance_admin"])).toEqual(["admin"]);
    expect(authorizedAppsForRoles(["property_reviewer"])).toEqual(["admin"]);
    expect(authorizedAppsForRoles(["operations_admin"])).toEqual(["admin", "support"]);
    expect(authorizedAppsForRoles(["super_admin"])).toEqual(["admin", "support"]);
  });

  it("normalizes multi-role sets deterministically", () => {
    const roles = normalizeRoleSet(["guest", "supervisor", "owner", "owner"]);
    expect(roles).toEqual(["owner", "supervisor", "guest"]);
    expect(resolvePrimaryRole(roles)).toBe("owner");

    const withStaff = normalizeRoleSet(["owner", "operations_admin"], { includeGuest: true });
    expect(resolvePrimaryRole(withStaff)).toBe("operations_admin");
  });

  it("routes each role to its authorized target domain", () => {
    for (const [roles, expectedUrl] of [
      [["guest"], "https://stayco.app/search"],
      [["owner", "guest"], "https://host.stayco.app/host/dashboard"],
      [["supervisor", "guest"], "https://host.stayco.app/host/dashboard"],
      [["support_agent"], "https://support.stayco.app/admin/support"],
      [["super_admin"], "https://admin.stayco.app/admin"],
    ] as const) {
      const apps = authorizedAppsForRoles([...roles]);
      const dest = resolveDestinationForUser({
        authorizedApps: apps,
        primaryApp: primaryAppForUser(apps),
        appOrigins,
      });
      expect(dest.url).toBe(expectedUrl);
    }
  });

  it("blocks unauthorized cross-domain redirects and open redirect payloads", () => {
    const guestApps = authorizedAppsForRoles(["guest"]);
    for (const badRedirect of [
      "/admin/payouts",
      "/host/earnings",
      "https://evil.example/steal",
      "//evil.example",
      "/\\evil.example",
      "javascript:alert(1)",
    ]) {
      const dest = resolveDestinationForUser({
        authorizedApps: guestApps,
        primaryApp: primaryAppForUser(guestApps),
        appOrigins,
        requestedApp: "admin",
        requestedPath: badRedirect,
      });
      expect(dest.app).toBe("guest");
      expect(dest.origin).toBe("https://stayco.app");
      expect(dest.path).toBe("/search");
    }

    // Support agent cannot escalate to admin payouts
    const supportApps = authorizedAppsForRoles(["support_agent"]);
    const supportAttempt = resolveDestinationForUser({
      authorizedApps: supportApps,
      primaryApp: primaryAppForUser(supportApps),
      appOrigins,
      requestedApp: "admin",
      requestedPath: "/admin/payouts",
    });
    expect(supportAttempt.app).toBe("support");
    expect(supportAttempt.url).toBe("https://support.stayco.app/admin/support");
  });

  it("allows multi-app staff or owners to reach requested authorized paths", () => {
    const opsApps = authorizedAppsForRoles(["operations_admin"]);
    const supportDest = resolveDestinationForUser({
      authorizedApps: opsApps,
      primaryApp: primaryAppForUser(opsApps),
      appOrigins,
      requestedApp: "support",
      requestedPath: "/admin/support/case-1",
    });
    expect(supportDest.url).toBe("https://support.stayco.app/admin/support/case-1");

    const ownerApps = authorizedAppsForRoles(["owner", "guest"]);
    const guestBooking = resolveDestinationForUser({
      authorizedApps: ownerApps,
      primaryApp: primaryAppForUser(ownerApps),
      appOrigins,
      requestedApp: "guest",
      requestedPath: "/account/bookings",
    });
    expect(guestBooking.url).toBe("https://stayco.app/account/bookings");
  });

  it("sanitizes relative redirect paths strictly", () => {
    expect(sanitizeRelativePath("/search?city=Goa#map")).toBe("/search?city=Goa#map");
    expect(sanitizeRelativePath("https://evil.example")).toBe("");
    expect(sanitizeRelativePath("//evil.example")).toBe("");
    expect(sanitizeRelativePath("/admin\n")).toBe("");
  });

  it("keeps staff-only accounts free of guest role unless explicitly claimed", () => {
    const staffOnly = resolveVerifiedRoleSet({
      customClaims: { role: "super_admin", roles: ["super_admin"] },
      profileRole: "guest",
    });
    expect(staffOnly).toEqual({ role: "super_admin", roles: ["super_admin"] });
    expect(authorizedAppsForRoles(staffOnly.roles)).toEqual(["admin", "support"]);

    const guestUser = resolveVerifiedRoleSet({
      customClaims: {},
      profileRole: "guest",
    });
    expect(guestUser).toEqual({ role: "guest", roles: ["guest"] });

    const staffPlusGuest = resolveVerifiedRoleSet({
      customClaims: { role: "super_admin", roles: ["super_admin", "guest"] },
    });
    expect(staffPlusGuest).toEqual({ role: "super_admin", roles: ["super_admin", "guest"] });
    expect(authorizedAppsForRoles(staffPlusGuest.roles)).toEqual(["admin", "support", "guest"]);
  });
});
