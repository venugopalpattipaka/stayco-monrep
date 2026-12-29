import { getAuth, type UserRecord } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/https";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { issueHandoffRecord, syncUserClaims } from "./auth/sessionHandoff.js";
import {
  authorizedAppsForRoles,
  effectiveStaffPermissions,
  isStaffRoleName,
  primaryAppForUser,
  resolveDestinationForUser,
  resolveVerifiedRoleSet,
} from "./auth/rolePolicy.js";
import { configuredAppOrigins, isAllowedAppOrigin } from "./environmentSafety.js";
import { brevoFailure } from "./email.js";
import { aisensyApiKey, brevoApiKey } from "./notifications/secrets.js";
import { normalizePhoneNumber } from "./notifications/whatsappProvider.js";

const superAdminEmail = (process.env.SUPER_ADMIN_BOOTSTRAP_EMAIL ?? "superadmin@stayco.app")
  .trim()
  .toLowerCase();
const emailSchema = z.object({ email: z.string().trim().email().max(254) }).strict();
const verifyRoutingFields = {
  requestedApp: z.enum(["guest", "host", "admin", "support"]).nullable().optional(),
  redirectPath: z.string().max(1024).nullable().optional(),
  currentOrigin: z.string().max(512).nullable().optional(),
  deferLocalToken: z.boolean().optional(),
};
const verifySchema = emailSchema
  .extend({
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/),
    ...verifyRoutingFields,
  })
  .strict();
const mobileSchema = z
  .object({
    phone: z
      .string()
      .trim()
      .min(8)
      .max(20)
      .refine((value) => normalizePhoneNumber(value) !== null, {
        message: "Enter a valid mobile number with its country code.",
      }),
  })
  .strict();
const verifyMobileSchema = mobileSchema
  .extend({
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/),
    ...verifyRoutingFields,
  })
  .strict();
const challengeLifetimeMs = 10 * 60_000;
const resendCooldownMs = 60_000;
const maxAttempts = 5;
const rateWindowMs = 10 * 60_000;
const maxRequestsPerWindow = 5;

function normalizedEmail(value: string) {
  return value.trim().toLowerCase();
}

function challengeId(email: string) {
  return createHash("sha256").update(email).digest("hex");
}

function clientId(request: { rawRequest?: { ip?: string } }) {
  return request.rawRequest?.ip?.trim() || "unknown";
}

function rateLimitId(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function codeHash(email: string, salt: string, code: string) {
  return createHash("sha256").update(`${email}:${salt}:${code}`).digest("hex");
}

function emailBody(code: string) {
  return {
    subject: "Your StayCo verification code",
    textContent: `Your StayCo verification code is ${code}. It expires in 10 minutes.\n\nIf you did not request this code, you can ignore this email.`,
    htmlContent: `<h1>Your StayCo verification code</h1><p>Use <strong>${code}</strong> to continue signing in.</p><p>This code expires in 10 minutes.</p><p>If you did not request this code, you can ignore this email.</p>`,
  };
}

async function ensureStaffRecordId(uid: string) {
  const db = getFirestore();
  return db.runTransaction(async (transaction) => {
    const userRef = db.collection("users").doc(uid);
    const user = await transaction.get(userRef);
    const existing = user.data()?.staffRecordId;
    if (typeof existing === "string" && /^ST\d{6}$/.test(existing)) return existing;
    const counterRef = db.doc("systemCounters/staff");
    const counter = await transaction.get(counterRef);
    const next = Number(counter.data()?.next ?? 0) + 1;
    const staffRecordId = `ST${String(next).padStart(6, "0")}`;
    transaction.set(counterRef, { next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    transaction.set(
      userRef,
      { staffRecordId, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    return staffRecordId;
  });
}

async function sendOtpEmail(email: string, code: string) {
  const apiKey = brevoApiKey.value().trim();
  if (!apiKey) throw new HttpsError("failed-precondition", "Email OTP is not configured yet.");
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "StayCo", email: "bookings@staycationinfra.com" },
      replyTo: { name: "StayCo", email: "support@staycationinfra.com" },
      to: [{ email }],
      ...emailBody(code),
      tags: ["stayco-auth-otp"],
    }),
  });
  if (!response.ok) {
    const providerError = await response.json().catch(() => null);
    const explanation = brevoFailure(response.status, providerError);
    console.error("[AuthOTP] Brevo email delivery failed", {
      status: response.status,
      reason: explanation,
      providerCode:
        providerError && typeof providerError === "object" && "code" in providerError
          ? String(providerError.code)
          : undefined,
    });
    if (response.status === 429) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many verification emails were requested. Please wait a minute and try again.",
      );
    }
    throw new HttpsError(
      "unavailable",
      "We could not send the email verification code right now. Try Mobile OTP or Google sign-in, or try again shortly.",
    );
  }
}

