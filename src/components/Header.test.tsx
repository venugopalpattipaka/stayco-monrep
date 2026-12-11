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

  it("shows Supervisor Operations to verified supervisors", () => {
    mocks.authState.roles = ["supervisor", "guest"];
    mocks.authState.role = "supervisor";
    mocks.authState.authorizedApps = ["host", "guest"];

    render(createElement(MemoryRouter, null, createElement(Header)));
    fireEvent.click(screen.getByRole("button", { name: /test user/i }));

    expect(screen.getByRole("menuitem", { name: /supervisor operations/i })).toBeDefined();
    expect(screen.queryByRole("menuitem", { name: /earnings/i })).toBeNull();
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
});
