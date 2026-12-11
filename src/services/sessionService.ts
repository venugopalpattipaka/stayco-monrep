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
import type { StaffPermission } from "@/lib/roles";
import type { UserRole } from "@/types/firestore";
import { signInWithCustomToken, signOut } from "firebase/auth";
import { httpsCallable } from "firebase/functions";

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
  profileComplete: boolean;
  sessionRevokedAtMs: number | null;
};

export async function resolveServerAuthorizedSession(params?: {
  requestedApp?: AppKey | null;
  redirectPath?: string | null;
}): Promise<AuthorizedSessionResponse | null> {
  if (!firebaseFunctions || !firebaseAuth?.currentUser) return null;
  const callable = httpsCallable<
    { requestedApp?: AppKey | null; redirectPath?: string | null },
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

export async function exchangeCrossDomainHandoff(handoff: string): Promise<{
  redirectPath: string;
  targetApp: AppKey;
  role: UserRole;
  roles: UserRole[];
}> {
  if (!firebaseFunctions || !firebaseAuth) {
    throw new Error("Authentication service is not configured.");
  }
  const callable = httpsCallable<
    { handoff: string },
    {
      customToken: string;
      redirectPath: string;
      targetApp: AppKey;
      role: UserRole;
      roles: UserRole[];
    }
  >(firebaseFunctions, "exchangeAuthHandoff");
  const result = await callable({ handoff });
  await signInWithCustomToken(firebaseAuth, result.data.customToken);
  return {
    redirectPath: sanitizeRedirectPath(result.data.redirectPath) || "/",
    targetApp: result.data.targetApp,
    role: result.data.role,
    roles: result.data.roles,
  };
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

  if (
    !isNativePlatform() &&
    isMultiDomainRoutingEnabled() &&
    getCurrentAppKey() !== "guest" &&
    guestLogoutUrl
  ) {
    window.location.assign(guestLogoutUrl);
    return;
  }

  localNavigate?.("/");
}
