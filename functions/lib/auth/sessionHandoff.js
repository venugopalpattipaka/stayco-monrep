"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.signOutSession = exports.exchangeAuthHandoff = exports.createAuthHandoff = exports.resolveAuthorizedSession = void 0;
exports.verifyActiveSession = verifyActiveSession;
exports.syncUserClaims = syncUserClaims;
exports.issueHandoffRecord = issueHandoffRecord;
const node_crypto_1 = require("node:crypto");
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const zod_1 = require("zod");
const environmentSafety_js_1 = require("../environmentSafety.js");
const rolePolicy_js_1 = require("./rolePolicy.js");
const REGION = "asia-south1";
const HANDOFF_TTL_MS = 60000;
function sha256(value) {
    return (0, node_crypto_1.createHash)("sha256").update(value).digest("hex");
}
/**
 * Authoritatively verifies Firebase Auth account status, token revocation (`tokensValidAfterTime`),
 * Firestore user status, active `propertyStaff` supervisor assignments, and staff `roleDefinitions`.
 */
async function verifyActiveSession(uid, authTimeSeconds, hintedStaffRole) {
    if (!uid) {
        throw new https_1.HttpsError("unauthenticated", "Authentication is required.");
    }
    const auth = (0, auth_1.getAuth)();
    const db = (0, firestore_1.getFirestore)();
    const [user, userSnap, staffSnap, hintedRoleDef] = await Promise.all([
        auth.getUser(uid).catch(() => null),
        db.doc(`users/${uid}`).get(),
        db
            .collection("propertyStaff")
            .where("userId", "==", uid)
            .where("status", "==", "active")
            .limit(1)
            .get(),
        hintedStaffRole && (0, rolePolicy_js_1.isStaffRoleName)(hintedStaffRole)
            ? db.doc(`roleDefinitions/${hintedStaffRole}`).get()
            : Promise.resolve(null),
    ]);
    if (!user) {
        throw new https_1.HttpsError("unauthenticated", "Account no longer exists.");
    }
    if (user.disabled) {
        throw new https_1.HttpsError("permission-denied", "This account has been suspended.");
    }
    const userData = userSnap.data() ?? {};
    const profileStatus = String(userData.status ?? "active");
    if (profileStatus === "suspended" || profileStatus === "disabled") {
        throw new https_1.HttpsError("permission-denied", "This account has been suspended.");
    }
    if (authTimeSeconds !== undefined) {
        const validAfterMs = Date.parse(user.tokensValidAfterTime ?? "1970-01-01");
        if (!Number.isFinite(authTimeSeconds) || authTimeSeconds * 1000 < validAfterMs) {
            throw new https_1.HttpsError("permission-denied", "Your session has expired. Please sign in again.");
        }
    }
    const claimedRoles = [];
    if (Array.isArray(user.customClaims?.roles)) {
        claimedRoles.push(...user.customClaims.roles);
    }
    if (user.customClaims?.role) {
        claimedRoles.push(user.customClaims.role);
    }
    // Only non-staff customer roles (guest/owner) may fall back to server-protected Firestore profile fields
    // if custom claims are missing during legacy migration; staff privileges strictly require custom claims.
    const hasStaffClaim = claimedRoles.some((r) => (0, rolePolicy_js_1.isStaffRoleName)(r));
    if (!hasStaffClaim) {
        if (userData.role === "owner" || userData.role === "guest") {
            claimedRoles.push(userData.role);
        }
        if (Array.isArray(userData.roles)) {
            for (const r of userData.roles) {
                if (r === "owner" || r === "guest")
                    claimedRoles.push(r);
            }
        }
    }
    const hasActiveSupervisor = !staffSnap.empty;
    const roles = (0, rolePolicy_js_1.normalizeRoleSet)(claimedRoles, {
        hasActiveSupervisor,
        includeGuest: !hasStaffClaim || claimedRoles.includes("guest"),
    });
    const primaryRole = (0, rolePolicy_js_1.resolvePrimaryRole)(roles);
    const staffRole = roles.find((r) => (0, rolePolicy_js_1.isStaffRoleName)(r));
    let configuredPermissions = null;
    if (staffRole && staffRole !== "super_admin") {
        const roleDef = hintedRoleDef && hintedStaffRole === staffRole
            ? hintedRoleDef
            : await db.doc(`roleDefinitions/${staffRole}`).get();
        if (Array.isArray(roleDef.data()?.permissions)) {
            configuredPermissions = roleDef.data().permissions;
        }
    }
    const permissions = (0, rolePolicy_js_1.effectiveStaffPermissions)(roles, configuredPermissions);
    const authorizedApps = (0, rolePolicy_js_1.authorizedAppsForRoles)(roles, permissions);
    const primaryApp = (0, rolePolicy_js_1.primaryAppForUser)(authorizedApps);
    const revokedTs = userData.sessionRevokedAt;
    const sessionRevokedAtMs = revokedTs instanceof firestore_1.Timestamp ? revokedTs.toMillis() : null;
    return {
        uid,
        user,
        role: primaryRole,
        roles,
        permissions,
        authorizedApps,
        primaryApp,
        profileComplete: userData.profileComplete !== false,
        sessionRevokedAtMs,
    };
}
/**
 * Synchronizes Firebase Auth Custom Claims (`role` + `roles[]`) safely without dropping existing multi-roles.
 */
