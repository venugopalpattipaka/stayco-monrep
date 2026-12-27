import { firebaseAuth, firebaseFunctions, firestore } from "@/lib/firebase";
import {
  getConfiguredAppOrigins,
  getCurrentAppKey,
  getCurrentOrigin,
  isMultiDomainRoutingEnabled,
  sanitizeRedirectPath,
  type AppKey,
} from "@/lib/domainConfig";
import { isNativePlatform, signOutNative, unregisterNativePushNotifications } from "@/platform";
import { isStaffRole, staffRoles, isCustomStaffRole, permissions as defaultPermissions, type StaffPermission } from "@/lib/roles";
import { setSigningOut } from "@/lib/signOutState";
import type { UserRole } from "@/types/firestore";
import { signInWithCustomToken, signOut } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { clearSupervisorPropertyCache } from "@/services/propertyStaffService";
import { clearLocalLoginSession, clearProfileWelcomeDismissal } from "@/lib/localAuthCache";
import { clearAccountVerifiedPhones } from "@/lib/verifiedPhones";

export type SeededCallbackSession = {
  uid: string;
  role: UserRole;
  roles: UserRole[];
  permissions: StaffPermission[];
  authorizedApps: AppKey[];
  profileComplete: boolean;
  seededAtMs: number;
};

let seededCallbackSession: SeededCallbackSession | null = null;

export function consumeVerifiedCallbackSession(uid: string): SeededCallbackSession | null {
  if (!seededCallbackSession || seededCallbackSession.uid !== uid) return null;
  if (Date.now() - seededCallbackSession.seededAtMs > 15_000) {
    seededCallbackSession = null;
    return null;
  }
  const match = seededCallbackSession;
  seededCallbackSession = null;
  return match;
}

export function isHandoffCallbackAwaitingExchange(): boolean {
  if (typeof window === "undefined" || window.location.pathname !== "/auth/callback") return false;
  const handoff = new URLSearchParams(window.location.search).get("handoff")?.trim() ?? "";
  return handoff.length >= 16 && seededCallbackSession === null;
}

export type CrossDomainHandoffInfo = {
  handoffCode: string;
  targetApp: AppKey;
  targetOrigin: string;
  redirectPath: string;
  callbackUrl: string;
  expiresAtMs: number;
};

export type AuthorizedSessionResponse = {
  uid: string;
  role: UserRole;
  roles: UserRole[];
  permissions: StaffPermission[];
  authorizedApps: AppKey[];
  primaryApp: AppKey;
  appUrls: Record<AppKey, string>;
  defaultDestination: {
    app: AppKey;
    origin: string;
    path: string;
    url: string;
  };
  handoff?: CrossDomainHandoffInfo;
  profileComplete: boolean;
  sessionRevokedAtMs: number | null;
};

export async function resolveServerAuthorizedSession(params?: {
  requestedApp?: AppKey | null;
  redirectPath?: string | null;
  currentOrigin?: string | null;
  issueHandoffIfCrossOrigin?: boolean;
}): Promise<AuthorizedSessionResponse | null> {
  if (!firebaseFunctions || !firebaseAuth?.currentUser) return null;
  const callable = httpsCallable<
    {
      requestedApp?: AppKey | null;
      redirectPath?: string | null;
      currentOrigin?: string | null;
      issueHandoffIfCrossOrigin?: boolean;
    },
    AuthorizedSessionResponse
  >(firebaseFunctions, "resolveAuthorizedSession");
  const result = await callable(params ?? {});
  return result.data;
}

export async function createCrossDomainHandoff(
  targetApp: AppKey,
  redirectPath?: string,
): Promise<{
  handoffCode: string;
  targetApp: AppKey;
  targetOrigin: string;
  redirectPath: string;
  callbackUrl: string;
}> {
  if (!firebaseFunctions || !firebaseAuth?.currentUser) {
    throw new Error("Sign in before switching applications.");
  }
  const callable = httpsCallable<
    { targetApp: AppKey; redirectPath?: string },
    {
      handoffCode: string;
      targetApp: AppKey;
      targetOrigin: string;
      redirectPath: string;
      callbackUrl: string;
    }
  >(firebaseFunctions, "createAuthHandoff");
  const result = await callable({ targetApp, redirectPath });
  return result.data;
}

export type ExchangedHandoffResult = {
  redirectPath: string;
  targetApp: AppKey;
  role: UserRole;
  roles: UserRole[];
  profileComplete: boolean;
};

const inFlightHandoffExchanges = new Map<string, Promise<ExchangedHandoffResult>>();

