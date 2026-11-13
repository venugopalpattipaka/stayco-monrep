// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const mockGetIdToken = vi.fn().mockResolvedValue("test-id-token");
  const mockUser = {
    uid: "test-user-1",
    email: "guest@example.com",
    getIdToken: mockGetIdToken,
  };
  return { mockGetIdToken, mockUser };
});

vi.mock("@/lib/firebase", () => ({
  firebaseAuth: {
    currentUser: mocks.mockUser,
  },
  firestore: {},
  isFirebaseConfigured: true,
  isGoogleAuthEnabled: true,
  isPhoneAuthEnabled: false,
  firebaseFunctions: {},
}));

vi.mock("firebase/auth", () => ({
  signInWithCustomToken: vi.fn().mockResolvedValue({ user: mocks.mockUser }),
}));

vi.mock("firebase/functions", () => ({
  httpsCallable: vi.fn(() =>
    vi.fn().mockResolvedValue({
      data: {
        token: "custom-token-xyz",
        isNewUser: false,
        role: "owner",
      },
    }),
  ),
}));

import { readableAuthError, supportedAuthMethods, verifyEmailOtp } from "./authService";

describe("authService", () => {
  it("exposes supported auth methods", () => {
    expect(supportedAuthMethods).toContain("email");
    expect(supportedAuthMethods).toContain("google");
  });

  it("translates known Firebase auth errors to readable user messages", () => {
    expect(readableAuthError({ code: "auth/invalid-credential" })).toContain("not recognised");
    expect(readableAuthError({ code: "auth/network-request-failed" })).toContain("connection");
    expect(readableAuthError({ code: "auth/too-many-requests" })).toContain("Too many attempts");
  });

  it("verifies email OTP without redundant forced network token refresh", async () => {
    const result = await verifyEmailOtp("host@example.com", "123456");
    expect(result.user.uid).toBe("test-user-1");
    expect(result.isNewUser).toBe(false);
    expect(result.role).toBe("owner");
    // Verifies that redundant getIdToken(true) was removed to prevent multi-second login lag
    expect(mocks.mockGetIdToken).not.toHaveBeenCalled();
  });
});
