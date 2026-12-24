import type { UserRole } from "@/types/firestore";

export type CachedProfileDetails = {
  guestRecordId?: string;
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

export function seedLocalLoginSession(session: Omit<LocalLoginSession, "seededAtMs">): void {
  latestLoginSession = {
    ...session,
    seededAtMs: Date.now(),
  };
}

export function peekLocalLoginSession(uid?: string): LocalLoginSession | null {
  if (!latestLoginSession) return null;
  if (Date.now() - latestLoginSession.seededAtMs > 15_000) {
    latestLoginSession = null;
    return null;
  }
  if (uid && latestLoginSession.uid !== uid) return null;
  return latestLoginSession;
}

export function consumeLocalLoginSession(uid: string): LocalLoginSession | null {
  const match = peekLocalLoginSession(uid);
  if (!match) return null;
  latestLoginSession = null;
  return match;
}

export function clearLocalLoginSession(): void {
  latestLoginSession = null;
}