async function sendOtpSmsOrWhatsApp(phone: string, code: string): Promise<"sms" | "whatsapp"> {
  const msg91Key = process.env.MSG91_AUTH_KEY?.trim() || "";
  const msg91TemplateId =
    process.env.MSG91_OTP_TEMPLATE_ID?.trim() || process.env.MSG91_FLOW_ID?.trim() || "";
  const msg91SenderId = process.env.MSG91_SENDER_ID?.trim() || "STAYCO";

  if (msg91Key && msg91TemplateId) {
    const response = await fetch("https://control.msg91.com/api/v5/flow", {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: {
        authkey: msg91Key,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        template_id: msg91TemplateId,
        sender: msg91SenderId,
        short_url: "0",
        recipients: [
          {
            mobiles: phone.replace(/^\+/, ""),
            otp: code,
            number: code,
            var1: code,
          },
        ],
      }),
    });
    const result = (await response.json().catch(() => null)) as {
      type?: string;
      message?: string;
    } | null;
    if (response.ok && result?.type === "success") {
      return "sms";
    }
    console.error("[AuthOTP] MSG91 SMS OTP failed", {
      status: response.status,
      type: result?.type,
      message: result?.message,
    });
    if (response.status === 429) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many mobile OTP requests. Please wait a minute and try again.",
      );
    }
    throw new HttpsError(
      "unavailable",
      "We could not send the SMS verification code right now. Please try again shortly.",
    );
  }

  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim() || "";
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim() || "";
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim() || "";
  if (twilioSid && twilioToken && twilioFrom) {
    const form = new URLSearchParams({
      From: twilioFrom.replace(/^whatsapp:/, ""),
      To: phone.replace(/^whatsapp:/, ""),
      Body: `Your StayCo verification code is ${code}. It expires in 10 minutes.`,
    });
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
      {
        method: "POST",
        signal: AbortSignal.timeout(15_000),
        headers: {
          Authorization: `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      },
    );
    const result = (await response.json().catch(() => null)) as {
      sid?: string;
      code?: number | string;
      message?: string;
    } | null;
    if (response.ok && result?.sid) {
      return "sms";
    }
    console.error("[AuthOTP] Twilio SMS OTP failed", {
      status: response.status,
      providerCode: result?.code,
      message: result?.message,
    });
    if (response.status === 429) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many mobile OTP requests. Please wait a minute and try again.",
      );
    }
    throw new HttpsError(
      "unavailable",
      "We could not send the SMS verification code right now. Please try again shortly.",
    );
  }

  const aisensyKey = aisensyApiKey.value().trim();
  const aisensyOtpCampaign = process.env.AISENSY_OTP_CAMPAIGN?.trim() || "";
  if (aisensyKey && aisensyOtpCampaign) {
    const response = await fetch("https://backend.aisensy.com/campaign/t1/api/v2", {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        apiKey: aisensyKey,
        campaignName: aisensyOtpCampaign,
        destination: phone.replace(/^\+/, ""),
        userName: "StayCo Guest",
        source: "StayCo Auth OTP",
        templateParams: [code],
        tags: ["stayco-auth-otp"],
      }),
    });
    const result = (await response.json().catch(() => null)) as {
      success?: boolean | string;
      status?: string;
      submitted_message_id?: string;
      errorMessage?: string;
      message?: string;
    } | null;
    const isSuccess =
      response.ok &&
      (result?.success === true ||
        result?.success === "true" ||
        Boolean(result?.submitted_message_id)) &&
      result?.status !== "error";
    if (isSuccess) {
      return "whatsapp";
    }
    console.error("[AuthOTP] AiSensy WhatsApp OTP failed", {
      status: response.status,
      message: result?.errorMessage || result?.message,
    });
    if (response.status === 429) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many verification requests. Please wait a minute and try again.",
      );
    }
    throw new HttpsError(
      "unavailable",
      "We could not send the mobile verification code right now. Please try again shortly.",
    );
  }

  throw new HttpsError("failed-precondition", "Mobile OTP gateway is not configured yet.");
}

async function createAndStoreOtpChallenge(params: {
  challengeCollection: "emailOtpChallenges" | "mobileOtpChallenges";
  rateCollection: "emailOtpRateLimits" | "mobileOtpRateLimits";
  identifierField: "email" | "phone";
  identifier: string;
  ip: string;
}) {
  const db = getFirestore();
  const ref = db.doc(`${params.challengeCollection}/${challengeId(params.identifier)}`);
  const rateRef = db.doc(`${params.rateCollection}/${rateLimitId(params.ip)}`);
  const now = Date.now();
  const code = String(randomInt(100000, 1_000_000));
  const salt = randomBytes(16).toString("hex");
  await db.runTransaction(async (transaction) => {
    const rateSnapshot = await transaction.get(rateRef);
    const rateData = rateSnapshot.data() ?? {};
    const storedWindowStart = Number(rateData.windowStartMs ?? now);
    const windowStart = now - storedWindowStart >= rateWindowMs ? now : storedWindowStart;
    const requestCount = now === windowStart ? 0 : Number(rateData.count ?? 0);
    if (requestCount >= maxRequestsPerWindow) {
      throw new HttpsError("resource-exhausted", "Too many OTP requests. Try again later.");
    }
    const existing = await transaction.get(ref);
    const lastSentAtMs = Number(existing.data()?.lastSentAtMs ?? 0);
    if (now - lastSentAtMs < resendCooldownMs) {
      throw new HttpsError("resource-exhausted", "Wait one minute before requesting another code.");
    }
    transaction.set(ref, {
      [params.identifierField]: params.identifier,
      salt,
      codeHash: codeHash(params.identifier, salt, code),
      expiresAtMs: now + challengeLifetimeMs,
      lastSentAtMs: now,
      attempts: 0,
      createdAt: FieldValue.serverTimestamp(),
    });
    transaction.set(
      rateRef,
      { windowStartMs: windowStart, count: requestCount + 1, updatedAt: now },
      { merge: true },
    );
  });
  return { ref, code };
}

async function verifyAndConsumeOtpChallenge(params: {
  challengeCollection: "emailOtpChallenges" | "mobileOtpChallenges";
  identifier: string;
  code: string;
}) {
  const db = getFirestore();
  const ref = db.doc(`${params.challengeCollection}/${challengeId(params.identifier)}`);
  const otpVerification = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const data = snapshot.data();
    if (!snapshot.exists || !data || Number(data.expiresAtMs) < Date.now()) {
      return { ok: false as const, reason: "expired" as const };
    }
    const attempts = Number(data.attempts ?? 0);
    if (attempts >= maxAttempts) {
      return { ok: false as const, reason: "exhausted" as const };
    }
    const expected = Buffer.from(String(data.codeHash ?? ""), "hex");
    const actual = Buffer.from(
      codeHash(params.identifier, String(data.salt ?? ""), params.code),
      "hex",
    );
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      transaction.update(ref, { attempts: attempts + 1 });
      return { ok: false as const, reason: "invalid" as const };
    }
    transaction.delete(ref);
    return { ok: true as const };
  });
  if (!otpVerification.ok) {
    if (otpVerification.reason === "expired") {
      throw new HttpsError("deadline-exceeded", "That code has expired. Request a new one.");
    }
    if (otpVerification.reason === "exhausted") {
      throw new HttpsError("resource-exhausted", "Too many attempts. Request a new code.");
    }
    throw new HttpsError("permission-denied", "That code is not correct.");
  }
}

async function finalizeOtpSignIn(params: {
  account: UserRecord;
  isNewUser: boolean;
  email?: string;
  phoneNumber?: string;
  requestedApp?: "guest" | "host" | "admin" | "support" | null;
  redirectPath?: string | null;
  currentOrigin?: string | null;
  deferLocalToken?: boolean;
}) {
  const {
    account,
    isNewUser,
    email,
    phoneNumber,
    requestedApp,
    redirectPath,
    currentOrigin,
    deferLocalToken,
  } = params;
  if (account.disabled) {
    throw new HttpsError("permission-denied", "This account has been disabled.");
  }
  const db = getFirestore();
  const auth = getAuth();
  const userRef = db.doc(`users/${account.uid}`);
  const [profile, staffSnap] = await Promise.all([
    userRef.get(),
    db
      .collection("propertyStaff")
      .where("userId", "==", account.uid)
      .where("status", "==", "active")
      .limit(1)
      .get(),
  ]);
  const profileStatus = String(profile.data()?.status ?? "");
  if (profile.exists && (profileStatus === "disabled" || profileStatus === "suspended")) {
    throw new HttpsError("permission-denied", "This account has been suspended.");
  }

  // The configured bootstrap account must be promoted even if another
  // Super Admin record already exists (for example from an earlier setup).
  // This keeps the production recovery account deterministic and idempotent.
  const normalizedTargetEmail = (email ?? account.email ?? "").trim().toLowerCase();
  const shouldBootstrapSuperAdmin =
    Boolean(email) &&
    process.env.ALLOW_SUPER_ADMIN_BOOTSTRAP !== "false" &&
    Boolean(superAdminEmail) &&
    normalizedTargetEmail === superAdminEmail;
  const staffRecordId = shouldBootstrapSuperAdmin
    ? await ensureStaffRecordId(account.uid)
    : undefined;
  if (email) {
    console.info("OTP role bootstrap decision", {
      configured: Boolean(superAdminEmail),
      emailMatches: shouldBootstrapSuperAdmin,
      accountExists: profile.exists,
    });
  }
  if (shouldBootstrapSuperAdmin) {
    await syncUserClaims(account.uid, { replaceStaffRole: "super_admin" });
    console.info("OTP role bootstrap applied", { uid: account.uid });
  }

  const fallbackDisplayName =
    account.displayName ??
    (email ? email.split("@")[0] : phoneNumber ? `Guest ${phoneNumber.slice(-4)}` : "Guest");

  const { role: userRole, roles: userRoles } = resolveVerifiedRoleSet({
    customClaims: account.customClaims,
    profileRole: profile.data()?.role,
    profileRoles: profile.data()?.roles,
    hasActiveSupervisor: !staffSnap.empty,
    forceStaffRole: shouldBootstrapSuperAdmin ? "super_admin" : null,
  });

  const staffRole = userRoles.find((r) => isStaffRoleName(r));
  let configuredPermissions: string[] | null = null;
  if (staffRole && staffRole !== "super_admin") {
    const roleDef = await db.doc(`roleDefinitions/${staffRole}`).get();
    if (Array.isArray(roleDef.data()?.permissions)) {
      configuredPermissions = roleDef.data()!.permissions as string[];
    }
  }
  const permissions = effectiveStaffPermissions(userRoles, configuredPermissions);
  const authorizedApps = authorizedAppsForRoles(userRoles, permissions);
  const primaryApp = primaryAppForUser(authorizedApps);
  const appOrigins = configuredAppOrigins();
  const defaultDestination = resolveDestinationForUser({
    authorizedApps,
    primaryApp,
    appOrigins,
    requestedApp: requestedApp ?? null,
    requestedPath: redirectPath ?? null,
  });

  const callerOrigin = currentOrigin?.trim() || "";
  const shouldIssueHandoff =
    Boolean(callerOrigin) &&
    defaultDestination.origin !== callerOrigin &&
    isAllowedAppOrigin(defaultDestination.origin);

  const profileComplete = profile.exists ? profile.data()?.profileComplete !== false : false;
  const normalizedPhoneDigits = phoneNumber ? phoneNumber.replace(/\D/g, "").slice(-10) : "";
  const existingVerifiedPhones = Array.isArray(profile.data()?.verifiedPhones)
    ? (profile.data()!.verifiedPhones as unknown[]).filter(
        (value): value is string => typeof value === "string",
      )
    : [];
  const nextVerifiedPhones =
    normalizedPhoneDigits && /^[6-9]\d{9}$/.test(normalizedPhoneDigits)
      ? Array.from(new Set([...existingVerifiedPhones, normalizedPhoneDigits])).slice(-10)
      : null;

  const [, token, handoff] = await Promise.all([
    userRef.set(
      {
        ...(email ? { email, emailVerified: true } : {}),
        ...(phoneNumber ? { mobileNumber: phoneNumber } : {}),
        ...(nextVerifiedPhones ? { verifiedPhones: nextVerifiedPhones } : {}),
        displayName: fallbackDisplayName,
        photoURL: account.photoURL ?? null,
        status: "active",
        updatedAt: FieldValue.serverTimestamp(),
        ...(!profile.exists
          ? {
              role: shouldBootstrapSuperAdmin ? "super_admin" : "guest",
              ...(shouldBootstrapSuperAdmin ? { accountCategory: "staff", staffRecordId } : {}),
              profileComplete: false,
              createdAt: FieldValue.serverTimestamp(),
            }
          : shouldBootstrapSuperAdmin
            ? {
                role: "super_admin",
                accountCategory: "staff",
                staffRecordId,
                profileComplete: true,
              }
            : {}),
      },
      { merge: true },
    ),
    shouldIssueHandoff && deferLocalToken
      ? Promise.resolve("")
      : auth.createCustomToken(account.uid, { role: userRole, roles: userRoles }),
    shouldIssueHandoff
      ? issueHandoffRecord({
          uid: account.uid,
          authorizedApps,
          role: userRole,
          roles: userRoles,
          profileComplete,
          targetApp: defaultDestination.app,
          redirectPath: defaultDestination.path,
        })
      : Promise.resolve(null),
  ]);

  return {
    token,
    isNewUser,
    profileComplete,
    role: userRole,
    roles: userRoles,
    destination: {
      app: defaultDestination.app,
      origin: defaultDestination.origin,
      path: defaultDestination.path,
      ...(handoff ? { callbackUrl: handoff.callbackUrl } : {}),
    },
  };
}

export const requestEmailOtp = onCall(
  { region: "asia-south1", memory: "512MiB", secrets: [brevoApiKey], timeoutSeconds: 30, maxInstances: 5 },
  async (request) => {
    const parsed = emailSchema.safeParse(request.data);
    if (!parsed.success) throw new HttpsError("invalid-argument", "Enter a valid email address.");
    const email = normalizedEmail(parsed.data.email);
    const { ref, code } = await createAndStoreOtpChallenge({
      challengeCollection: "emailOtpChallenges",
      rateCollection: "emailOtpRateLimits",
      identifierField: "email",
      identifier: email,
      ip: clientId(request),
    });
    try {
      await sendOtpEmail(email, code);
    } catch (error) {
      await ref.delete().catch(() => undefined);
      if (error instanceof HttpsError) throw error;
      console.error("[AuthOTP] Unexpected error sending OTP email", {
        name: error instanceof Error ? error.name : typeof error,
        message: error instanceof Error ? error.message : String(error),
      });
      throw new HttpsError("unavailable", "We could not send the verification code.");
    }
    return { status: "sent", channel: "email" as const };
  },
);

export const verifyEmailOtp = onCall(
  {
    region: "asia-south1",
    memory: "512MiB",
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    timeoutSeconds: 30,
    maxInstances: 10,
  },
  async (request) => {
    const parsed = verifySchema.safeParse(request.data);
    if (!parsed.success) throw new HttpsError("invalid-argument", "Enter the six-digit code.");
    const email = normalizedEmail(parsed.data.email);
    const auth = getAuth();
    const [, existingAccount] = await Promise.all([
      verifyAndConsumeOtpChallenge({
        challengeCollection: "emailOtpChallenges",
        identifier: email,
        code: parsed.data.code,
      }),
      auth.getUserByEmail(email).catch((error) => {
        if (
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "auth/user-not-found"
        ) {
          return null;
        }
        throw error;
      }),
    ]);
    let account: UserRecord;
    let isNewUser = false;
    if (existingAccount) {
      account = existingAccount;
    } else {
      account = await auth.createUser({
        email,
        emailVerified: true,
        displayName: email.split("@")[0],
      });
      isNewUser = true;
    }
    const callerOrigin =
      parsed.data.currentOrigin?.trim() ||
      (typeof request.rawRequest?.headers?.origin === "string"
        ? request.rawRequest.headers.origin.trim()
        : null);
    return finalizeOtpSignIn({
      account,
      isNewUser,
      email,
      requestedApp: parsed.data.requestedApp ?? null,
      redirectPath: parsed.data.redirectPath ?? null,
      currentOrigin: callerOrigin,
      deferLocalToken: parsed.data.deferLocalToken === true,
    });
  },
);

export const requestMobileOtp = onCall(
  { region: "asia-south1", memory: "512MiB", secrets: [aisensyApiKey], timeoutSeconds: 30, maxInstances: 5 },
  async (request) => {
    const parsed = mobileSchema.safeParse(request.data);
    if (!parsed.success) {
      throw new HttpsError(
        "invalid-argument",
        "Enter a valid mobile number with its country code, e.g. +91 98765 43210.",
      );
    }
    const phone = normalizePhoneNumber(parsed.data.phone);
    if (!phone) {
      throw new HttpsError(
        "invalid-argument",
        "Enter a valid mobile number with its country code.",
      );
    }
    const { ref, code } = await createAndStoreOtpChallenge({
      challengeCollection: "mobileOtpChallenges",
      rateCollection: "mobileOtpRateLimits",
      identifierField: "phone",
      identifier: phone,
      ip: clientId(request),
    });
    try {
      const channel = await sendOtpSmsOrWhatsApp(phone, code);
      return { status: "sent", channel };
    } catch (error) {
      await ref.delete().catch(() => undefined);
      if (error instanceof HttpsError) throw error;
      console.error("[AuthOTP] Unexpected error sending mobile OTP", {
        name: error instanceof Error ? error.name : typeof error,
        message: error instanceof Error ? error.message : String(error),
      });
      throw new HttpsError("unavailable", "We could not send the mobile verification code.");
    }
  },
);

export const verifyMobileOtp = onCall(
  {
    region: "asia-south1",
    memory: "512MiB",
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    timeoutSeconds: 30,
    maxInstances: 10,
  },
  async (request) => {
    const parsed = verifyMobileSchema.safeParse(request.data);
    if (!parsed.success) throw new HttpsError("invalid-argument", "Enter the six-digit code.");
    const phone = normalizePhoneNumber(parsed.data.phone);
    if (!phone) {
      throw new HttpsError(
        "invalid-argument",
        "Enter a valid mobile number with its country code.",
      );
    }
    const auth = getAuth();
    const [, existingAccount] = await Promise.all([
      verifyAndConsumeOtpChallenge({
        challengeCollection: "mobileOtpChallenges",
        identifier: phone,
        code: parsed.data.code,
      }),
      auth.getUserByPhoneNumber(phone).catch((error) => {
        if (
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "auth/user-not-found"
        ) {
          return null;
        }
        throw error;
      }),
    ]);
    let account: UserRecord;
    let isNewUser = false;
    if (existingAccount) {
      account = existingAccount;
    } else {
      account = await auth.createUser({
        phoneNumber: phone,
        displayName: `Guest ${phone.slice(-4)}`,
      });
      isNewUser = true;
    }
    const callerOrigin =
      parsed.data.currentOrigin?.trim() ||
      (typeof request.rawRequest?.headers?.origin === "string"
        ? request.rawRequest.headers.origin.trim()
        : null);
    return finalizeOtpSignIn({
      account,
      isNewUser,
      phoneNumber: phone,
      requestedApp: parsed.data.requestedApp ?? null,
      redirectPath: parsed.data.redirectPath ?? null,
      currentOrigin: callerOrigin,
      deferLocalToken: parsed.data.deferLocalToken === true,
    });
  },
);

/**
 * Trusted server-side sync of Firebase Authentication emailVerified status into Firestore.
 * Never accepts a client-supplied emailVerified boolean; always reads Firebase Admin Auth directly.
 */
export const syncEmailVerificationStatus = onCall(
  { region: "asia-south1", memory: "256MiB", timeoutSeconds: 15, maxInstances: 10 },
  async (request) => {
    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Sign in to verify your email status.");
    }
    const uid = request.auth.uid;
    const authUser = await getAuth().getUser(uid);
    if (authUser.disabled) {
      throw new HttpsError("permission-denied", "This account has been disabled.");
    }
    const authoritativeEmail = authUser.email ?? "";
    const authoritativeVerified = Boolean(authoritativeEmail) && authUser.emailVerified === true;

    await getFirestore()
      .doc(`users/${uid}`)
      .set(
        {
          email: authoritativeEmail,
          emailVerified: authoritativeVerified,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

    return {
      email: authoritativeEmail,
      emailVerified: authoritativeVerified,
    };
  },
);
