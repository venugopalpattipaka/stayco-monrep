import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { defineSecret } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/https";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { syncUserClaims } from "./auth/sessionHandoff.js";
import { normalizeRoleSet, resolvePrimaryRole } from "./auth/rolePolicy.js";

const brevoApiKey = defineSecret("BREVO_API_KEY");
const superAdminEmail = (process.env.SUPER_ADMIN_BOOTSTRAP_EMAIL ?? "superadmin@stayco.app")
  .trim()
  .toLowerCase();
const emailSchema = z.object({ email: z.string().trim().email().max(254) }).strict();
const verifySchema = emailSchema.extend({ code: z.string().trim().regex(/^\d{6}$/) }).strict();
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
    transaction.set(userRef, { staffRecordId, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return staffRecordId;
  });
}

async function sendOtpEmail(email: string, code: string) {
  const apiKey = brevoApiKey.value();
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
  if (!response.ok) throw new HttpsError("unavailable", "We could not send the verification code.");
}

export const requestEmailOtp = onCall(
  { region: "asia-south1", secrets: [brevoApiKey], timeoutSeconds: 30, maxInstances: 5 },
  async (request) => {
    const parsed = emailSchema.safeParse(request.data);
    if (!parsed.success) throw new HttpsError("invalid-argument", "Enter a valid email address.");
    const email = normalizedEmail(parsed.data.email);
    const db = getFirestore();
    const ref = db.doc(`emailOtpChallenges/${challengeId(email)}`);
    const rateRef = db.doc(`emailOtpRateLimits/${rateLimitId(clientId(request))}`);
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
      if (now - lastSentAtMs < resendCooldownMs)
        throw new HttpsError("resource-exhausted", "Wait one minute before requesting another code.");
      transaction.set(ref, {
        email,
        salt,
        codeHash: codeHash(email, salt, code),
        expiresAtMs: now + challengeLifetimeMs,
        lastSentAtMs: now,
        attempts: 0,
        createdAt: FieldValue.serverTimestamp(),
      });
      transaction.set(rateRef, { windowStartMs: windowStart, count: requestCount + 1, updatedAt: now }, { merge: true });
    });
    try {
      await sendOtpEmail(email, code);
    } catch (error) {
      await ref.delete().catch(() => undefined);
      if (error instanceof HttpsError) throw error;
      throw new HttpsError("unavailable", "We could not send the verification code.");
    }
    return { status: "sent" };
  },
);

export const verifyEmailOtp = onCall(
  { region: "asia-south1", timeoutSeconds: 30, maxInstances: 10 },
  async (request) => {
    const parsed = verifySchema.safeParse(request.data);
    if (!parsed.success) throw new HttpsError("invalid-argument", "Enter the six-digit code.");
    const email = normalizedEmail(parsed.data.email);
    const db = getFirestore();
    const ref = db.doc(`emailOtpChallenges/${challengeId(email)}`);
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
      const actual = Buffer.from(codeHash(email, String(data.salt ?? ""), parsed.data.code), "hex");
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
    const auth = getAuth();
    let account;
    let isNewUser = false;
    try {
      account = await auth.getUserByEmail(email);
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "auth/user-not-found") {
        account = await auth.createUser({ email, emailVerified: true, displayName: email.split("@")[0] });
        isNewUser = true;
      } else throw error;
    }
    if (account.disabled) {
      throw new HttpsError("permission-denied", "This account has been disabled.");
    }
    const userRef = db.doc(`users/${account.uid}`);
    const profile = await userRef.get();
    const profileStatus = String(profile.data()?.status ?? "");
    if (profile.exists && (profileStatus === "disabled" || profileStatus === "suspended")) {
      throw new HttpsError("permission-denied", "This account has been suspended.");
    }
    // The configured bootstrap account must be promoted even if another
    // Super Admin record already exists (for example from an earlier setup).
    // This keeps the production recovery account deterministic and idempotent.
    const shouldBootstrapSuperAdmin =
      process.env.ALLOW_SUPER_ADMIN_BOOTSTRAP !== "false" &&
      Boolean(superAdminEmail) &&
      email === superAdminEmail;
    const staffRecordId = shouldBootstrapSuperAdmin ? await ensureStaffRecordId(account.uid) : undefined;
    console.info("OTP role bootstrap decision", {
      configured: Boolean(superAdminEmail),
      emailMatches: shouldBootstrapSuperAdmin,
      accountExists: profile.exists,
    });
    if (shouldBootstrapSuperAdmin) {
      await syncUserClaims(account.uid, { replaceStaffRole: "super_admin" });
      console.info("OTP role bootstrap applied", { uid: account.uid });
    }
    await userRef.set(
      {
        email,
        emailVerified: true,
        displayName: account.displayName ?? email.split("@")[0],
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
            ? { role: "super_admin", accountCategory: "staff", staffRecordId, profileComplete: true }
            : {}),
      },
      { merge: true },
    );
    const staffSnap = await db
      .collection("propertyStaff")
      .where("userId", "==", account.uid)
      .where("status", "==", "active")
      .limit(1)
      .get();
    const rawUserRoles: unknown[] = shouldBootstrapSuperAdmin
      ? ["super_admin"]
      : [
          ...(Array.isArray(account.customClaims?.roles) ? account.customClaims.roles : []),
          account.customClaims?.role,
          profile.data()?.role === "owner" || profile.data()?.role === "guest"
            ? profile.data()?.role
            : undefined,
        ];
    const userRoles = normalizeRoleSet(rawUserRoles, {
      hasActiveSupervisor: !staffSnap.empty,
      includeGuest: !shouldBootstrapSuperAdmin,
    });
    const userRole = resolvePrimaryRole(userRoles);

    return {
      token: await auth.createCustomToken(
        account.uid,
        { role: userRole, roles: userRoles },
      ),
      isNewUser,
      role: userRole,
      roles: userRoles,
    };
  },
);