export async function exchangeCrossDomainHandoff(handoff: string): Promise<ExchangedHandoffResult> {
  if (!firebaseFunctions || !firebaseAuth) {
    throw new Error("Authentication service is not configured.");
  }
  const existing = inFlightHandoffExchanges.get(handoff);
  if (existing) {
    return existing;
  }

  const promise = (async (): Promise<ExchangedHandoffResult> => {
    const callable = httpsCallable<
      { handoff: string },
      {
        customToken: string;
        uid?: string;
        redirectPath: string;
        targetApp: AppKey;
        role: UserRole;
        roles: UserRole[];
        authorizedApps?: AppKey[];
        profileComplete?: boolean;
      }
    >(firebaseFunctions, "exchangeAuthHandoff");
    const result = await callable({ handoff });
    if (result.data.uid) {
      const staffRole = result.data.roles.find(isStaffRole);
      const staffPermissions =
        staffRole && staffRoles.includes(staffRole as (typeof staffRoles)[number])
          ? [...defaultPermissions[staffRole as (typeof staffRoles)[number]]]
          : [];
      seededCallbackSession = {
        uid: result.data.uid,
        role: result.data.role,
        roles: result.data.roles,
        permissions: staffPermissions,
        authorizedApps:
          Array.isArray(result.data.authorizedApps) && result.data.authorizedApps.length
            ? result.data.authorizedApps
            : ["guest"],
        profileComplete: result.data.profileComplete !== false,
        seededAtMs: Date.now(),
      };
    }
    if (typeof window !== "undefined") {
      try {
        sessionStorage.removeItem("stayco_has_supervisor");
        sessionStorage.removeItem("stayco_staff_name");
        for (let i = sessionStorage.length - 1; i >= 0; i--) {
          const key = sessionStorage.key(i);
          if (key && key.startsWith("stayco_sup_props_")) {
            sessionStorage.removeItem(key);
          }
        }
      } catch {
        // ignore storage errors
      }
    }
    if (
      firebaseAuth.currentUser &&
      result.data.uid &&
      firebaseAuth.currentUser.uid !== result.data.uid
    ) {
      await signOut(firebaseAuth).catch(() => undefined);
    }
    const credential = await signInWithCustomToken(firebaseAuth, result.data.customToken);

    // Warm primary Host portal queries immediately while router navigates to /host/dashboard
    const signedInUid = credential.user.uid;
    const buildRole = import.meta.env.VITE_APP_ROLE || "all";
    if ((buildRole === "host" || buildRole === "all") && result.data.targetApp === "host") {
      if (result.data.roles.includes("owner")) {
        void Promise.all([
          import("@/lib/query-client"),
          import("@/services/api/query-keys"),
          import("@/services/ownerService"),
        ])
          .then(([{ queryClient }, { queryKeys }, { listOwnerProperties }]) =>
            queryClient.prefetchQuery({
              queryKey: queryKeys.owner.properties(signedInUid),
              queryFn: () => listOwnerProperties(signedInUid),
            }),
          )
          .catch(() => undefined);
      } else if (result.data.roles.includes("supervisor")) {
        void import("@/services/propertyStaffService")
          .then(({ getSupervisorAssignedProperties }) =>
            getSupervisorAssignedProperties({ includeDashboardData: true }),
          )
          .catch(() => undefined);
      }
    }

    clearProfileWelcomeDismissal(result.data.uid);
    return {
      redirectPath: sanitizeRedirectPath(result.data.redirectPath) || "/",
      targetApp: result.data.targetApp,
      role: result.data.role,
      roles: result.data.roles,
      profileComplete: result.data.profileComplete !== false,
    };
  })().catch((err) => {
    inFlightHandoffExchanges.delete(handoff);
    throw err;
  });

  inFlightHandoffExchanges.set(handoff, promise);
  return promise;
}

export function prefetchCrossDomainHandoffFromLocation(): void {
  if (typeof window === "undefined" || window.location.pathname !== "/auth/callback") return;
  const handoff = new URLSearchParams(window.location.search).get("handoff")?.trim() ?? "";
  if (handoff.length >= 16) {
    void exchangeCrossDomainHandoff(handoff).catch(() => undefined);
  }
}

export async function navigateToApplication(
  targetApp: AppKey,
  redirectPath: string,
  localNavigate: (to: string) => void,
): Promise<void> {
  const safePath = sanitizeRedirectPath(redirectPath) || "/";
  const origins = getConfiguredAppOrigins();
  const targetOrigin = origins[targetApp];
  const currentOrigin = getCurrentOrigin();

  if (isNativePlatform() || !isMultiDomainRoutingEnabled() || targetOrigin === currentOrigin) {
    localNavigate(safePath);
    return;
  }

  const handoff = await createCrossDomainHandoff(targetApp, safePath);
  window.location.assign(handoff.callbackUrl);
}

export async function signOutAcrossApplications(
  localNavigate?: (to: string) => void,
): Promise<void> {
  const currentPath = typeof window !== "undefined" ? window.location.pathname : "/";
  const isPortalOrProtectedPath =
    /^\/(host|admin|support|account|bookings|tickets|checkout)(\/|$)/.test(currentPath);

  setSigningOut(true);

  let guestLogoutUrl: string | null = null;
  if (firebaseFunctions && firebaseAuth?.currentUser) {
    try {
      const callable = httpsCallable<void, { ok: boolean; guestLogoutUrl: string }>(
        firebaseFunctions,
        "signOutSession",
      );
      const res = await callable();
      guestLogoutUrl = res.data?.guestLogoutUrl ?? null;
    } catch {
      // Proceed with local sign-out even if offline or function unavailable
    }
  }

  seededCallbackSession = null;
  clearLocalLoginSession();
  clearAccountVerifiedPhones({ clearStorage: true });
  clearSupervisorPropertyCache();
  if (typeof window !== "undefined") {
    try {
      sessionStorage.removeItem("stayco_has_supervisor");
      sessionStorage.removeItem("stayco_staff_name");
    } catch {
      // ignore storage errors
    }
  }

  if (firebaseAuth) {
    await unregisterNativePushNotifications(firebaseAuth.currentUser?.uid, firestore);
    await signOutNative();
    await signOut(firebaseAuth);
  }

  if (!isNativePlatform() && isMultiDomainRoutingEnabled() && getCurrentAppKey() !== "guest") {
    const fallbackGuestLogoutUrl = `${getConfiguredAppOrigins().guest}/logout?reason=signed_out`;
    window.location.assign(guestLogoutUrl || fallbackGuestLogoutUrl);
    return;
  }

  const targetPath = isPortalOrProtectedPath ? "/login" : "/";
  localNavigate?.(targetPath);
  if (typeof window !== "undefined") {
    window.setTimeout(() => setSigningOut(false), 100);
  } else {
    setSigningOut(false);
  }
}
