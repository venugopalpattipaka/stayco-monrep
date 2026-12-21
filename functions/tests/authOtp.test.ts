import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const challengeDoc = {
    get: vi.fn().mockResolvedValue({ exists: false, data: () => undefined }),
    delete: vi.fn().mockResolvedValue(undefined),
    set: vi.fn(),
  };
  const rateDoc = {
    get: vi.fn().mockResolvedValue({ exists: false, data: () => undefined }),
  };
  const tx = {
    get: vi.fn(async (ref: { path?: string }) =>
      ref === rateDoc
        ? { exists: false, data: () => undefined }
        : { exists: false, data: () => undefined },
    ),
    set: vi.fn(),
  };
  const db = {
    doc: vi.fn((path: string) => (path.startsWith("emailOtpRateLimits/") ? rateDoc : challengeDoc)),
    runTransaction: vi.fn(async (fn: (transaction: typeof tx) => Promise<void>) => fn(tx)),
  };
  const mockAuth = {
    getUserByEmail: vi.fn(),
    getUserByPhoneNumber: vi.fn(),
    createUser: vi.fn(),
    createCustomToken: vi.fn().mockResolvedValue("custom-token-mobile-1"),
  };
  return { challengeDoc, rateDoc, tx, db, mockAuth };
});

vi.mock("firebase-admin/firestore", () => ({
  getFirestore: () => mocks.db,
  FieldValue: { serverTimestamp: () => "SERVER_TIMESTAMP" },
}));

vi.mock("firebase-admin/auth", () => ({
  getAuth: () => mocks.mockAuth,
}));

vi.mock("../src/auth/sessionHandoff.js", () => ({
  syncUserClaims: vi.fn(),
}));

import { requestEmailOtp, requestMobileOtp, verifyMobileOtp } from "../src/authOtp";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("requestEmailOtp", () => {
  it("trims whitespace/newlines from BREVO_API_KEY before calling Brevo", async () => {
    vi.stubEnv("BREVO_API_KEY", "xkeysib-test-key\r\n");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const result = await requestEmailOtp.run({
      data: { email: "Guest@Example.com" },
      rawRequest: { ip: "127.0.0.1" },
    } as never);

    expect(result).toEqual({ status: "sent", channel: "email" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)["api-key"]).toBe("xkeysib-test-key");
  });

  it("logs safe Brevo diagnostic info and deletes challenge on delivery failure", async () => {
    vi.stubEnv("BREVO_API_KEY", "xkeysib-test-key");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ code: "unauthorized", message: "Key not found" }),
      }),
    );

    await expect(
      requestEmailOtp.run({
        data: { email: "guest@example.com" },
        rawRequest: { ip: "127.0.0.1" },
      } as never),
    ).rejects.toMatchObject({
      code: "unavailable",
    });

    expect(mocks.challengeDoc.delete).toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(
      "[AuthOTP] Brevo email delivery failed",
      expect.objectContaining({
        status: 401,
        reason: expect.stringContaining("Brevo HTTP 401"),
      }),
    );
    const logged = JSON.stringify(errorSpy.mock.calls[0]);
    expect(logged).not.toContain("xkeysib-test-key");
    expect(logged).not.toContain("guest@example.com");
  });

  it("surfaces resource-exhausted when Brevo rate limits requests (HTTP 429)", async () => {
    vi.stubEnv("BREVO_API_KEY", "xkeysib-test-key");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: async () => ({ message: "rate limit" }),
      }),
    );

    await expect(
      requestEmailOtp.run({
        data: { email: "guest@example.com" },
        rawRequest: { ip: "127.0.0.1" },
      } as never),
    ).rejects.toMatchObject({
      code: "resource-exhausted",
    });
  });
});

