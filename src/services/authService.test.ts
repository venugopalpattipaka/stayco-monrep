// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const mockGetIdToken = vi.fn().mockResolvedValue("test-id-token");
  const mockUser = {
    uid: "test-user-1",
    email: "guest@example.com",
    getIdToken: mockGetIdToken,
  };
  const verifierInstances: Array<{
    size: string;
    clear: ReturnType<typeof vi.fn>;
    render: ReturnType<typeof vi.fn>;
  }> = [];
  const signInWithPhoneNumber = vi.fn();
  const signInWithPopup = vi.fn();
  const signInWithRedirect = vi.fn().mockResolvedValue(undefined);
  const getRedirectResult = vi.fn().mockResolvedValue(null);
  const signInWithCustomToken = vi.fn();
  const callableMap = new Map<string, ReturnType<typeof vi.fn>>();
  const httpsCallable = vi.fn((_fns: unknown, name: string) => {
    const fn = callableMap.get(name);
    if (fn) return fn;
    return vi.fn().mockResolvedValue({
      data: {
        token: "custom-token-xyz",
        isNewUser: false,
        role: "owner",
      },
    });
  });
  const mockGetDoc = vi.fn();
  const mockSetDoc = vi.fn().mockResolvedValue(undefined);
  const mockDoc = vi.fn((_db: unknown, col: string, id: string) => ({ path: `${col}/${id}` }));
  return {
    mockGetIdToken,
    mockUser,
    verifierInstances,
    signInWithPhoneNumber,
    signInWithPopup,
    signInWithRedirect,
    getRedirectResult,
    signInWithCustomToken,
    callableMap,
    httpsCallable,
    mockGetDoc,
    mockSetDoc,
    mockDoc,
  };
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
  GoogleAuthProvider: class MockGoogleAuthProvider {
    params: Record<string, string> = {};
    setCustomParameters(params: Record<string, string>) {
      this.params = params;
    }
  },
  signInWithPopup: mocks.signInWithPopup,
  signInWithRedirect: mocks.signInWithRedirect,
  getRedirectResult: mocks.getRedirectResult,
  signInWithCustomToken: mocks.signInWithCustomToken.mockResolvedValue({ user: mocks.mockUser }),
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

vi.mock("firebase/firestore", () => ({
  doc: mocks.mockDoc,
  getDoc: mocks.mockGetDoc,
  setDoc: mocks.mockSetDoc,
  serverTimestamp: () => "SERVER_TIMESTAMP",
}));

vi.mock("firebase/functions", () => ({
  httpsCallable: mocks.httpsCallable,
}));

import {
  confirmPhoneSignUp,
  readableAuthError,
  resetPhoneVerifier,
  sendPhoneSignUpCode,
  signInWithGoogle,
  supportedAuthMethods,
  verifyEmailOtp,
} from "./authService";

