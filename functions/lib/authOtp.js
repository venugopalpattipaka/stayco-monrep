"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncEmailVerificationStatus = exports.verifyMobileOtp = exports.requestMobileOtp = exports.verifyEmailOtp = exports.requestEmailOtp = void 0;
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const node_crypto_1 = require("node:crypto");
const zod_1 = require("zod");
const sessionHandoff_js_1 = require("./auth/sessionHandoff.js");
const rolePolicy_js_1 = require("./auth/rolePolicy.js");
const environmentSafety_js_1 = require("./environmentSafety.js");
const email_js_1 = require("./email.js");
const secrets_js_1 = require("./notifications/secrets.js");
const whatsappProvider_js_1 = require("./notifications/whatsappProvider.js");
const superAdminEmail = (process.env.SUPER_ADMIN_BOOTSTRAP_EMAIL ?? "superadmin@stayco.app")
    .trim()
    .toLowerCase();
const emailSchema = zod_1.z.object({ email: zod_1.z.string().trim().email().max(254) }).strict();
const verifyRoutingFields = {
    requestedApp: zod_1.z.enum(["guest", "host", "admin", "support"]).nullable().optional(),
    redirectPath: zod_1.z.string().max(1024).nullable().optional(),
    currentOrigin: zod_1.z.string().max(512).nullable().optional(),
    deferLocalToken: zod_1.z.boolean().optional(),
};
const verifySchema = emailSchema
    .extend({
    code: zod_1.z
        .string()
        .trim()
        .regex(/^\d{6}$/),
    ...verifyRoutingFields,
})
    .strict();
const mobileSchema = zod_1.z
    .object({
    phone: zod_1.z
        .string()
        .trim()
        .min(8)
        .max(20)
        .refine((value) => (0, whatsappProvider_js_1.normalizePhoneNumber)(value) !== null, {
        message: "Enter a valid mobile number with its country code.",
    }),
})
    .strict();
const verifyMobileSchema = mobileSchema
    .extend({
    code: zod_1.z
        .string()
        .trim()
        .regex(/^\d{6}$/),
    ...verifyRoutingFields,
})
    .strict();