describe("requestMobileOtp & verifyMobileOtp", () => {
  it("normalizes Indian 10-digit phone and sends OTP via MSG91 when configured", async () => {
    vi.stubEnv("MSG91_AUTH_KEY", "msg91-test-key");
    vi.stubEnv("MSG91_OTP_TEMPLATE_ID", "tmpl_otp_123");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ type: "success", message: "34636" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await requestMobileOtp.run({
      data: { phone: "9876543210" },
      rawRequest: { ip: "127.0.0.1" },
    } as never);

    expect(result).toEqual({ status: "sent", channel: "sms" });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://control.msg91.com/api/v5/flow",
      expect.objectContaining({ method: "POST" }),
    );
    const body = JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(body.recipients[0].mobiles).toBe("919876543210");
  });

  it("sends mobile OTP via Twilio when Twilio credentials are configured", async () => {
    vi.stubEnv("TWILIO_ACCOUNT_SID", "AC_TEST");
    vi.stubEnv("TWILIO_AUTH_TOKEN", "twilio-token");
    vi.stubEnv("TWILIO_FROM_NUMBER", "+15005550006");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ sid: "SM123" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await requestMobileOtp.run({
      data: { phone: "+91 98765 43210" },
      rawRequest: { ip: "127.0.0.1" },
    } as never);

    expect(result).toEqual({ status: "sent", channel: "sms" });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.twilio.com/2010-04-01/Accounts/AC_TEST/Messages.json",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("sends WhatsApp OTP via AiSensy when AISENSY_API_KEY and AISENSY_OTP_CAMPAIGN are set", async () => {
    vi.stubEnv("AISENSY_API_KEY", "aisensy-test-key");
    vi.stubEnv("AISENSY_OTP_CAMPAIGN", "STAYCO_LOGIN_OTP");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, submitted_message_id: "wa-msg-1" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await requestMobileOtp.run({
      data: { phone: "+919876543210" },
      rawRequest: { ip: "127.0.0.1" },
    } as never);

    expect(result).toEqual({ status: "sent", channel: "whatsapp" });
    const body = JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(body.campaignName).toBe("STAYCO_LOGIN_OTP");
    expect(body.destination).toBe("919876543210");
  });

  it("throws failed-precondition when no SMS or WhatsApp OTP gateway is configured", async () => {
    vi.stubEnv("AISENSY_API_KEY", "");
    vi.stubEnv("AISENSY_OTP_CAMPAIGN", "");
    vi.stubEnv("MSG91_AUTH_KEY", "");
    vi.stubEnv("TWILIO_ACCOUNT_SID", "");

    await expect(
      requestMobileOtp.run({
        data: { phone: "+919876543210" },
        rawRequest: { ip: "127.0.0.1" },
      } as never),
    ).rejects.toMatchObject({ code: "failed-precondition" });
    expect(mocks.challengeDoc.delete).toHaveBeenCalled();
  });

  it("verifies mobile OTP and mints custom token with resolved roles", async () => {
    vi.stubEnv("GCLOUD_PROJECT", "stayco-test");
    vi.stubEnv("APP_BASE_URL", "https://stayco.app");
    const salt = "0123456789abcdef0123456789abcdef";
    const { createHash } = await import("node:crypto");
    const code = "654321";
    const hash = createHash("sha256").update(`+919876543210:${salt}:${code}`).digest("hex");

    const origTx = mocks.db.runTransaction;
    mocks.db.runTransaction = vi.fn(async (fn) =>
      fn({
        get: vi.fn().mockResolvedValue({
          exists: true,
          data: () => ({ salt, codeHash: hash, expiresAtMs: Date.now() + 60_000, attempts: 0 }),
        }),
        update: vi.fn(),
        delete: vi.fn(),
        set: vi.fn(),
      } as never),
    );
    (mocks.db as { collection?: unknown }).collection = vi.fn(() => ({
      where: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn(() => ({
            get: vi.fn().mockResolvedValue({ empty: true }),
          })),
        })),
      })),
    }));
    const origChallengeDoc = mocks.challengeDoc.get;
    mocks.challengeDoc.get = vi.fn().mockResolvedValue({
      exists: true,
      data: () => ({ role: "owner", status: "active" }),
    });
    mocks.mockAuth.getUserByPhoneNumber.mockResolvedValue({
      uid: "owner-mobile-1",
      phoneNumber: "+919876543210",
      disabled: false,
      customClaims: { role: "owner", roles: ["owner", "guest"] },
    });

    try {
      const outcome = await verifyMobileOtp.run({
        data: { phone: "9876543210", code },
        rawRequest: { ip: "127.0.0.1" },
      } as never);

      expect(outcome).toMatchObject({
        token: "custom-token-mobile-1",
        isNewUser: false,
        role: "owner",
        roles: ["owner", "guest"],
        destination: {
          app: "host",
          origin: "https://stayco.app",
          path: "/host/dashboard",
        },
      });
    } finally {
      mocks.db.runTransaction = origTx;
      mocks.challengeDoc.get = origChallengeDoc;
    }
  });

  it("rejects invalid, expired, rate-limited, disabled-account, and unconfigured-env OTP flows", async () => {
    vi.stubEnv("GCLOUD_PROJECT", "stayco-test");
    vi.stubEnv("APP_BASE_URL", "https://stayco.app");
    const salt = "0123456789abcdef0123456789abcdef";
    const { createHash } = await import("node:crypto");
    const hash = createHash("sha256").update(`+919876543210:${salt}:654321`).digest("hex");

    const origTx = mocks.db.runTransaction;
    const origChallengeDoc = mocks.challengeDoc.get;

    try {
      // Invalid OTP -> permission-denied
      mocks.db.runTransaction = vi.fn(async (fn) =>
        fn({
          get: vi.fn().mockResolvedValue({
            exists: true,
            data: () => ({ salt, codeHash: hash, expiresAtMs: Date.now() + 60_000, attempts: 0 }),
          }),
          update: vi.fn(),
          delete: vi.fn(),
          set: vi.fn(),
        } as never),
      );
      await expect(
        verifyMobileOtp.run({
          data: { phone: "9876543210", code: "000000" },
          rawRequest: { ip: "127.0.0.1" },
        } as never),
      ).rejects.toMatchObject({ code: "permission-denied" });

      // Expired OTP -> deadline-exceeded
      mocks.db.runTransaction = vi.fn(async (fn) =>
        fn({
          get: vi.fn().mockResolvedValue({
            exists: true,
            data: () => ({ salt, codeHash: hash, expiresAtMs: Date.now() - 1000, attempts: 0 }),
          }),
          update: vi.fn(),
          delete: vi.fn(),
          set: vi.fn(),
        } as never),
      );
      await expect(
        verifyMobileOtp.run({
          data: { phone: "9876543210", code: "654321" },
          rawRequest: { ip: "127.0.0.1" },
        } as never),
      ).rejects.toMatchObject({ code: "deadline-exceeded" });

      // Resend cooldown -> resource-exhausted
      mocks.db.runTransaction = vi.fn(async (fn) =>
        fn({
          get: vi.fn(async (ref: { path?: string }) =>
            ref === mocks.rateDoc
              ? { exists: false, data: () => ({ count: 0 }) }
              : { exists: true, data: () => ({ lastSentAtMs: Date.now() }) },
          ),
          update: vi.fn(),
          delete: vi.fn(),
          set: vi.fn(),
        } as never),
      );
      await expect(
        requestMobileOtp.run({
          data: { phone: "9876543210" },
          rawRequest: { ip: "127.0.0.1" },
        } as never),
      ).rejects.toMatchObject({ code: "resource-exhausted" });

      // Disabled auth account -> permission-denied
      mocks.db.runTransaction = vi.fn(async (fn) =>
        fn({
          get: vi.fn().mockResolvedValue({
            exists: true,
            data: () => ({ salt, codeHash: hash, expiresAtMs: Date.now() + 60_000, attempts: 0 }),
          }),
          update: vi.fn(),
          delete: vi.fn(),
          set: vi.fn(),
        } as never),
      );
      mocks.mockAuth.getUserByPhoneNumber.mockResolvedValue({
        uid: "owner-disabled-1",
        phoneNumber: "+919876543210",
        disabled: true,
        customClaims: { role: "guest" },
      });
      await expect(
        verifyMobileOtp.run({
          data: { phone: "9876543210", code: "654321" },
          rawRequest: { ip: "127.0.0.1" },
        } as never),
      ).rejects.toMatchObject({ code: "permission-denied" });

      // Fail-closed environment safety when GCLOUD_PROJECT and APP_BASE_URL are absent
      vi.stubEnv("GCLOUD_PROJECT", "");
      vi.stubEnv("GOOGLE_CLOUD_PROJECT", "");
      vi.stubEnv("FIREBASE_CONFIG", "");
      vi.stubEnv("APP_BASE_URL", "");
      mocks.mockAuth.getUserByPhoneNumber.mockResolvedValue({
        uid: "owner-mobile-1",
        phoneNumber: "+919876543210",
        disabled: false,
        customClaims: { role: "owner" },
      });
      (mocks.db as { collection?: unknown }).collection = vi.fn(() => ({
        where: vi.fn(() => ({
          where: vi.fn(() => ({
            limit: vi.fn(() => ({
              get: vi.fn().mockResolvedValue({ empty: true }),
            })),
          })),
        })),
      }));
      mocks.challengeDoc.get = vi.fn().mockResolvedValue({
        exists: true,
        data: () => ({ role: "owner", status: "active" }),
      });
      await expect(
        verifyMobileOtp.run({
          data: { phone: "9876543210", code: "654321" },
          rawRequest: { ip: "127.0.0.1" },
        } as never),
      ).rejects.toThrow("Firebase project is not configured.");
    } finally {
      mocks.db.runTransaction = origTx;
      mocks.challengeDoc.get = origChallengeDoc;
    }
  });
});
