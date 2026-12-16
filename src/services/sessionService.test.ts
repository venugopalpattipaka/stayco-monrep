// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  signOut: vi.fn().mockResolvedValue(undefined),
  signOutNative: vi.fn().mockResolvedValue(undefined),
  unregisterNativePushNotifications: vi.fn().mockResolvedValue(undefined),
  callable: vi.fn().mockResolvedValue({
    data: { ok: true, guestLogoutUrl: "https://stayco.app/logout?reason=signed_out" },
  }),
  authState: {
    user: null as Record<string, unknown> | null,
    roles: ["guest"] as string[],
    role: "guest" as string | null,
    permissions: [] as string[],
    authorizedApps: ["guest"] as string[],
    profileComplete: true,
    isLoading: false,
    isConfigured: true,
  },
}));

vi.mock("@/lib/firebase", () => ({
  firebaseAuth: { currentUser: { uid: "u-host-1" } },
  firestore: {},
  firebaseFunctions: {},
  isFirebaseConfigured: true,
}));

vi.mock("firebase/auth", () => ({
  signInWithCustomToken: vi.fn(),
  signOut: mocks.signOut,
}));

vi.mock("firebase/functions", () => ({
  httpsCallable: () => mocks.callable,
}));

vi.mock("@/platform", () => ({
  isNativePlatform: () => false,
  signOutNative: mocks.signOutNative,
  unregisterNativePushNotifications: mocks.unregisterNativePushNotifications,
}));

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => mocks.authState,
}));

import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { isSigningOut, setSigningOut } from "@/lib/signOutState";
import { signOutAcrossApplications } from "./sessionService";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  setSigningOut(false);
  window.history.replaceState({}, "", "/");
});

describe("sessionService signOutAcrossApplications", () => {
  it("redirects cleanly to /login without ?redirect= when signing out from /host/dashboard on single-origin", async () => {
    window.history.replaceState({}, "", "/host/dashboard");
    const navigate = vi.fn();

    let signingOutDuringFirebaseSignOut = false;
    mocks.signOut.mockImplementationOnce(async () => {
      signingOutDuringFirebaseSignOut = isSigningOut();
    });

    await signOutAcrossApplications(navigate);

    expect(signingOutDuringFirebaseSignOut).toBe(true);
    expect(navigate).toHaveBeenCalledWith("/login");
  });

  it("redirects to / when signing out from guest home /", async () => {
    window.history.replaceState({}, "", "/");
    const navigate = vi.fn();

    await signOutAcrossApplications(navigate);

    expect(navigate).toHaveBeenCalledWith("/");
  });

  it("prevents ProtectedRoute from redirecting to /login?redirect= while sign-out is in progress", () => {
    setSigningOut(true);

    render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/host/dashboard"] },
        createElement(
          Routes,
          null,
          createElement(Route, {
            path: "/host/dashboard",
            element: createElement(
              ProtectedRoute,
              null,
              createElement("div", null, "Protected Dashboard"),
            ),
          }),
          createElement(Route, {
            path: "/login",
            element: createElement("div", null, "Login Route"),
          }),
        ),
      ),
    );

    expect(screen.queryByText("Login Route")).toBeNull();
  });
});