const challengeLifetimeMs = 10 * 60000;
const resendCooldownMs = 60000;
const maxAttempts = 5;
const rateWindowMs = 10 * 60000;
const maxRequestsPerWindow = 5;
function normalizedEmail(value) {
    return value.trim().toLowerCase();
}
function challengeId(email) {
    return (0, node_crypto_1.createHash)("sha256").update(email).digest("hex");
}
function clientId(request) {
    return request.rawRequest?.ip?.trim() || "unknown";
}
function rateLimitId(value) {
    return (0, node_crypto_1.createHash)("sha256").update(value).digest("hex");
}
function codeHash(email, salt, code) {
    return (0, node_crypto_1.createHash)("sha256").update(`${email}:${salt}:${code}`).digest("hex");
}
function emailBody(code) {
    return {
        subject: "Your StayCo verification code",
        textContent: `Your StayCo verification code is ${code}. It expires in 10 minutes.\n\nIf you did not request this code, you can ignore this email.`,
        htmlContent: `<h1>Your StayCo verification code</h1><p>Use <strong>${code}</strong> to continue signing in.</p><p>This code expires in 10 minutes.</p><p>If you did not request this code, you can ignore this email.</p>`,
    };
}
async function ensureStaffRecordId(uid) {
    const db = (0, firestore_1.getFirestore)();
    return db.runTransaction(async (transaction) => {
        const userRef = db.collection("users").doc(uid);
        const user = await transaction.get(userRef);
        const existing = user.data()?.staffRecordId;
        if (typeof existing === "string" && /^ST\d{6}$/.test(existing))
            return existing;
        const counterRef = db.doc("systemCounters/staff");
        const counter = await transaction.get(counterRef);
        const next = Number(counter.data()?.next ?? 0) + 1;
        const staffRecordId = `ST${String(next).padStart(6, "0")}`;
        transaction.set(counterRef, { next, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        transaction.set(userRef, { staffRecordId, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        return staffRecordId;
    });
}
async function sendOtpEmail(email, code) {
    const apiKey = secrets_js_1.brevoApiKey.value().trim();
    if (!apiKey)
        throw new https_1.HttpsError("failed-precondition", "Email OTP is not configured yet.");
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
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
        const explanation = (0, email_js_1.brevoFailure)(response.status, providerError);
        console.error("[AuthOTP] Brevo email delivery failed", {
            status: response.status,
            reason: explanation,
            providerCode: providerError && typeof providerError === "object" && "code" in providerError
                ? String(providerError.code)
                : undefined,
        });
        if (response.status === 429) {
            throw new https_1.HttpsError("resource-exhausted", "Too many verification emails were requested. Please wait a minute and try again.");
        }
        throw new https_1.HttpsError("unavailable", "We could not send the email verification code right now. Try Mobile OTP or Google sign-in, or try again shortly.");
    }
}
async function sendOtpSmsOrWhatsApp(phone, code) {
    const msg91Key = process.env.MSG91_AUTH_KEY?.trim() || "";
    const msg91TemplateId = process.env.MSG91_OTP_TEMPLATE_ID?.trim() || process.env.MSG91_FLOW_ID?.trim() || "";
    const msg91SenderId = process.env.MSG91_SENDER_ID?.trim() || "STAYCO";
    if (msg91Key && msg91TemplateId) {
        const response = await fetch("https://control.msg91.com/api/v5/flow", {
            method: "POST",
            signal: AbortSignal.timeout(15000),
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
        const result = (await response.json().catch(() => null));
        if (response.ok && result?.type === "success") {
            return "sms";
        }
        console.error("[AuthOTP] MSG91 SMS OTP failed", {
            status: response.status,
            type: result?.type,
            message: result?.message,
        });
        if (response.status === 429) {
            throw new https_1.HttpsError("resource-exhausted", "Too many mobile OTP requests. Please wait a minute and try again.");
        }
        throw new https_1.HttpsError("unavailable", "We could not send the SMS verification code right now. Please try again shortly.");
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
        const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
            method: "POST",
            signal: AbortSignal.timeout(15000),
            headers: {
                Authorization: `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64")}`,
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body: form.toString(),
        });
        const result = (await response.json().catch(() => null));
        if (response.ok && result?.sid) {
            return "sms";
        }
        console.error("[AuthOTP] Twilio SMS OTP failed", {
            status: response.status,
            providerCode: result?.code,
            message: result?.message,
        });
        if (response.status === 429) {
            throw new https_1.HttpsError("resource-exhausted", "Too many mobile OTP requests. Please wait a minute and try again.");
        }
        throw new https_1.HttpsError("unavailable", "We could not send the SMS verification code right now. Please try again shortly.");
    }
    const aisensyKey = secrets_js_1.aisensyApiKey.value().trim();
    const aisensyOtpCampaign = process.env.AISENSY_OTP_CAMPAIGN?.trim() || "";
    if (aisensyKey && aisensyOtpCampaign) {
        const response = await fetch("https://backend.aisensy.com/campaign/t1/api/v2", {
            method: "POST",
            signal: AbortSignal.timeout(15000),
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
        const result = (await response.json().catch(() => null));
        const isSuccess = response.ok &&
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
            throw new https_1.HttpsError("resource-exhausted", "Too many verification requests. Please wait a minute and try again.");
        }
        throw new https_1.HttpsError("unavailable", "We could not send the mobile verification code right now. Please try again shortly.");
    }
    throw new https_1.HttpsError("failed-precondition", "Mobile OTP gateway is not configured yet.");
}
async function createAndStoreOtpChallenge(params) {
    const db = (0, firestore_1.getFirestore)();
    const ref = db.doc(`${params.challengeCollection}/${challengeId(params.identifier)}`);
    const rateRef = db.doc(`${params.rateCollection}/${rateLimitId(params.ip)}`);
    const now = Date.now();
    const code = String((0, node_crypto_1.randomInt)(100000, 1000000));
    const salt = (0, node_crypto_1.randomBytes)(16).toString("hex");
    await db.runTransaction(async (transaction) => {
        const rateSnapshot = await transaction.get(rateRef);
        const rateData = rateSnapshot.data() ?? {};
        const storedWindowStart = Number(rateData.windowStartMs ?? now);
        const windowStart = now - storedWindowStart >= rateWindowMs ? now : storedWindowStart;
        const requestCount = now === windowStart ? 0 : Number(rateData.count ?? 0);
        if (requestCount >= maxRequestsPerWindow) {
            throw new https_1.HttpsError("resource-exhausted", "Too many OTP requests. Try again later.");
        }
        const existing = await transaction.get(ref);
        const lastSentAtMs = Number(existing.data()?.lastSentAtMs ?? 0);
        if (now - lastSentAtMs < resendCooldownMs) {
            throw new https_1.HttpsError("resource-exhausted", "Wait one minute before requesting another code.");
        }
        transaction.set(ref, {
            [params.identifierField]: params.identifier,
            salt,
            codeHash: codeHash(params.identifier, salt, code),
            expiresAtMs: now + challengeLifetimeMs,
            lastSentAtMs: now,
            attempts: 0,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
        transaction.set(rateRef, { windowStartMs: windowStart, count: requestCount + 1, updatedAt: now }, { merge: true });
    });
    return { ref, code };
}
async function verifyAndConsumeOtpChallenge(params) {
    const db = (0, firestore_1.getFirestore)();
    const ref = db.doc(`${params.challengeCollection}/${challengeId(params.identifier)}`);
    const otpVerification = await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        const data = snapshot.data();
        if (!snapshot.exists || !data || Number(data.expiresAtMs) < Date.now()) {
            return { ok: false, reason: "expired" };
        }
        const attempts = Number(data.attempts ?? 0);
        if (attempts >= maxAttempts) {
            return { ok: false, reason: "exhausted" };
        }
        const expected = Buffer.from(String(data.codeHash ?? ""), "hex");
        const actual = Buffer.from(codeHash(params.identifier, String(data.salt ?? ""), params.code), "hex");
        if (expected.length !== actual.length || !(0, node_crypto_1.timingSafeEqual)(expected, actual)) {
            transaction.update(ref, { attempts: attempts + 1 });
            return { ok: false, reason: "invalid" };
        }
        transaction.delete(ref);
        return { ok: true };
    });
    if (!otpVerification.ok) {
        if (otpVerification.reason === "expired") {
            throw new https_1.HttpsError("deadline-exceeded", "That code has expired. Request a new one.");
        }
        if (otpVerification.reason === "exhausted") {
            throw new https_1.HttpsError("resource-exhausted", "Too many attempts. Request a new code.");
        }
        throw new https_1.HttpsError("permission-denied", "That code is not correct.");
    }
}
async function finalizeOtpSignIn(params) {
    const { account, isNewUser, email, phoneNumber, requestedApp, redirectPath, currentOrigin, deferLocalToken, } = params;
    if (account.disabled) {
        throw new https_1.HttpsError("permission-denied", "This account has been disabled.");
    }
    const db = (0, firestore_1.getFirestore)();
    const auth = (0, auth_1.getAuth)();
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
        throw new https_1.HttpsError("permission-denied", "This account has been suspended.");
    }
    // The configured bootstrap account must be promoted even if another
    // Super Admin record already exists (for example from an earlier setup).
    // This keeps the production recovery account deterministic and idempotent.
    const normalizedTargetEmail = (email ?? account.email ?? "").trim().toLowerCase();
    const shouldBootstrapSuperAdmin = Boolean(email) &&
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
        await (0, sessionHandoff_js_1.syncUserClaims)(account.uid, { replaceStaffRole: "super_admin" });
        console.info("OTP role bootstrap applied", { uid: account.uid });
    }
    const fallbackDisplayName = account.displayName ??
        (email ? email.split("@")[0] : phoneNumber ? `Guest ${phoneNumber.slice(-4)}` : "Guest");
    const { role: userRole, roles: userRoles } = (0, rolePolicy_js_1.resolveVerifiedRoleSet)({
        customClaims: account.customClaims,
        profileRole: profile.data()?.role,
        profileRoles: profile.data()?.roles,
        hasActiveSupervisor: !staffSnap.empty,
        forceStaffRole: shouldBootstrapSuperAdmin ? "super_admin" : null,
    });
    const staffRole = userRoles.find((r) => (0, rolePolicy_js_1.isStaffRoleName)(r));
    let configuredPermissions = null;
    if (staffRole && staffRole !== "super_admin") {
        const roleDef = await db.doc(`roleDefinitions/${staffRole}`).get();
        if (Array.isArray(roleDef.data()?.permissions)) {
            configuredPermissions = roleDef.data().permissions;
        }
    }
    const permissions = (0, rolePolicy_js_1.effectiveStaffPermissions)(userRoles, configuredPermissions);
    const authorizedApps = (0, rolePolicy_js_1.authorizedAppsForRoles)(userRoles, permissions);
    const primaryApp = (0, rolePolicy_js_1.primaryAppForUser)(authorizedApps);
    const appOrigins = (0, environmentSafety_js_1.configuredAppOrigins)();
    const defaultDestination = (0, rolePolicy_js_1.resolveDestinationForUser)({
        authorizedApps,
        primaryApp,
        appOrigins,
        requestedApp: requestedApp ?? null,
        requestedPath: redirectPath ?? null,
    });
    const callerOrigin = currentOrigin?.trim() || "";
    const shouldIssueHandoff = Boolean(callerOrigin) &&
        defaultDestination.origin !== callerOrigin &&
        (0, environmentSafety_js_1.isAllowedAppOrigin)(defaultDestination.origin);
    const profileComplete = profile.exists ? profile.data()?.profileComplete !== false : false;
    const normalizedPhoneDigits = phoneNumber ? phoneNumber.replace(/\D/g, "").slice(-10) : "";
    const existingVerifiedPhones = Array.isArray(profile.data()?.verifiedPhones)
        ? profile.data().verifiedPhones.filter((value) => typeof value === "string")
        : [];
    const nextVerifiedPhones = normalizedPhoneDigits && /^[6-9]\d{9}$/.test(normalizedPhoneDigits)
        ? Array.from(new Set([...existingVerifiedPhones, normalizedPhoneDigits])).slice(-10)
        : null;
    const [, token, handoff] = await Promise.all([
        userRef.set({
            ...(email ? { email, emailVerified: true } : {}),
            ...(phoneNumber ? { mobileNumber: phoneNumber } : {}),
            ...(nextVerifiedPhones ? { verifiedPhones: nextVerifiedPhones } : {}),
            displayName: fallbackDisplayName,
            photoURL: account.photoURL ?? null,
            status: "active",
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
            ...(!profile.exists
                ? {
                    role: shouldBootstrapSuperAdmin ? "super_admin" : "guest",
                    ...(shouldBootstrapSuperAdmin ? { accountCategory: "staff", staffRecordId } : {}),
                    profileComplete: false,
                    createdAt: firestore_1.FieldValue.serverTimestamp(),
                }
                : shouldBootstrapSuperAdmin
                    ? {
                        role: "super_admin",
                        accountCategory: "staff",
                        staffRecordId,
                        profileComplete: true,
                    }
                    : {}),
        }, { merge: true }),
        shouldIssueHandoff && deferLocalToken
            ? Promise.resolve("")
            : auth.createCustomToken(account.uid, { role: userRole, roles: userRoles }),
        shouldIssueHandoff
            ? (0, sessionHandoff_js_1.issueHandoffRecord)({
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
exports.requestEmailOtp = (0, https_1.onCall)({ region: "asia-south1", memory: "512MiB", secrets: [secrets_js_1.brevoApiKey], timeoutSeconds: 30, maxInstances: 5 }, async (request) => {
    const parsed = emailSchema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Enter a valid email address.");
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
    }
    catch (error) {
        await ref.delete().catch(() => undefined);
        if (error instanceof https_1.HttpsError)
            throw error;
        console.error("[AuthOTP] Unexpected error sending OTP email", {
            name: error instanceof Error ? error.name : typeof error,
            message: error instanceof Error ? error.message : String(error),
        });
        throw new https_1.HttpsError("unavailable", "We could not send the verification code.");
    }
    return { status: "sent", channel: "email" };
});
exports.verifyEmailOtp = (0, https_1.onCall)({
    region: "asia-south1",
    memory: "512MiB",
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    timeoutSeconds: 30,
    maxInstances: 10,
}, async (request) => {
    const parsed = verifySchema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Enter the six-digit code.");
    const email = normalizedEmail(parsed.data.email);
    const auth = (0, auth_1.getAuth)();
    const [, existingAccount] = await Promise.all([
        verifyAndConsumeOtpChallenge({
            challengeCollection: "emailOtpChallenges",
            identifier: email,
            code: parsed.data.code,
        }),
        auth.getUserByEmail(email).catch((error) => {
            if (error &&
                typeof error === "object" &&
                "code" in error &&
                error.code === "auth/user-not-found") {
                return null;
            }
            throw error;
        }),
    ]);
    let account;
    let isNewUser = false;
    if (existingAccount) {
        account = existingAccount;
    }
    else {
        account = await auth.createUser({
            email,
            emailVerified: true,
            displayName: email.split("@")[0],
        });
        isNewUser = true;
    }
    const callerOrigin = parsed.data.currentOrigin?.trim() ||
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
});
exports.requestMobileOtp = (0, https_1.onCall)({ region: "asia-south1", memory: "512MiB", secrets: [secrets_js_1.aisensyApiKey], timeoutSeconds: 30, maxInstances: 5 }, async (request) => {
    const parsed = mobileSchema.safeParse(request.data);
    if (!parsed.success) {
        throw new https_1.HttpsError("invalid-argument", "Enter a valid mobile number with its country code, e.g. +91 98765 43210.");
    }
    const phone = (0, whatsappProvider_js_1.normalizePhoneNumber)(parsed.data.phone);
    if (!phone) {
        throw new https_1.HttpsError("invalid-argument", "Enter a valid mobile number with its country code.");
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
    }
    catch (error) {
        await ref.delete().catch(() => undefined);
        if (error instanceof https_1.HttpsError)
            throw error;
        console.error("[AuthOTP] Unexpected error sending mobile OTP", {
            name: error instanceof Error ? error.name : typeof error,
            message: error instanceof Error ? error.message : String(error),
        });
        throw new https_1.HttpsError("unavailable", "We could not send the mobile verification code.");
    }
});
exports.verifyMobileOtp = (0, https_1.onCall)({
    region: "asia-south1",
    memory: "512MiB",
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    timeoutSeconds: 30,
    maxInstances: 10,
}, async (request) => {
    const parsed = verifyMobileSchema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Enter the six-digit code.");
    const phone = (0, whatsappProvider_js_1.normalizePhoneNumber)(parsed.data.phone);
    if (!phone) {
        throw new https_1.HttpsError("invalid-argument", "Enter a valid mobile number with its country code.");
    }
    const auth = (0, auth_1.getAuth)();
    const [, existingAccount] = await Promise.all([
        verifyAndConsumeOtpChallenge({
            challengeCollection: "mobileOtpChallenges",
            identifier: phone,
            code: parsed.data.code,
        }),
        auth.getUserByPhoneNumber(phone).catch((error) => {
            if (error &&
                typeof error === "object" &&
                "code" in error &&
                error.code === "auth/user-not-found") {
                return null;
            }
            throw error;
        }),
    ]);
    let account;
    let isNewUser = false;
    if (existingAccount) {
        account = existingAccount;
    }
    else {
        account = await auth.createUser({
            phoneNumber: phone,
            displayName: `Guest ${phone.slice(-4)}`,
        });
        isNewUser = true;
    }
    const callerOrigin = parsed.data.currentOrigin?.trim() ||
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
});
/**
 * Trusted server-side sync of Firebase Authentication emailVerified status into Firestore.
 * Never accepts a client-supplied emailVerified boolean; always reads Firebase Admin Auth directly.
 */
exports.syncEmailVerificationStatus = (0, https_1.onCall)({ region: "asia-south1", memory: "256MiB", timeoutSeconds: 15, maxInstances: 10 }, async (request) => {
    if (!request.auth?.uid) {
        throw new https_1.HttpsError("unauthenticated", "Sign in to verify your email status.");
    }
    const uid = request.auth.uid;
    const authUser = await (0, auth_1.getAuth)().getUser(uid);
    if (authUser.disabled) {
        throw new https_1.HttpsError("permission-denied", "This account has been disabled.");
    }
    const authoritativeEmail = authUser.email ?? "";
    const authoritativeVerified = Boolean(authoritativeEmail) && authUser.emailVerified === true;
    await (0, firestore_1.getFirestore)()
        .doc(`users/${uid}`)
        .set({
        email: authoritativeEmail,
        emailVerified: authoritativeVerified,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    return {
        email: authoritativeEmail,
        emailVerified: authoritativeVerified,
    };
});
