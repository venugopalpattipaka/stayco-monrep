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
import { doc, getDoc } from "firebase/firestore";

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
    let unsubscribe: Unsubscribe = () => undefined;
    void setPersistence(auth, browserLocalPersistence).finally(() => {
      unsubscribe = onIdTokenChanged(auth, async (user) => {
        const claims = user
          ? // Claims change server-side. Refresh once when the app restores a session
            // so newly assigned staff access is available without a manual re-login.
            await user.getIdTokenResult(true).catch(() => null)
          : null;
        const claimedRoles = Array.isArray(claims?.claims.roles)
          ? claims!.claims.roles
          : [claims?.claims.role];
        const roles = claimedRoles.filter(
          (role): role is UserRole =>
            role === "guest" ||
            role === "owner" ||
            (typeof role === "string" &&
              (staffRoles.includes(role as never) || isCustomStaffRole(role))),
        );
        const staffRole = roles.find(isStaffRole);
        const profile =
          user && firestore
            ? await getDoc(doc(firestore, "users", user.uid)).catch(() => null)
            : null;
        let configuredPermissions: StaffPermission[] =
          staffRole && staffRoles.includes(staffRole as (typeof staffRoles)[number])
            ? [...defaultPermissions[staffRole as (typeof staffRoles)[number]]]
            : [];
        if (staffRole && firestore) {
          const definition = await getDoc(doc(firestore, "roleDefinitions", staffRole)).catch(
            () => null,
          );
          const savedPermissions = definition?.data()?.permissions;
          if (Array.isArray(savedPermissions)) {
            configuredPermissions = savedPermissions.filter(
              (permission): permission is StaffPermission =>
                typeof permission === "string" &&
                (defaultPermissions.super_admin as readonly string[]).includes(permission),
            );
          }
        }
        setState({
          user,
          roles: roles.length ? roles : ["guest"],
          role: roles[0] ?? "guest",
          permissions: configuredPermissions,
          // Older accounts predate onboarding; only explicitly incomplete profiles are gated.
          profileComplete: profile?.data()?.profileComplete !== false,
          isLoading: false,
          isConfigured: true,
        });
      });
    });
    return () => unsubscribe();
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
