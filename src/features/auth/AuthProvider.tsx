import { firebaseAuth, firestore, isFirebaseConfigured } from "@/lib/firebase";
import {
  browserLocalPersistence,
  onIdTokenChanged,
  setPersistence,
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
import { collection, doc, getDoc, getDocs, limit, query, where } from "firebase/firestore";

type AuthState = {
  user: User | null;
  role: UserRole | null;
  roles: UserRole[];
  permissions: StaffPermission[];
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
        profileComplete: true,
        isLoading: false,
        isConfigured: false,
      });
      return;
    }
    const auth = firebaseAuth;
    let disposed = false;
    let authEventSeq = 0;
    let unsubscribe: Unsubscribe = () => undefined;
    void setPersistence(auth, browserLocalPersistence).finally(() => {
      if (disposed) return;
      unsubscribe = onIdTokenChanged(auth, async (user) => {
        const eventSeq = ++authEventSeq;
        if (!user) {
          if (disposed || eventSeq !== authEventSeq) return;
          setState({
            user: null,
            role: null,
            roles: [],
            permissions: [],
            profileComplete: true,
            isLoading: false,
            isConfigured: true,
          });
          return;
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

        // Fetch user profile, staff role definitions, and active property staff assignments in parallel
        const [profile, definition, staffSnapshot] = await Promise.all([
          firestore ? getDoc(doc(firestore, "users", user.uid)).catch(() => null) : Promise.resolve(null),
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

        const profileData = profile?.data();
        const profileRole = profileData?.role as UserRole | undefined;
        const profileRoles = Array.isArray(profileData?.roles)
          ? (profileData!.roles as UserRole[])
          : [];

        const hasStaffAssignment = Boolean(staffSnapshot && !staffSnapshot.empty);
        const supervisorRoles: UserRole[] = hasStaffAssignment ? ["supervisor"] : [];

        const allRawRoles = [...roles, profileRole, ...profileRoles, ...supervisorRoles].filter(Boolean) as UserRole[];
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

        setState({
          user,
          roles: activeRoles,
          role: activeRole,
          permissions: configuredPermissions,
          // Older accounts predate onboarding; only explicitly incomplete profiles are gated.
          profileComplete: profile?.data()?.profileComplete !== false,
          isLoading: false,
          isConfigured: true,
        });
      });
    });
    return () => {
      disposed = true;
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
