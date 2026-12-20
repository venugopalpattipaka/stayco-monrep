import { describe, expect, it } from "vitest";
import { authorizedAppsForRoles, sanitizeRedirectPath } from "./domainConfig";
import { resolveNativeAppPath, resolvePostLoginTarget } from "./postLoginRouting";

const origins = {
  guest: "https://stayco.app",
  host: "https://host.stayco.app",
  admin: "https://admin.stayco.app",
  support: "https://support.stayco.app",
};

describe("postLoginRouting", () => {
  it("routes across subdomains when multiDomainEnabled is true", () => {
    const guest = resolvePostLoginTarget({
      requestedRedirect: null,
      roles: ["guest"],
      appOrigins: origins,
      currentOrigin: origins.guest,
      multiDomainEnabled: true,
    });
    expect(guest).toEqual({
      app: "guest",
      path: "/search",
      origin: "https://stayco.app",
      url: "https://stayco.app/search",
      isCrossOrigin: false,
    });

    const host = resolvePostLoginTarget({
      requestedRedirect: null,
      roles: ["owner", "guest"],
      appOrigins: origins,
      currentOrigin: origins.guest,
      multiDomainEnabled: true,
    });
    expect(host).toEqual({
      app: "host",
      path: "/host/dashboard",
      origin: "https://host.stayco.app",
      url: "https://host.stayco.app/host/dashboard",
      isCrossOrigin: true,
    });

    const supervisor = resolvePostLoginTarget({
      requestedRedirect: "/host/bookings",
      roles: ["supervisor", "guest"],
      appOrigins: origins,
      currentOrigin: origins.guest,
      multiDomainEnabled: true,
    });
    expect(supervisor.url).toBe("https://host.stayco.app/host/bookings");
    expect(supervisor.isCrossOrigin).toBe(true);

    const support = resolvePostLoginTarget({
      requestedRedirect: null,
      roles: ["support_agent"],
      appOrigins: origins,
      currentOrigin: origins.guest,
      multiDomainEnabled: true,
    });
    expect(support.url).toBe("https://support.stayco.app/admin/support");
    expect(support.isCrossOrigin).toBe(true);

    const admin = resolvePostLoginTarget({
      requestedRedirect: null,
      roles: ["super_admin"],
      appOrigins: origins,
      currentOrigin: origins.guest,
      multiDomainEnabled: true,
    });
    expect(admin.url).toBe("https://admin.stayco.app/admin");
    expect(admin.isCrossOrigin).toBe(true);
  });

  it("prevents guests from redirecting to host/admin/support or external origins", () => {
    const target = resolvePostLoginTarget({
      requestedRedirect: "/admin/payouts",
      requestedApp: "admin",
      roles: ["guest"],
      appOrigins: origins,
      currentOrigin: origins.guest,
      multiDomainEnabled: true,
    });
    expect(target.app).toBe("guest");
    expect(target.url).toBe("https://stayco.app/search");
    expect(target.isCrossOrigin).toBe(false);

    expect(sanitizeRedirectPath("https://evil.example")).toBe("");
    expect(sanitizeRedirectPath("//evil.example/login")).toBe("");
  });

  it("keeps support_agent isolated from admin-only permissions", () => {
    expect(authorizedAppsForRoles(["support_agent"])).toEqual(["support"]);
    expect(authorizedAppsForRoles(["operations_admin"])).toEqual(["admin", "support"]);
    expect(authorizedAppsForRoles(["finance_admin"])).toEqual(["admin"]);
  });

  it("preserves same-origin routing when multiDomainEnabled is false", () => {
    const host = resolvePostLoginTarget({
      requestedRedirect: null,
      roles: ["owner"],
      appOrigins: origins,
      currentOrigin: origins.guest,
      multiDomainEnabled: false,
    });
    expect(host.isCrossOrigin).toBe(false);
    expect(host.path).toBe("/host/dashboard");
    expect(host.origin).toBe("https://stayco.app");
  });

  it("routes all roles accurately inside the unified StayCo mobile APK", () => {
    expect(
      resolveNativeAppPath({
        pinnedApp: null,
        requestedRedirect: null,
        roles: ["guest"],
      }),
    ).toBe("/");

    expect(
      resolveNativeAppPath({
        pinnedApp: null,
        requestedRedirect: null,
        roles: ["owner", "guest"],
      }),
    ).toBe("/host/dashboard");

    expect(
      resolveNativeAppPath({
        pinnedApp: null,
        requestedRedirect: null,
        roles: ["supervisor", "guest"],
      }),
    ).toBe("/host/dashboard");

    expect(
      resolveNativeAppPath({
        pinnedApp: null,
        requestedRedirect: null,
        roles: ["support_agent"],
      }),
    ).toBe("/admin/support");

    expect(
      resolveNativeAppPath({
        pinnedApp: null,
        requestedRedirect: null,
        roles: ["super_admin"],
      }),
    ).toBe("/admin");

    expect(
      resolveNativeAppPath({
        pinnedApp: null,
        requestedRedirect: "/admin/payouts",
        roles: ["guest"],
      }),
    ).toBe("/");
  });

  it("preserves /booking/:id redirect when host opens a booking confirmation link", () => {
    const hostBookingTarget = resolvePostLoginTarget({
      requestedRedirect: "/booking/b_123",
      requestedApp: "host",
      roles: ["owner", "guest"],
      appOrigins: origins,
      currentOrigin: origins.guest,
      multiDomainEnabled: true,
    });
    expect(hostBookingTarget.app).toBe("host");
    expect(hostBookingTarget.url).toBe("https://host.stayco.app/booking/b_123");
    expect(hostBookingTarget.isCrossOrigin).toBe(true);

    expect(
      resolveNativeAppPath({
        pinnedApp: "host",
        requestedRedirect: "/booking/b_123",
        roles: ["owner"],
      }),
    ).toBe("/booking/b_123");
  });
});
