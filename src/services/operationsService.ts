import { firebaseAuth, firebaseFunctions } from "@/lib/firebase";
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
  if (!firebaseFunctions) throw new Error("Admin operations need a configured Firebase project.");
  await firebaseAuth?.currentUser?.getIdToken(true);
  const operation = httpsCallable<typeof input, { ok: boolean }>(
    firebaseFunctions,
    "adminOperation",
  );
  return (await operation(input)).data;
}

export async function getAdminDirectory(directory: AdminDirectory) {
  if (!firebaseFunctions) throw new Error("Admin operations need a configured Firebase project.");
  await firebaseAuth?.currentUser?.getIdToken(true);
  const operation = httpsCallable<
    { action: "directory_list"; directory: AdminDirectory },
    { ok: boolean; records: AdminDirectoryRecord[] }
  >(firebaseFunctions, "adminOperation");
  return (await operation({ action: "directory_list", directory })).data.records;
}

export async function setUserRole(uid: string, role: UserRole) {
  if (!firebaseFunctions) throw new Error("Firebase Functions are not configured.");
  await firebaseAuth?.currentUser?.getIdToken(true);
  const operation = httpsCallable<{ uid: string; role: UserRole }, { ok: boolean }>(
    firebaseFunctions,
    "setUserRole",
  );
  return (await operation({ uid, role })).data;
}
