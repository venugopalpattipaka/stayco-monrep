import type { UserRole } from "@/types/firestore";

export type CachedProfileDetails = {
  guestRecordId?: string;
  hostRecordId?: string;
  ownerRecordId?: string;
  staffRecordId?: string;
  role?: string;
  displayName?: string;
  dateOfBirth?: string;
  mobileNumber?: string;
  alternateMobileNumber?: string;
  preferredContactMethod?: "email" | "mobile" | "alternative_mobile";
  interests?: string[];
  verifiedPhones?: string[];
  profileComplete?: boolean;
};

export type LocalLoginSession = {
  uid: string;
  roles?: UserRole[];
  profileComplete: boolean;
  isNewUser: boolean;
  verifiedPhones?: string[];
  profileData?: CachedProfileDetails;
  seededAtMs: number;
};

let latestLoginSession: LocalLoginSession | null = null;
let latestLoginSessionConsumed = false;

const PROFILE_WELCOME_PREFIX = "stayco:profile-welcome:";

export function clearProfileWelcomeDismissal(uid?: string): void {
  if (typeof window === "undefined") return;
  for (const storage of [window.sessionStorage, window.localStorage]) {
    try {
      if (uid) {
        storage.removeItem(`${PROFILE_WELCOME_PREFIX}${uid}`);
        continue;
      }
      for (let i = storage.length - 1; i >= 0; i--) {
        const key = storage.key(i);
        if (key && key.startsWith(PROFILE_WELCOME_PREFIX)) {
          storage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }
}

export function seedLocalLoginSession(session: Omit<LocalLoginSession, "seededAtMs">): void {
  clearProfileWelcomeDismissal(session.uid);
  latestLoginSession = {
    ...session,
    seededAtMs: Date.now(),
  };
  latestLoginSessionConsumed = false;
}

export function peekLocalLoginSession(uid?: string): LocalLoginSession | null {
  if (!latestLoginSession) return null;
  if (Date.now() - latestLoginSession.seededAtMs > 15_000) {
    latestLoginSession = null;
    latestLoginSessionConsumed = false;
    return null;
  }
  if (uid && latestLoginSession.uid !== uid) return null;
  return latestLoginSession;
}

export function consumeLocalLoginSession(uid: string): LocalLoginSession | null {
  if (latestLoginSessionConsumed) return null;
  const match = peekLocalLoginSession(uid);
  if (!match) return null;
  latestLoginSessionConsumed = true;
  return match;
}

export function clearLocalLoginSession(): void {
  clearProfileWelcomeDismissal();
  latestLoginSession = null;
  latestLoginSessionConsumed = false;
}
