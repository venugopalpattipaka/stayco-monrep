import { firebaseAuth, firestore, isFirebaseConfigured } from "@/lib/firebase";
import { completeGoogleRedirectSignIn } from "@/services/authService";
import {
  consumeVerifiedCallbackSession,
  isHandoffCallbackAwaitingExchange,
} from "@/services/sessionService";
import { setSigningOut } from "@/lib/signOutState";
import {
  browserLocalPersistence,
  onIdTokenChanged,
  setPersistence,
  signOut,
  type Unsubscribe,
  type User,
} from "firebase/auth";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { UserRole } from "@/types/firestore";
import {
  isCustomStaffRole,
  isStaffRole,
  permissions as defaultPermissions,
  staffRoles,
  type StaffPermission,
} from "@/lib/roles";
import { authorizedAppsForRoles, type AppKey } from "@/lib/domainConfig";
import { isNativePlatform } from "@/platform";
import { App as CapacitorApp } from "@capacitor/app";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  Timestamp,
  where,
} from "firebase/firestore";

type AuthState = {
  user: User | null;
  role: UserRole | null;
  roles: UserRole[];
  permissions: StaffPermission[];
  authorizedApps: AppKey[];
  profileComplete: boolean;
  refreshProfileCompletion: () => Promise<void>;
  isLoading: boolean;
  isConfigured: boolean;
};
type AuthStateData = Omit<AuthState, "refreshProfileCompletion">;
const AuthContext = createContext<AuthState>({
  user: null,
  role: null,
  roles: [],
  permissions: [],
  authorizedApps: ["guest"],
  profileComplete: true,
  refreshProfileCompletion: async () => undefined,
  isLoading: true,
  isConfigured: isFirebaseConfigured,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthStateData>({
    user: null,
    role: null,
    roles: [],
    permissions: [],
    authorizedApps: ["guest"],
    profileComplete: true,
    isLoading: true,
    isConfigured: isFirebaseConfigured,
  });
  const refreshProfileCompletion = async () => {
    const user = firebaseAuth?.currentUser;
    if (!user || !firestore) return;
    const profile = await getDoc(doc(firestore, "users", user.uid)).catch(() => null);
    setState((current) => ({
      ...current,
      profileComplete: profile?.data()?.profileComplete !== false,
    }));
  };
  useEffect(() => {
    if (!firebaseAuth) {
      setState({
        user: null,
        role: null,
        roles: [],
        permissions: [],
        authorizedApps: ["guest"],
        profileComplete: true,
        isLoading: false,
        isConfigured: false,
      });
      return;
    }
    const auth = firebaseAuth;
    let disposed = false;
    let authEventSeq = 0;
    let lastRevocationCheckMs = 0;
    let unsubscribe: Unsubscribe = () => undefined;

    const checkRevocationOnFocus = () => {
      const currentUser = auth.currentUser;
      if (!currentUser || Date.now() - lastRevocationCheckMs < 60_000) return;
      lastRevocationCheckMs = Date.now();
      void currentUser.getIdTokenResult(true).catch(() => {
        void signOut(auth).catch(() => undefined);
      });
    };

    let appStateHandle: { remove: () => Promise<void> } | null = null;
    if (typeof window !== "undefined") {
      window.addEventListener("focus", checkRevocationOnFocus);
    }
    if (isNativePlatform()) {
      void CapacitorApp.addListener("appStateChange", ({ isActive }) => {
        if (isActive && !disposed) {
          checkRevocationOnFocus();
        }
      })
        .then((handle) => {
          if (disposed) void handle.remove();
          else appStateHandle = handle;
        })
        .catch(() => undefined);
    }

    const hasPendingOAuthRedirect = (() => {
      if (typeof window === "undefined") return false;
      try {
        if (sessionStorage.getItem("stayco_oauth_redirect_pending") === "1") {
          sessionStorage.removeItem("stayco_oauth_redirect_pending");
          return true;
        }
      } catch {
        // ignore storage errors
      }
      return false;
    })();

    void setPersistence(auth, browserLocalPersistence)
      .then(() =>
        hasPendingOAuthRedirect ? completeGoogleRedirectSignIn().catch(() => null) : null,
      )
      .finally(() => {
        if (disposed) return;
        unsubscribe = onIdTokenChanged(auth, async (user) => {
          const eventSeq = ++authEventSeq;
          const isLogoutPath =
            typeof window !== "undefined" && window.location.pathname === "/logout";
          if (isHandoffCallbackAwaitingExchange()) {
            return;
          }
          if (!user || isLogoutPath) {
            if (user && isLogoutPath) {
              void signOut(auth).catch(() => undefined);
            }
            if (disposed || eventSeq !== authEventSeq) return;
            setState({
              user: null,
              role: null,
              roles: [],
              permissions: [],
              authorizedApps: ["guest"],
              profileComplete: true,
              isLoading: false,
              isConfigured: true,
            });
            return;
          }

          // Release loading gate immediately after cross-domain exchangeAuthHandoff while verifying live Firestore status below
          setSigningOut(false);
          const seededSession = consumeVerifiedCallbackSession(user.uid);
          if (seededSession) {
            setState({
              user,
              roles: seededSession.roles,
              role: seededSession.role,
              permissions: seededSession.permissions,
              authorizedApps: seededSession.authorizedApps,
              profileComplete: seededSession.profileComplete,
              isLoading: false,
              isConfigured: true,
            });
          }

          const cachedClaims = await user.getIdTokenResult(false).catch(() => null);
          if (disposed || eventSeq !== authEventSeq) return;
          // Only force network token refresh if restoring a stale session (> 5 minutes old)
          const isFreshToken =
            cachedClaims && Date.now() - Date.parse(cachedClaims.issuedAtTime) < 300_000;
          const claims =
            isFreshToken || !cachedClaims
              ? cachedClaims
              : await user.getIdTokenResult(true).catch(() => cachedClaims);
          if (disposed || eventSeq !== authEventSeq) return;

          const claimedRoles = Array.isArray(claims?.claims.roles)
            ? claims!.claims.roles
            : [claims?.claims.role];
          const roles = claimedRoles.filter(
            (role): role is UserRole =>
              role === "guest" ||
              role === "owner" ||
              role === "supervisor" ||
              (typeof role === "string" &&
                (staffRoles.includes(role as never) || isCustomStaffRole(role))),
          );
          const staffRole = roles.find(isStaffRole);

          if (!seededSession && staffRole) {
            const optimisticPermissions: StaffPermission[] = staffRoles.includes(
              staffRole as (typeof staffRoles)[number],
            )
              ? [...defaultPermissions[staffRole as (typeof staffRoles)[number]]]
              : [];
            const optimisticApps = authorizedAppsForRoles(roles, optimisticPermissions);
            setState((current) => ({
              ...current,
              user,
              roles,
              role: staffRole,
              permissions: optimisticPermissions,
              authorizedApps: optimisticApps,
              profileComplete: true,
              isLoading: false,
              isConfigured: true,
            }));
          }

          // Fetch user profile, staff role definitions, and active property staff assignments in parallel
          const [profile, definition, staffSnapshot] = await Promise.all([
            firestore
              ? getDoc(doc(firestore, "users", user.uid)).catch(() => null)
              : Promise.resolve(null),
            staffRole && firestore
              ? getDoc(doc(firestore, "roleDefinitions", staffRole)).catch(() => null)
              : Promise.resolve(null),
            firestore
              ? getDocs(
                  query(
                    collection(firestore, "propertyStaff"),
                    where("userId", "==", user.uid),
                    where("status", "==", "active"),
                    limit(1),
                  ),
                ).catch(() => null)
              : Promise.resolve(null),
          ]);
          if (disposed || eventSeq !== authEventSeq) return;

          const profileData = profile?.data();
          const profileStatus = String(profileData?.status ?? "active");
          const sessionRevokedAt = profileData?.sessionRevokedAt;
          const tokenAuthTimeMs = claims?.authTime ? Date.parse(claims.authTime) : 0;
          const revokedAtMs =
            sessionRevokedAt instanceof Timestamp ? sessionRevokedAt.toMillis() : 0;

          if (
            profileStatus === "suspended" ||
            profileStatus === "disabled" ||
            (revokedAtMs > 0 && tokenAuthTimeMs > 0 && revokedAtMs > tokenAuthTimeMs + 1000)
          ) {
            await signOut(auth).catch(() => undefined);
            return;
          }

          let configuredPermissions: StaffPermission[] =
            staffRole && staffRoles.includes(staffRole as (typeof staffRoles)[number])
              ? [...defaultPermissions[staffRole as (typeof staffRoles)[number]]]
              : [];

          const savedPermissions = definition?.data()?.permissions;
          if (Array.isArray(savedPermissions)) {
            configuredPermissions = savedPermissions.filter(
              (permission): permission is StaffPermission =>
                typeof permission === "string" &&
                (defaultPermissions.super_admin as readonly string[]).includes(permission),
            );
          }

          const profileRole = profileData?.role as UserRole | undefined;
          const profileRoles = Array.isArray(profileData?.roles)
            ? (profileData!.roles as UserRole[])
            : [];
          const safeProfileRoles = [profileRole, ...profileRoles].filter(
            (r): r is UserRole => r === "guest" || r === "owner",
          );

          const hasStaffAssignment = Boolean(staffSnapshot && !staffSnapshot.empty);
          const supervisorRoles: UserRole[] = hasStaffAssignment ? ["supervisor"] : [];

          // Staff roles must come exclusively from verified Firebase Custom Claims, never Firestore profile docs.
          const allRawRoles = [...roles, ...safeProfileRoles, ...supervisorRoles].filter(
            Boolean,
          ) as UserRole[];
          const resolvedRoles = Array.from(new Set(allRawRoles)).filter(
            (r): r is UserRole =>
              r === "guest" ||
              r === "owner" ||
              r === "supervisor" ||
              (typeof r === "string" && (staffRoles.includes(r as never) || isCustomStaffRole(r))),
          );
          const activeRoles = resolvedRoles.length ? resolvedRoles : (["guest"] as UserRole[]);
          const activeRole =
            activeRoles.find(isStaffRole) ??
            activeRoles.find((r) => r === "owner") ??
            activeRoles.find((r) => r === "supervisor") ??
            activeRoles[0] ??
            "guest";
          const authorizedApps = authorizedAppsForRoles(activeRoles, configuredPermissions);

          const nextProfileComplete = profile?.data()?.profileComplete !== false;
          setState((current) => {
            if (
              current.user?.uid === user.uid &&
              current.role === activeRole &&
              current.profileComplete === nextProfileComplete &&
              !current.isLoading &&
              current.roles.length === activeRoles.length &&
              current.roles.every((r, i) => r === activeRoles[i]) &&
              current.authorizedApps.length === authorizedApps.length &&
              current.authorizedApps.every((a, i) => a === authorizedApps[i]) &&
              current.permissions.length === configuredPermissions.length &&
              current.permissions.every((p, i) => p === configuredPermissions[i])
            ) {
              return current;
            }
            return {
              user,
              roles: activeRoles,
              role: activeRole,
              permissions: configuredPermissions,
              authorizedApps,
              // Older accounts predate onboarding; only explicitly incomplete profiles are gated.
              profileComplete: nextProfileComplete,
              isLoading: false,
              isConfigured: true,
            };
          });
        });
      });
    return () => {
      disposed = true;
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", checkRevocationOnFocus);
      }
      if (appStateHandle) {
        void appStateHandle.remove().catch(() => undefined);
      }
      unsubscribe();
    };
  }, []);
  return (
    <AuthContext.Provider value={{ ...state, refreshProfileCompletion }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
