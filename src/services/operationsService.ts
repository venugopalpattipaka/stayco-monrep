import { firebaseAuth, firebaseFunctions } from "@/lib/firebase";
import { onAuthStateChanged, type User } from "firebase/auth";
import type { StaffRole, UserRole } from "@/types/firestore";
import type { StaffPermission } from "@/lib/roles";
import { httpsCallable } from "firebase/functions";

export type AdminDirectory = "hosts" | "guests" | "staff";
export type AdminDirectoryRecord = {
  id: string;
  displayName: string;
  email: string;
  status: string;
  role: string;
  propertyCount: number;
};

async function ensureAdminAuth(): Promise<User> {
  if (!firebaseAuth) throw new Error("Authentication is not configured.");
  const auth = firebaseAuth;
  if (auth.currentUser) {
    await auth.currentUser.getIdToken(true);
    return auth.currentUser;
  }
  const user = await new Promise<User>((resolve, reject) => {
    let settled = false;
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (settled) return;
      settled = true;
      unsubscribe();
      if (currentUser) resolve(currentUser);
      else reject(new Error("Your admin session has expired. Please sign in again."));
    });
    window.setTimeout(() => {
      if (settled) return;
      settled = true;
      unsubscribe();
      reject(new Error("Authentication is still loading. Please refresh and try again."));
    }, 5000);
  });
  await user.getIdToken(true);
  return user;
}

async function callAdminOperation<T>(input: T) {
  const user = await ensureAdminAuth();
  const token = await user.getIdToken();
  const response = await fetch(
    `https://asia-south1-${import.meta.env.VITE_FIREBASE_PROJECT_ID}.cloudfunctions.net/adminOperation`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ data: input }),
    },
  );
  const payload = (await response.json().catch(() => ({}))) as {
    result?: { ok: boolean; records?: AdminDirectoryRecord[] };
    error?: { message?: string };
  };
  if (!response.ok || !payload.result)
    throw new Error(payload.error?.message ?? `Admin operation failed (${response.status}).`);
  return payload.result;
}

export async function callAdminWorkspace<T extends Record<string, unknown>>(input: T) {
  const user = await ensureAdminAuth();
  const token = await user.getIdToken();
  const response = await fetch(
    `https://asia-south1-${import.meta.env.VITE_FIREBASE_PROJECT_ID}.cloudfunctions.net/adminWorkspace`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ data: input }),
    },
  );
  const payload = (await response.json().catch(() => ({}))) as {
    result?: Record<string, unknown>;
    error?: { message?: string; status?: string };
  };
  if (!response.ok || !payload.result) {
    throw new Error(payload.error?.message ?? `Admin workspace failed (${response.status}).`);
  }
  return payload.result;
}

export async function adminOperation(input: {
  action:
    | "property_status"
    | "unit_booking_toggle"
    | "unit_inventory_setup"
    | "property_verify"
    | "property_update"
    | "block_inventory"
    | "commission"
    | "role"
    | "owner_application_status"
    | "owner_application_update"
    | "account_status"
    | "property_create"
    | "owner_manual_create"
    | "staff_manual_assign"
    | "reconcile_user_directory"
    | "directory_list"
    | "role_permissions"
    | "backfill_business_ids"
    | "migrate_public_media";
  targetId?: string;
  enabled?: boolean;
  cancellationPolicy?: "flexible" | "moderate" | "strict";
  unitId?: string;
  status?: string;
  note?: string;
  propertyId?: string;
  date?: string;
  commissionPercent?: number;
  role?: UserRole;
  permissions?: StaffPermission[];
  permissionRole?: StaffRole | `custom_${string}`;
  directory?: AdminDirectory;
  email?: string;
  phone?: string;
  title?: string;
  city?: string;
  state?: string;
  ownerId?: string;
  migrationReportId?: string;
  migrationCursor?: number;
  migrationBatchSize?: number;
  basePrice?: number;
  propertyData?: Record<string, unknown>;
  applyPendingChanges?: boolean;
}) {
  return callAdminOperation(input);
}

export async function getAdminDirectory(directory: AdminDirectory) {
  const result = await callAdminOperation({ action: "directory_list", directory });
  return result.records ?? [];
}

export async function setUserRole(uid: string, role: UserRole) {
  if (!firebaseFunctions) throw new Error("Firebase Functions are not configured.");
  await ensureAdminAuth();
  const operation = httpsCallable<{ uid: string; role: UserRole }, { ok: boolean }>(
    firebaseFunctions,
    "setUserRole",
  );
  return (await operation({ uid, role })).data;
}
