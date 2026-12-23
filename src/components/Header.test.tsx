// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  authState: {
    user: { uid: "u-1", displayName: "Test User", email: "user@example.com" } as Record<
      string,
      unknown
    > | null,
    roles: ["guest"] as string[],
    role: "guest" as string | null,
    permissions: [] as string[],
    authorizedApps: ["guest"] as string[],
    isLoading: false,
    isConfigured: true,
  },
  hasHostWorkspace: false,
  navigateToApplication: vi.fn().mockResolvedValue(undefined),
  signOutAcrossApplications: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => mocks.authState,
}));

vi.mock("@/features/auth/useHostWorkspace", () => ({
  useHostWorkspace: () => mocks.hasHostWorkspace,
}));

vi.mock("@/services/sessionService", () => ({
  navigateToApplication: mocks.navigateToApplication,
  signOutAcrossApplications: mocks.signOutAcrossApplications,
}));

vi.mock("@/components/NotificationCenter", () => ({
  NotificationCenter: () => null,
}));

import { Header } from "./Header";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.hasHostWorkspace = false;
  mocks.authState = {
    user: { uid: "u-1", displayName: "Test User", email: "user@example.com" },
    roles: ["guest"],
    role: "guest",
    permissions: [],
    authorizedApps: ["guest"],
    isLoading: false,
    isConfigured: true,
  };
});

describe("Header role-scoped navigation", () => {
  it("does not expose Supervisor Operations or Admin links to plain guests", () => {
    render(createElement(MemoryRouter, null, createElement(Header)));

    fireEvent.click(screen.getByRole("button", { name: /test user/i }));

    expect(screen.queryByRole("menuitem", { name: /supervisor operations/i })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: /support desk/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /^admin$/i })).toBeNull();
    expect(screen.getByRole("menuitem", { name: /bookings/i })).toBeDefined();
  });

  it("shows exact Supervisor sidebar items in the public Header dropdown for verified supervisors and navigates links properly", () => {
    mocks.authState.roles = ["supervisor", "guest"];
    mocks.authState.role = "supervisor";
    mocks.authState.authorizedApps = ["host", "guest"];

    render(createElement(MemoryRouter, null, createElement(Header)));
    fireEvent.click(screen.getByRole("button", { name: /test user/i }));

    const menuItems = screen.getAllByRole("menuitem").map((el) => el.textContent?.trim());
    expect(menuItems).toEqual([
      "Dashboard",
      "My Properties",
      "Bookings",
      "Calendar",
      "Approval Requests",
      "My Profile",
      "Wishlist",
      "Personal Bookings",
      "Sign out",
    ]);
    expect(screen.queryByRole("menuitem", { name: /earnings/i })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: /supervisor operations/i })).toBeNull();

    fireEvent.click(screen.getByRole("menuitem", { name: "Bookings" }));
    expect(mocks.navigateToApplication).toHaveBeenCalledWith(
      "host",
      "/host/bookings",
      expect.any(Function),
    );

    fireEvent.click(screen.getByRole("button", { name: /test user/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Personal Bookings" }));
    expect(mocks.navigateToApplication).toHaveBeenCalledWith(
      "guest",
      "/account/bookings",
      expect.any(Function),
    );
  });

  it("shows Support navigation to support_agent without Admin escalation", () => {
    mocks.authState.roles = ["support_agent"];
    mocks.authState.role = "support_agent";
    mocks.authState.permissions = ["guests.read", "bookings.read", "support.manage"];
    mocks.authState.authorizedApps = ["support"];

    render(createElement(MemoryRouter, null, createElement(Header)));

    expect(screen.getByRole("button", { name: /^support$/i })).toBeDefined();
    expect(screen.queryByRole("button", { name: /^admin$/i })).toBeNull();
  });

  it("renders Home, Profile, Wishlist, Bookings, and Sign out in the guest mobile menu", () => {
    render(createElement(MemoryRouter, null, createElement(Header)));

    fireEvent.click(screen.getByRole("button", { name: /open menu/i }));

    expect(screen.getByRole("link", { name: "Home" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Profile" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Wishlist" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Bookings" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeDefined();
  });
});