async function syncUserClaims(uid, options) {
    const auth = (0, auth_1.getAuth)();
    const db = (0, firestore_1.getFirestore)();
    const [user, staffSnap] = await Promise.all([
        auth.getUser(uid),
        db
            .collection("propertyStaff")
            .where("userId", "==", uid)
            .where("status", "==", "active")
            .limit(1)
            .get(),
    ]);
    const existingClaims = user.customClaims ?? {};
    const baseRoles = new Set();
    if (Array.isArray(existingClaims.roles)) {
        for (const r of existingClaims.roles) {
            if ((0, rolePolicy_js_1.isKnownRole)(r))
                baseRoles.add(r);
        }
    }
    if ((0, rolePolicy_js_1.isKnownRole)(existingClaims.role)) {
        baseRoles.add(existingClaims.role);
    }
    if (options.replaceStaffRole !== undefined) {
        for (const r of [...baseRoles]) {
            if ((0, rolePolicy_js_1.isStaffRoleName)(r))
                baseRoles.delete(r);
        }
        if (options.replaceStaffRole && (0, rolePolicy_js_1.isStaffRoleName)(options.replaceStaffRole)) {
            baseRoles.add(options.replaceStaffRole);
        }
    }
    for (const r of options.removeRoles ?? []) {
        baseRoles.delete(r);
    }
    for (const r of options.addRoles ?? []) {
        if ((0, rolePolicy_js_1.isKnownRole)(r))
            baseRoles.add(r);
    }
    const normalizedRoles = (0, rolePolicy_js_1.normalizeRoleSet)([...baseRoles], {
        hasActiveSupervisor: !staffSnap.empty,
        includeGuest: baseRoles.has("guest") || baseRoles.has("owner") || !staffSnap.empty,
    });
    const primaryRole = (0, rolePolicy_js_1.resolvePrimaryRole)(normalizedRoles);
    const nextClaims = options.preserveNonRoleClaims !== false
        ? { ...existingClaims, role: primaryRole, roles: normalizedRoles }
        : { role: primaryRole, roles: normalizedRoles };
    await auth.setCustomUserClaims(uid, nextClaims);
    return { primaryRole, roles: normalizedRoles };
}
async function issueHandoffRecord(params) {
    const { uid, authorizedApps, role, roles, profileComplete, targetApp, redirectPath } = params;
    if (!authorizedApps.includes(targetApp)) {
        throw new https_1.HttpsError("permission-denied", "Your account is not authorized to access this application.");
    }
    const targetOrigin = (0, environmentSafety_js_1.appSite)(targetApp);
    if (!(0, environmentSafety_js_1.isAllowedAppOrigin)(targetOrigin)) {
        throw new https_1.HttpsError("failed-precondition", "Target application origin is not configured.");
    }
    const safePath = (0, rolePolicy_js_1.sanitizeRelativePath)(redirectPath) || (0, rolePolicy_js_1.defaultPathForApp)(targetApp);
    const rawCode = (0, node_crypto_1.randomBytes)(32).toString("base64url");
    const codeHash = sha256(rawCode);
    const issuedAtMs = Date.now();
    const expiresAtMs = issuedAtMs + HANDOFF_TTL_MS;
    const staffRole = roles?.find((r) => (0, rolePolicy_js_1.isStaffRoleName)(r)) ?? null;
    const db = (0, firestore_1.getFirestore)();
    await db.doc(`authHandoffs/${codeHash}`).set({
        uid,
        targetApp,
        targetOrigin,
        redirectPath: safePath,
        ...(role ? { role } : {}),
        ...(Array.isArray(roles) && roles.length ? { roles: [...roles] } : {}),
        authorizedApps: [...authorizedApps],
        ...(typeof profileComplete === "boolean" ? { profileComplete } : {}),
        ...(staffRole ? { staffRole } : {}),
        consumed: false,
        issuedAtMs,
        expiresAtMs,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return {
        handoffCode: rawCode,
        targetApp,
        targetOrigin,
        redirectPath: safePath,
        callbackUrl: `${targetOrigin}/auth/callback?handoff=${encodeURIComponent(rawCode)}`,
        expiresAtMs,
    };
}
exports.resolveAuthorizedSession = (0, https_1.onCall)({ region: REGION, memory: "512MiB" }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Sign in to resolve your session.");
    }
    const schema = zod_1.z
        .object({
        requestedApp: zod_1.z.enum(["guest", "host", "admin", "support"]).nullable().optional(),
        redirectPath: zod_1.z.string().max(1024).nullable().optional(),
        currentOrigin: zod_1.z.string().max(512).nullable().optional(),
        issueHandoffIfCrossOrigin: zod_1.z.boolean().optional(),
    })
        .optional();
    const parsed = schema.safeParse(request.data);
    if (!parsed.success) {
        throw new https_1.HttpsError("invalid-argument", "Invalid session resolution request.");
    }
    const authTime = typeof request.auth.token.auth_time === "number" ? request.auth.token.auth_time : undefined;
    const session = await verifyActiveSession(request.auth.uid, authTime);
    const appOrigins = (0, environmentSafety_js_1.configuredAppOrigins)();
    const defaultDestination = (0, rolePolicy_js_1.resolveDestinationForUser)({
        authorizedApps: session.authorizedApps,
        primaryApp: session.primaryApp,
        appOrigins,
        requestedApp: parsed.data?.requestedApp ?? null,
        requestedPath: parsed.data?.redirectPath ?? null,
    });
    const callerOrigin = parsed.data?.currentOrigin?.trim() ||
        (typeof request.rawRequest?.headers?.origin === "string"
            ? request.rawRequest.headers.origin.trim()
            : "");
    const shouldIssueHandoff = Boolean(parsed.data?.issueHandoffIfCrossOrigin) &&
        Boolean(callerOrigin) &&
        defaultDestination.origin !== callerOrigin &&
        (0, environmentSafety_js_1.isAllowedAppOrigin)(defaultDestination.origin);
    const handoff = shouldIssueHandoff
        ? await issueHandoffRecord({
            uid: session.uid,
            authorizedApps: session.authorizedApps,
            roles: session.roles,
            targetApp: defaultDestination.app,
            redirectPath: defaultDestination.path,
        })
        : undefined;
    return {
        uid: session.uid,
        role: session.role,
        roles: session.roles,
        permissions: session.permissions,
        authorizedApps: session.authorizedApps,
        primaryApp: session.primaryApp,
        appUrls: appOrigins,
        defaultDestination,
        ...(handoff ? { handoff } : {}),
        profileComplete: session.profileComplete,
        sessionRevokedAtMs: session.sessionRevokedAtMs,
    };
});
exports.createAuthHandoff = (0, https_1.onCall)({ region: REGION, memory: "512MiB" }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Please sign in before switching applications.");
    }
    const schema = zod_1.z.object({
        targetApp: zod_1.z.enum(["guest", "host", "admin", "support"]),
        redirectPath: zod_1.z.string().max(1024).optional(),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success) {
        throw new https_1.HttpsError("invalid-argument", "Invalid application handoff request.");
    }
    const authTime = typeof request.auth.token.auth_time === "number" ? request.auth.token.auth_time : undefined;
    const session = await verifyActiveSession(request.auth.uid, authTime);
    return issueHandoffRecord({
        uid: session.uid,
        authorizedApps: session.authorizedApps,
        role: session.role,
        roles: session.roles,
        profileComplete: session.profileComplete,
        targetApp: parsed.data.targetApp,
        redirectPath: parsed.data.redirectPath,
    });
});
exports.exchangeAuthHandoff = (0, https_1.onCall)({ region: REGION, memory: "512MiB" }, async (request) => {
    const schema = zod_1.z.object({
        handoff: zod_1.z.string().trim().min(16).max(256),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success) {
        throw new https_1.HttpsError("invalid-argument", "Invalid handoff token.");
    }
    const requestOrigin = request.rawRequest?.headers?.origin;
    const db = (0, firestore_1.getFirestore)();
    const docRef = db.doc(`authHandoffs/${sha256(parsed.data.handoff)}`);
    const claimed = await db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists) {
            throw new https_1.HttpsError("permission-denied", "Invalid or expired sign-in link.");
        }
        const data = snap.data() ?? {};
        if (data.consumed === true) {
            throw new https_1.HttpsError("permission-denied", "This sign-in handoff has already been used.");
        }
        if (typeof data.expiresAtMs !== "number" || Date.now() > data.expiresAtMs) {
            tx.update(docRef, { consumed: true, expiredAt: firestore_1.FieldValue.serverTimestamp() });
            throw new https_1.HttpsError("deadline-exceeded", "This sign-in handoff has expired.");
        }
        const targetOrigin = String(data.targetOrigin ?? "");
        if (typeof requestOrigin === "string" &&
            requestOrigin.length > 0 &&
            requestOrigin !== targetOrigin &&
            !(0, environmentSafety_js_1.isAllowedAppOrigin)(requestOrigin)) {
            throw new https_1.HttpsError("permission-denied", "Cross-domain handoff origin mismatch.");
        }
        tx.update(docRef, {
            consumed: true,
            consumedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        return {
            uid: String(data.uid ?? ""),
            targetApp: String(data.targetApp ?? "guest"),
            redirectPath: String(data.redirectPath ?? "/"),
            staffRole: typeof data.staffRole === "string" ? data.staffRole : null,
            role: typeof data.role === "string" ? data.role : null,
            roles: Array.isArray(data.roles) ? data.roles : null,
            authorizedApps: Array.isArray(data.authorizedApps)
                ? data.authorizedApps
                : null,
            profileComplete: typeof data.profileComplete === "boolean" ? data.profileComplete : null,
            issuedAtMs: typeof data.issuedAtMs === "number" ? data.issuedAtMs : null,
        };
    });
    const canUseFreshFastPath = Boolean(claimed.issuedAtMs) &&
        Date.now() - claimed.issuedAtMs <= 30000 &&
        Boolean(claimed.role) &&
        Array.isArray(claimed.roles) &&
        claimed.roles.length > 0 &&
        Array.isArray(claimed.authorizedApps) &&
        claimed.authorizedApps.includes(claimed.targetApp);
    if (canUseFreshFastPath) {
        const auth = (0, auth_1.getAuth)();
        const fastRoles = claimed.roles;
        const fastRole = claimed.role;
        const fastApps = claimed.authorizedApps;
        const [user, userSnap, customToken] = await Promise.all([
            auth.getUser(claimed.uid).catch(() => null),
            db.doc(`users/${claimed.uid}`).get(),
            auth.createCustomToken(claimed.uid, { role: fastRole, roles: fastRoles }),
        ]);
        if (!user) {
            throw new https_1.HttpsError("unauthenticated", "Account no longer exists.");
        }
        const userData = userSnap.data() ?? {};
        const profileStatus = String(userData.status ?? "active");
        if (user.disabled || profileStatus === "suspended" || profileStatus === "disabled") {
            throw new https_1.HttpsError("permission-denied", "This account has been suspended.");
        }
        const validAfterMs = Date.parse(user.tokensValidAfterTime ?? "1970-01-01");
        const revokedTs = userData.sessionRevokedAt;
        const sessionRevokedAtMs = revokedTs instanceof firestore_1.Timestamp ? revokedTs.toMillis() : null;
        const issuedAtMs = claimed.issuedAtMs;
        if ((Number.isFinite(validAfterMs) && validAfterMs > issuedAtMs + 1000) ||
            (sessionRevokedAtMs !== null && sessionRevokedAtMs > issuedAtMs + 1000)) {
            throw new https_1.HttpsError("permission-denied", "Your session has expired. Please sign in again.");
        }
        return {
            customToken,
            uid: claimed.uid,
            targetApp: claimed.targetApp,
            redirectPath: (0, rolePolicy_js_1.sanitizeRelativePath)(claimed.redirectPath) || (0, rolePolicy_js_1.defaultPathForApp)(claimed.targetApp),
            role: fastRole,
            roles: fastRoles,
            authorizedApps: fastApps,
            profileComplete: claimed.profileComplete !== null
                ? claimed.profileComplete
                : userData.profileComplete !== false,
        };
    }
    const session = await verifyActiveSession(claimed.uid, undefined, claimed.staffRole);
    if (!session.authorizedApps.includes(claimed.targetApp)) {
        throw new https_1.HttpsError("permission-denied", "Your permissions for this application have been revoked.");
    }
    const customToken = await (0, auth_1.getAuth)().createCustomToken(session.uid, {
        role: session.role,
        roles: session.roles,
    });
    return {
        customToken,
        uid: session.uid,
        targetApp: claimed.targetApp,
        redirectPath: (0, rolePolicy_js_1.sanitizeRelativePath)(claimed.redirectPath) || (0, rolePolicy_js_1.defaultPathForApp)(claimed.targetApp),
        role: session.role,
        roles: session.roles,
        authorizedApps: session.authorizedApps,
        profileComplete: session.profileComplete,
    };
});
exports.signOutSession = (0, https_1.onCall)({ region: REGION }, async (request) => {
    if (request.auth?.uid) {
        await Promise.all([
            (0, auth_1.getAuth)()
                .revokeRefreshTokens(request.auth.uid)
                .catch(() => undefined),
            (0, firestore_1.getFirestore)()
                .doc(`users/${request.auth.uid}`)
                .set({
                sessionRevokedAt: firestore_1.FieldValue.serverTimestamp(),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            }, { merge: true })
                .catch(() => undefined),
        ]);
    }
    const guestOrigin = (0, environmentSafety_js_1.appSite)("guest");
    return {
        ok: true,
        guestLogoutUrl: `${guestOrigin}/logout?reason=signed_out`,
    };
});
