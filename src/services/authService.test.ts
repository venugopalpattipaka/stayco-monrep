// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const mockGetIdToken = vi.fn().mockResolvedValue("test-id-token");
  const mockUser = {
    uid: "test-user-1",
    email: "guest@example.com",
    getIdToken: mockGetIdToken,
  };
  const verifierInstances: Array<{ size: string; clear: ReturnType<typeof vi.fn>; render: ReturnType<typeof vi.fn> }> = [];
  const signInWithPhoneNumber = vi.fn();
  return { mockGetIdToken, mockUser, verifierInstances, signInWithPhoneNumber };
});

vi.mock("@/lib/firebase", () => ({
  firebaseAuth: {
    currentUser: mocks.mockUser,
  },
  firestore: {},
  isFirebaseConfigured: true,
  isGoogleAuthEnabled: true,
  isPhoneAuthEnabled: true,
  firebaseFunctions: {},
}));

vi.mock("firebase/auth", () => ({
  signInWithCustomToken: vi.fn().mockResolvedValue({ user: mocks.mockUser }),
  signInWithPhoneNumber: mocks.signInWithPhoneNumber,
  RecaptchaVerifier: class MockRecaptchaVerifier {
    size: string;
    clear = vi.fn();
    render = vi.fn().mockResolvedValue(1);
    constructor(_auth: unknown, _target: unknown, opts: { size?: string } = {}) {
      this.size = opts.size ?? "normal";
      mocks.verifierInstances.push(this);
    }
  },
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

import {
  readableAuthError,
  resetPhoneVerifier,
  sendPhoneSignUpCode,
  subscribePhoneVerificationPrompt,
  supportedAuthMethods,
  verifyEmailOtp,
} from "./authService";

describe("authService", () => {
  it("exposes supported auth methods", () => {
    expect(supportedAuthMethods).toContain("email");
    expect(supportedAuthMethods).toContain("google");
  });

  it("translates known Firebase auth errors to readable user messages", () => {
    expect(readableAuthError({ code: "auth/invalid-credential" })).toContain("not recognised");
    expect(readableAuthError({ code: "auth/network-request-failed" })).toContain("connection");
    expect(readableAuthError({ code: "auth/too-many-requests" })).toContain("Too many attempts");
    expect(readableAuthError({ code: "auth/invalid-app-credential" })).toContain("I'm not a robot");
  });

  it("falls back to visible reCAPTCHA when invisible verification returns auth/invalid-app-credential", async () => {
    mocks.verifierInstances.length = 0;
    mocks.signInWithPhoneNumber.mockReset();

    const mount = document.createElement("div");
    mount.id = "phone-recaptcha-test";
    document.body.appendChild(mount);

    const states: boolean[] = [];
    const unsubscribe = subscribePhoneVerificationPrompt((visible) => states.push(visible));

    mocks.signInWithPhoneNumber
      .mockRejectedValueOnce({ code: "auth/invalid-app-credential" })
      .mockResolvedValueOnce({ confirm: vi.fn() });

    try {
      const outcome = await sendPhoneSignUpCode("+919876543210", "phone-recaptcha-test");
      expect(outcome).toBe("code_sent");
      expect(mocks.verifierInstances.map((v) => v.size)).toEqual(["invisible", "normal"]);
      expect(states).toEqual([true, false]);
    } finally {
      unsubscribe();
      resetPhoneVerifier("phone-recaptcha-test");
      mount.remove();
    }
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
