import { createHash, randomBytes } from "node:crypto";
import { getAuth, type UserRecord } from "firebase-admin/auth";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/https";
import { z } from "zod";
import {
  appSite,
  configuredAppOrigins,
  isAllowedAppOrigin,
  type AppKey,
} from "../environmentSafety.js";
import {
  authorizedAppsForRoles,
  defaultPathForApp,
  effectiveStaffPermissions,
  isKnownRole,
  isStaffRoleName,
  normalizeRoleSet,
  primaryAppForUser,
  resolveDestinationForUser,
  resolvePrimaryRole,
  sanitizeRelativePath,
} from "./rolePolicy.js";

const REGION = "asia-south1";
const HANDOFF_TTL_MS = 60_000;

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export type VerifiedSessionContext = {
  uid: string;
  user: UserRecord;
  role: string;
  roles: string[];
  permissions: string[];
  authorizedApps: AppKey[];
  primaryApp: AppKey;
  profileComplete: boolean;
  sessionRevokedAtMs: number | null;
};

/**
 * Authoritatively verifies Firebase Auth account status, token revocation (`tokensValidAfterTime`),
 * Firestore user status, active `propertyStaff` supervisor assignments, and staff `roleDefinitions`.
 */
export async function verifyActiveSession(
  uid: string,
  authTimeSeconds?: number,
  hintedStaffRole?: string | null,
): Promise<VerifiedSessionContext> {
  if (!uid) {
    throw new HttpsError("unauthenticated", "Authentication is required.");
  }
  const auth = getAuth();
  const db = getFirestore();

  const [user, userSnap, staffSnap, hintedRoleDef] = await Promise.all([
    auth.getUser(uid).catch(() => null),
    db.doc(`users/${uid}`).get(),
    db
      .collection("propertyStaff")
      .where("userId", "==", uid)
      .where("status", "==", "active")
      .limit(1)
      .get(),
    hintedStaffRole && isStaffRoleName(hintedStaffRole)
      ? db.doc(`roleDefinitions/${hintedStaffRole}`).get()
      : Promise.resolve(null),
  ]);

  if (!user) {
    throw new HttpsError("unauthenticated", "Account no longer exists.");
  }
  if (user.disabled) {
    throw new HttpsError("permission-denied", "This account has been suspended.");
  }

  const userData = userSnap.data() ?? {};
  const profileStatus = String(userData.status ?? "active");
  if (profileStatus === "suspended" || profileStatus === "disabled") {
    throw new HttpsError("permission-denied", "This account has been suspended.");
  }

  if (authTimeSeconds !== undefined) {
    const validAfterMs = Date.parse(user.tokensValidAfterTime ?? "1970-01-01");
    if (!Number.isFinite(authTimeSeconds) || authTimeSeconds * 1000 < validAfterMs) {
      throw new HttpsError("permission-denied", "Your session has expired. Please sign in again.");
    }
  }

  const claimedRoles: unknown[] = [];
  if (Array.isArray(user.customClaims?.roles)) {
    claimedRoles.push(...user.customClaims!.roles);
  }
  if (user.customClaims?.role) {
    claimedRoles.push(user.customClaims.role);
  }

  // Only non-staff customer roles (guest/owner) may fall back to server-protected Firestore profile fields
  // if custom claims are missing during legacy migration; staff privileges strictly require custom claims.
  const hasStaffClaim = claimedRoles.some((r) => isStaffRoleName(r));
  if (!hasStaffClaim) {
    if (userData.role === "owner" || userData.role === "guest") {
      claimedRoles.push(userData.role);
    }
    if (Array.isArray(userData.roles)) {
      for (const r of userData.roles) {
        if (r === "owner" || r === "guest") claimedRoles.push(r);
      }
    }
  }

  const hasActiveSupervisor = !staffSnap.empty;
  const roles = normalizeRoleSet(claimedRoles, {
    hasActiveSupervisor,
    includeGuest: !hasStaffClaim || claimedRoles.includes("guest"),
  });
  const primaryRole = resolvePrimaryRole(roles);

  const staffRole = roles.find((r) => isStaffRoleName(r));
  let configuredPermissions: string[] | null = null;
  if (staffRole && staffRole !== "super_admin") {
    const roleDef =
      hintedRoleDef && hintedStaffRole === staffRole
        ? hintedRoleDef
        : await db.doc(`roleDefinitions/${staffRole}`).get();
    if (Array.isArray(roleDef.data()?.permissions)) {
      configuredPermissions = roleDef.data()!.permissions as string[];
    }
  }
  const permissions = effectiveStaffPermissions(roles, configuredPermissions);
  const authorizedApps = authorizedAppsForRoles(roles, permissions);
  const primaryApp = primaryAppForUser(authorizedApps);

  const revokedTs = userData.sessionRevokedAt;
  const sessionRevokedAtMs = revokedTs instanceof Timestamp ? revokedTs.toMillis() : null;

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
export async function syncUserClaims(
  uid: string,
  options: {
    addRoles?: string[];
    removeRoles?: string[];
    replaceStaffRole?: string | null;
    preserveNonRoleClaims?: boolean;
  },
): Promise<{ primaryRole: string; roles: string[] }> {
  const auth = getAuth();
  const db = getFirestore();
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
  const baseRoles = new Set<string>();
  if (Array.isArray(existingClaims.roles)) {
    for (const r of existingClaims.roles) {
      if (isKnownRole(r)) baseRoles.add(r);
    }
  }
  if (isKnownRole(existingClaims.role)) {
    baseRoles.add(existingClaims.role);
  }

  if (options.replaceStaffRole !== undefined) {
    for (const r of [...baseRoles]) {
      if (isStaffRoleName(r)) baseRoles.delete(r);
    }
    if (options.replaceStaffRole && isStaffRoleName(options.replaceStaffRole)) {
      baseRoles.add(options.replaceStaffRole);
    }
  }

  for (const r of options.removeRoles ?? []) {
    baseRoles.delete(r);
  }
  for (const r of options.addRoles ?? []) {
    if (isKnownRole(r)) baseRoles.add(r);
  }

  const normalizedRoles = normalizeRoleSet([...baseRoles], {
    hasActiveSupervisor: !staffSnap.empty,
    includeGuest: baseRoles.has("guest") || baseRoles.has("owner") || !staffSnap.empty,
  });
  const primaryRole = resolvePrimaryRole(normalizedRoles);

  const nextClaims =
    options.preserveNonRoleClaims !== false
      ? { ...existingClaims, role: primaryRole, roles: normalizedRoles }
      : { role: primaryRole, roles: normalizedRoles };

  await auth.setCustomUserClaims(uid, nextClaims);
  return { primaryRole, roles: normalizedRoles };
}

export async function issueHandoffRecord(params: {
  uid: string;
  authorizedApps: readonly AppKey[];
  role?: string;
  roles?: readonly string[];
  profileComplete?: boolean;
  targetApp: AppKey;
  redirectPath?: string | null;
}) {
  const { uid, authorizedApps, role, roles, profileComplete, targetApp, redirectPath } = params;
  if (!authorizedApps.includes(targetApp)) {
    throw new HttpsError(
      "permission-denied",
      "Your account is not authorized to access this application.",
    );
  }

  const targetOrigin = appSite(targetApp);
  if (!isAllowedAppOrigin(targetOrigin)) {
    throw new HttpsError("failed-precondition", "Target application origin is not configured.");
  }

  const safePath = sanitizeRelativePath(redirectPath) || defaultPathForApp(targetApp);
  const rawCode = randomBytes(32).toString("base64url");
  const codeHash = sha256(rawCode);
  const issuedAtMs = Date.now();
  const expiresAtMs = issuedAtMs + HANDOFF_TTL_MS;
  const staffRole = roles?.find((r) => isStaffRoleName(r)) ?? null;

  const db = getFirestore();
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
    createdAt: FieldValue.serverTimestamp(),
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

export const resolveAuthorizedSession = onCall(
  { region: REGION, memory: "512MiB" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Sign in to resolve your session.");
    }

    const schema = z
      .object({
        requestedApp: z.enum(["guest", "host", "admin", "support"]).nullable().optional(),
        redirectPath: z.string().max(1024).nullable().optional(),
        currentOrigin: z.string().max(512).nullable().optional(),
        issueHandoffIfCrossOrigin: z.boolean().optional(),
      })
      .optional();
    const parsed = schema.safeParse(request.data);
    if (!parsed.success) {
      throw new HttpsError("invalid-argument", "Invalid session resolution request.");
    }

    const authTime =
      typeof request.auth.token.auth_time === "number" ? request.auth.token.auth_time : undefined;
    const session = await verifyActiveSession(request.auth.uid, authTime);
    const appOrigins = configuredAppOrigins();
    const defaultDestination = resolveDestinationForUser({
      authorizedApps: session.authorizedApps,
      primaryApp: session.primaryApp,
      appOrigins,
      requestedApp: parsed.data?.requestedApp ?? null,
      requestedPath: parsed.data?.redirectPath ?? null,
    });

    const callerOrigin =
      parsed.data?.currentOrigin?.trim() ||
      (typeof request.rawRequest?.headers?.origin === "string"
        ? request.rawRequest.headers.origin.trim()
        : "");
    const shouldIssueHandoff =
      Boolean(parsed.data?.issueHandoffIfCrossOrigin) &&
      Boolean(callerOrigin) &&
      defaultDestination.origin !== callerOrigin &&
      isAllowedAppOrigin(defaultDestination.origin);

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
  },
);

export const createAuthHandoff = onCall({ region: REGION, memory: "512MiB" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Please sign in before switching applications.");
  }

  const schema = z.object({
    targetApp: z.enum(["guest", "host", "admin", "support"]),
    redirectPath: z.string().max(1024).optional(),
  });
  const parsed = schema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", "Invalid application handoff request.");
  }

  const authTime =
    typeof request.auth.token.auth_time === "number" ? request.auth.token.auth_time : undefined;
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

export const exchangeAuthHandoff = onCall({ region: REGION, memory: "512MiB" }, async (request) => {
  const schema = z.object({
    handoff: z.string().trim().min(16).max(256),
  });
  const parsed = schema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", "Invalid handoff token.");
  }

  const requestOrigin = request.rawRequest?.headers?.origin;
  const db = getFirestore();
  const docRef = db.doc(`authHandoffs/${sha256(parsed.data.handoff)}`);

  const claimed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(docRef);
    if (!snap.exists) {
      throw new HttpsError("permission-denied", "Invalid or expired sign-in link.");
    }
    const data = snap.data() ?? {};
    if (data.consumed === true) {
      throw new HttpsError("permission-denied", "This sign-in handoff has already been used.");
    }
    if (typeof data.expiresAtMs !== "number" || Date.now() > data.expiresAtMs) {
      tx.update(docRef, { consumed: true, expiredAt: FieldValue.serverTimestamp() });
      throw new HttpsError("deadline-exceeded", "This sign-in handoff has expired.");
    }
    const targetOrigin = String(data.targetOrigin ?? "");
    if (
      typeof requestOrigin === "string" &&
      requestOrigin.length > 0 &&
      requestOrigin !== targetOrigin &&
      !isAllowedAppOrigin(requestOrigin)
    ) {
      throw new HttpsError("permission-denied", "Cross-domain handoff origin mismatch.");
    }

    tx.update(docRef, {
      consumed: true,
      consumedAt: FieldValue.serverTimestamp(),
    });

    return {
      uid: String(data.uid ?? ""),
      targetApp: String(data.targetApp ?? "guest") as AppKey,
      redirectPath: String(data.redirectPath ?? "/"),
      staffRole: typeof data.staffRole === "string" ? data.staffRole : null,
      role: typeof data.role === "string" ? data.role : null,
      roles: Array.isArray(data.roles) ? (data.roles as string[]) : null,
      authorizedApps: Array.isArray(data.authorizedApps)
        ? (data.authorizedApps as AppKey[])
        : null,
      profileComplete:
        typeof data.profileComplete === "boolean" ? data.profileComplete : null,
      issuedAtMs: typeof data.issuedAtMs === "number" ? data.issuedAtMs : null,
    };
  });

  const canUseFreshFastPath =
    Boolean(claimed.issuedAtMs) &&
    Date.now() - (claimed.issuedAtMs as number) <= 30_000 &&
    Boolean(claimed.role) &&
    Array.isArray(claimed.roles) &&
    claimed.roles.length > 0 &&
    Array.isArray(claimed.authorizedApps) &&
    claimed.authorizedApps.includes(claimed.targetApp);

  if (canUseFreshFastPath) {
    const auth = getAuth();
    const fastRoles = claimed.roles as string[];
    const fastRole = claimed.role as string;
    const fastApps = claimed.authorizedApps as AppKey[];
    const [user, userSnap, customToken] = await Promise.all([
      auth.getUser(claimed.uid).catch(() => null),
      db.doc(`users/${claimed.uid}`).get(),
      auth.createCustomToken(claimed.uid, { role: fastRole, roles: fastRoles }),
    ]);

    if (!user) {
      throw new HttpsError("unauthenticated", "Account no longer exists.");
    }
    const userData = userSnap.data() ?? {};
    const profileStatus = String(userData.status ?? "active");
    if (user.disabled || profileStatus === "suspended" || profileStatus === "disabled") {
      throw new HttpsError("permission-denied", "This account has been suspended.");
    }
    const validAfterMs = Date.parse(user.tokensValidAfterTime ?? "1970-01-01");
    const revokedTs = userData.sessionRevokedAt;
    const sessionRevokedAtMs = revokedTs instanceof Timestamp ? revokedTs.toMillis() : null;
    const issuedAtMs = claimed.issuedAtMs as number;
    if (
      (Number.isFinite(validAfterMs) && validAfterMs > issuedAtMs + 1000) ||
      (sessionRevokedAtMs !== null && sessionRevokedAtMs > issuedAtMs + 1000)
    ) {
      throw new HttpsError("permission-denied", "Your session has expired. Please sign in again.");
    }

    return {
      customToken,
      uid: claimed.uid,
      targetApp: claimed.targetApp,
      redirectPath:
        sanitizeRelativePath(claimed.redirectPath) || defaultPathForApp(claimed.targetApp),
      role: fastRole,
      roles: fastRoles,
      authorizedApps: fastApps,
      profileComplete:
        claimed.profileComplete !== null
          ? claimed.profileComplete
          : userData.profileComplete !== false,
    };
  }

  const session = await verifyActiveSession(claimed.uid, undefined, claimed.staffRole);
  if (!session.authorizedApps.includes(claimed.targetApp)) {
    throw new HttpsError(
      "permission-denied",
      "Your permissions for this application have been revoked.",
    );
  }

  const customToken = await getAuth().createCustomToken(session.uid, {
    role: session.role,
    roles: session.roles,
  });

  return {
    customToken,
    uid: session.uid,
    targetApp: claimed.targetApp,
    redirectPath:
      sanitizeRelativePath(claimed.redirectPath) || defaultPathForApp(claimed.targetApp),
    role: session.role,
    roles: session.roles,
    authorizedApps: session.authorizedApps,
    profileComplete: session.profileComplete,
  };
});

export const signOutSession = onCall({ region: REGION }, async (request) => {
  if (request.auth?.uid) {
    await Promise.all([
      getAuth()
        .revokeRefreshTokens(request.auth.uid)
        .catch(() => undefined),
      getFirestore()
        .doc(`users/${request.auth.uid}`)
        .set(
          {
            sessionRevokedAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        )
        .catch(() => undefined),
    ]);
  }
  const guestOrigin = appSite("guest");
  return {
    ok: true,
    guestLogoutUrl: `${guestOrigin}/logout?reason=signed_out`,
  };
});