describe("authService", () => {
  it("exposes supported auth methods", () => {
    expect(supportedAuthMethods).toContain("email");
    expect(supportedAuthMethods).toContain("phone");
    expect(supportedAuthMethods).toContain("google");
  });

  it("translates known Firebase auth errors to readable user messages", () => {
    expect(readableAuthError({ code: "auth/invalid-credential" })).toContain("not recognised");
    expect(readableAuthError({ code: "auth/network-request-failed" })).toContain("connection");
    expect(readableAuthError({ code: "auth/too-many-requests" })).toContain("Too many attempts");
    expect(readableAuthError({ code: "auth/invalid-app-credential" })).not.toContain(
      "I'm not a robot",
    );
    expect(readableAuthError({ code: "auth/invalid-app-credential" })).toContain("Email / Google");
    expect(readableAuthError({ code: "auth/popup-blocked" })).toContain(
      "blocked the Google sign-in popup",
    );
    expect(readableAuthError({ code: "auth/account-exists-with-different-credential" })).toContain(
      "another sign-in method",
    );
    expect(readableAuthError({ code: "permission-denied" })).toContain("security rules");
  });

  it("preserves actionable Firebase Functions HttpsError messages instead of hiding them", () => {
    expect(
      readableAuthError({
        code: "functions/unavailable",
        message: "We could not send the email verification code right now.",
      }),
    ).toBe("We could not send the email verification code right now.");
    expect(
      readableAuthError({
        code: "functions/permission-denied",
        message: "That code is not correct.",
      }),
    ).toBe("That code is not correct.");
    expect(
      readableAuthError({
        code: "functions/resource-exhausted",
        message: "Wait one minute before requesting another code.",
      }),
    ).toBe("Wait one minute before requesting another code.");
    expect(readableAuthError({ code: "functions/unavailable", message: "unavailable" })).toContain(
      "temporarily unavailable",
    );
    expect(readableAuthError({ code: "functions/internal", message: "internal" })).toContain(
      "secure server action could not be completed",
    );
  });

  it("writes only rules-compliant fields on user creation and existing-user merge", async () => {
    mocks.mockSetDoc.mockClear();
    mocks.signInWithPopup.mockResolvedValue({
      user: {
        uid: "google-user-1",
        email: "new.guest@example.com",
        displayName: "New Guest",
        photoURL: "https://example.com/avatar.png",
        emailVerified: true,
        phoneNumber: null,
      },
    });

    mocks.mockGetDoc.mockResolvedValueOnce({ exists: () => false, data: () => undefined });
    await signInWithGoogle();
    expect(mocks.mockSetDoc).toHaveBeenLastCalledWith(
      { path: "users/google-user-1" },
      expect.objectContaining({
        email: "new.guest@example.com",
        displayName: "New Guest",
        role: "guest",
        profileComplete: false,
      }),
    );
    const createdPayload = mocks.mockSetDoc.mock.calls[0][1] as Record<string, unknown>;
    expect(createdPayload).not.toHaveProperty("status");
    expect(createdPayload).not.toHaveProperty("emailVerified");

    mocks.mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ displayName: "Existing Guest", photoURL: null }),
    });
    await signInWithGoogle();
    expect(mocks.mockSetDoc).toHaveBeenLastCalledWith(
      { path: "users/google-user-1" },
      {
        displayName: "New Guest",
        photoURL: "https://example.com/avatar.png",
        updatedAt: "SERVER_TIMESTAMP",
      },
      { merge: true },
    );
  });

  it("uses server-side requestMobileOtp + verifyMobileOtp without any reCAPTCHA", async () => {
    mocks.verifierInstances.length = 0;
    const reqMock = vi.fn().mockResolvedValue({ data: { status: "sent", channel: "sms" } });
    const verifyMock = vi.fn().mockResolvedValue({
      data: { token: "mobile-custom-token", isNewUser: true, role: "guest" },
    });
    mocks.callableMap.set("requestMobileOtp", reqMock);
    mocks.callableMap.set("verifyMobileOtp", verifyMock);

    try {
      const outcome = await sendPhoneSignUpCode("+919876543210");
      expect(outcome).toBe("code_sent");
      expect(reqMock).toHaveBeenCalledWith({ phone: "+919876543210" });
      expect(mocks.verifierInstances).toHaveLength(0);

      const user = await confirmPhoneSignUp("123456");
      expect(verifyMock).toHaveBeenCalledWith({ phone: "+919876543210", code: "123456" });
      expect(mocks.signInWithCustomToken).toHaveBeenCalledWith(
        expect.anything(),
        "mobile-custom-token",
      );
      expect(user.uid).toBe("test-user-1");
    } finally {
      mocks.callableMap.delete("requestMobileOtp");
      mocks.callableMap.delete("verifyMobileOtp");
      resetPhoneVerifier("phone-recaptcha");
    }
  });

  it("falls back only to silent invisible verification (never visible checkbox) when server mobile OTP gateway is unconfigured", async () => {
    mocks.verifierInstances.length = 0;
    mocks.signInWithPhoneNumber.mockReset();
    mocks.callableMap.set(
      "requestMobileOtp",
      vi.fn().mockRejectedValue({
        code: "functions/failed-precondition",
        message: "Mobile OTP gateway is not configured yet.",
      }),
    );

    const mount = document.createElement("div");
    mount.id = "phone-recaptcha-test";
    document.body.appendChild(mount);

    mocks.signInWithPhoneNumber.mockRejectedValueOnce({ code: "auth/invalid-app-credential" });

    try {
      await expect(
        sendPhoneSignUpCode("+919876543210", "phone-recaptcha-test"),
      ).rejects.toMatchObject({
        code: "auth/invalid-app-credential",
      });
      expect(mocks.verifierInstances.map((v) => v.size)).toEqual(["invisible"]);
    } finally {
      mocks.callableMap.delete("requestMobileOtp");
      resetPhoneVerifier("phone-recaptcha-test");
      mount.remove();
    }
  });

  it("falls back to Google redirect sign-in if popup is blocked", async () => {
    mocks.signInWithPopup.mockRejectedValueOnce({ code: "auth/popup-blocked" });
    mocks.signInWithRedirect.mockClear();

    const result = await signInWithGoogle();
    expect(result).toBeNull();
    expect(mocks.signInWithRedirect).toHaveBeenCalledTimes(1);
  });

  it("verifies email OTP without redundant forced network token refresh and passes optional cross-domain routing", async () => {
    const verifyEmailMock = vi.fn().mockResolvedValue({
      data: {
        token: "custom-token-host",
        isNewUser: false,
        role: "owner",
        roles: ["owner", "guest"],
        destination: {
          app: "host",
          origin: "https://host.stayco.app",
          path: "/host/dashboard",
          callbackUrl: "https://host.stayco.app/auth/callback?handoff=abc123",
        },
      },
    });
    mocks.callableMap.set("verifyEmailOtp", verifyEmailMock);
    try {
      const result = await verifyEmailOtp("host@example.com", "123456", {
        requestedApp: "host",
        redirectPath: "/host/dashboard",
        currentOrigin: "https://stayco.app",
      });
      expect(verifyEmailMock).toHaveBeenCalledWith({
        email: "host@example.com",
        code: "123456",
        requestedApp: "host",
        redirectPath: "/host/dashboard",
        currentOrigin: "https://stayco.app",
      });
      expect(result.user.uid).toBe("test-user-1");
      expect(result.isNewUser).toBe(false);
      expect(result.role).toBe("owner");
      expect(result.destination?.callbackUrl).toBe(
        "https://host.stayco.app/auth/callback?handoff=abc123",
      );
      // Verifies that redundant getIdToken(true) was removed to prevent multi-second login lag
      expect(mocks.mockGetIdToken).not.toHaveBeenCalled();
    } finally {
      mocks.callableMap.delete("verifyEmailOtp");
    }
  });

  it("reads Firestore profileComplete when verifyEmailOtp backend omits profileComplete for a returning guest", async () => {
    const verifyEmailMock = vi.fn().mockResolvedValue({
      data: {
        token: "custom-token-guest",
        isNewUser: false,
        role: "guest",
        roles: ["guest"],
      },
    });
    mocks.callableMap.set("verifyEmailOtp", verifyEmailMock);
    mocks.mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ role: "guest", profileComplete: false, displayName: "Returning Guest" }),
    });
    try {
      const result = await verifyEmailOtp("guest@example.com", "123456");
      expect(result.isNewUser).toBe(false);
      expect(result.profileComplete).toBe(false);
    } finally {
      mocks.callableMap.delete("verifyEmailOtp");
    }
  });
});
