// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  authState: {
    user: { uid: "u-1", displayName: "User", email: "user@stayco.app" } as Record<
      string,
      unknown
    > | null,
    roles: ["guest"] as string[],
    role: "guest" as string | null,
    permissions: [] as string[],
    authorizedApps: ["guest"] as string[],
    profileComplete: true,
    isLoading: false,
    isConfigured: true,
  },
  navigateToApplication: vi.fn().mockResolvedValue(undefined),
  signOutAcrossApplications: vi.fn().mockResolvedValue(undefined),
  getSupervisorAssignedProperties: vi.fn().mockResolvedValue({ properties: [], assignments: [] }),
  hasCachedSupervisorAccess: vi.fn().mockReturnValue(false),
}));

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => mocks.authState,
}));

vi.mock("@/services/sessionService", () => ({
  navigateToApplication: mocks.navigateToApplication,
  signOutAcrossApplications: mocks.signOutAcrossApplications,
}));

vi.mock("@/services/propertyStaffService", () => ({
  getSupervisorAssignedProperties: mocks.getSupervisorAssignedProperties,
  hasCachedSupervisorAccess: mocks.hasCachedSupervisorAccess,
}));

vi.mock("@/components/NotificationCenter", () => ({
  NotificationCenter: () => null,
}));

import { guestRoutes } from "@/apps/guestRouter";
import { hostRoutes } from "@/apps/hostRouter";
import { adminRoutes } from "@/apps/adminRouter";
import { supportRoutes } from "@/apps/supportRouter";
import { AdminRoute } from "@/features/auth/AdminRoute";
import { OwnerRoute } from "@/features/auth/OwnerRoute";
import { SupportRoute } from "@/features/auth/SupportRoute";

function childPaths(routes: Array<{ children?: Array<{ path?: string }> }>): string[] {
  return (routes[0]?.children ?? []).map((r) => r.path ?? "").filter(Boolean);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Independent web app route separation", () => {
  it("keeps guest-web free of admin and host portal management routes", () => {
    const paths = childPaths(guestRoutes);
    expect(paths).toContain("search");
    expect(paths).toContain("checkout/:propertyId");
    expect(paths).toContain("account/bookings");
    expect(paths).toContain("auth/callback");
    expect(paths).toContain("logout");
    expect(paths).not.toContain("admin");
    expect(paths).not.toContain("admin/payouts");
    expect(paths).not.toContain("host/dashboard");
    expect(paths).not.toContain("host/earnings");
  });

  it("keeps host-web scoped to host and supervisor portal routes", () => {
    const paths = childPaths(hostRoutes);
    expect(paths).toContain("host/dashboard");
    expect(paths).toContain("host/properties");
    expect(paths).toContain("host/bookings");
    expect(paths).toContain("host/earnings");
    expect(paths).toContain("host/staff");
    expect(paths).toContain("booking/:bookingId");
    expect(paths).toContain("booking-invoice");
    expect(paths).toContain("invitation/accept");
    expect(paths).toContain("auth/callback");
    expect(paths).not.toContain("admin");
    expect(paths).not.toContain("admin/payouts");
    expect(paths).not.toContain("search");
  });

  it("keeps admin-web scoped to platform administration routes", () => {
    const paths = childPaths(adminRoutes);
    expect(paths).toContain("admin");
    expect(paths).toContain("admin/properties");
    expect(paths).toContain("admin/payouts");
    expect(paths).toContain("admin/roles");
    expect(paths).toContain("admin/system-health");
    expect(paths).not.toContain("search");
    expect(paths).not.toContain("checkout/:propertyId");
  });

  it("keeps support-web isolated from financial and platform settings administration", () => {
    const paths = childPaths(supportRoutes);
    expect(paths).toContain("tickets");
    expect(paths).toContain("tickets/:id");
    expect(paths).toContain("admin/support");
    expect(paths).toContain("admin/support/:id");
    expect(paths).toContain("bookings");
    expect(paths).not.toContain("admin/payouts");
    expect(paths).not.toContain("admin/refunds");
    expect(paths).not.toContain("admin/roles");
    expect(paths).not.toContain("admin/settings");
  });

  it("blocks support_agent from AdminRoute and grants access to SupportRoute", () => {
    mocks.authState.roles = ["support_agent"];
    mocks.authState.role = "support_agent";
    mocks.authState.permissions = ["guests.read", "bookings.read", "support.manage"];
    mocks.authState.authorizedApps = ["support"];

    render(
      <MemoryRouter>
        <AdminRoute requiredApp="admin">
          <div>Secret Admin Payouts</div>
        </AdminRoute>
      </MemoryRouter>,
    );
    expect(screen.queryByText("Secret Admin Payouts")).toBeNull();
    expect(screen.getByText(/staff access required/i)).toBeDefined();
    expect(screen.getByRole("button", { name: /open support desk/i })).toBeDefined();

    cleanup();

    render(
      <MemoryRouter>
        <SupportRoute permission="support.manage">
          <div>Support Ticket Queue</div>
        </SupportRoute>
      </MemoryRouter>,
    );
    expect(screen.getByText("Support Ticket Queue")).toBeDefined();
  });

  it("blocks guests and finance_admin from SupportRoute", () => {
    mocks.authState.roles = ["finance_admin"];
    mocks.authState.role = "finance_admin";
    mocks.authState.permissions = ["payments.read", "payouts.manage", "reports.export"];
    mocks.authState.authorizedApps = ["admin"];

    render(
      <MemoryRouter>
        <SupportRoute permission="support.manage">
          <div>Support Ticket Queue</div>
        </SupportRoute>
      </MemoryRouter>,
    );
    expect(screen.queryByText("Support Ticket Queue")).toBeNull();
    expect(screen.getByText(/support access required/i)).toBeDefined();
    expect(screen.getByRole("button", { name: /open admin console/i })).toBeDefined();
  });

  it("enforces supervisor restrictions on OwnerRoute financial sections", () => {
    mocks.authState.roles = ["supervisor", "guest"];
    mocks.authState.role = "supervisor";
    mocks.authState.permissions = [];
    mocks.authState.authorizedApps = ["host", "guest"];

    render(
      <MemoryRouter>
        <OwnerRoute>
          <div>Owner Earnings</div>
        </OwnerRoute>
      </MemoryRouter>,
    );
    expect(screen.queryByText("Owner Earnings")).toBeNull();
    expect(screen.getByText(/host owner access required/i)).toBeDefined();

    cleanup();

    render(
      <MemoryRouter>
        <OwnerRoute allowSupervisor>
          <div>Supervisor Operational Dashboard</div>
        </OwnerRoute>
      </MemoryRouter>,
    );
    expect(screen.getByText("Supervisor Operational Dashboard")).toBeDefined();
  });
});
