import { httpsCallable } from "firebase/functions";
import {
  collection,
  getDocs,
  query,
  where,
  orderBy,
  limit,
} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { firebaseFunctions, firestore } from "@/lib/firebase";
import type {
  BookingApprovalAction,
  BookingApprovalRequestDocument,
  BookingProposedChanges,
  PropertyPermission,
  PropertyStaffDocument,
  StaffInvitationDocument,
} from "@/types/propertyStaff";

function getFunctions() {
  if (!firebaseFunctions) throw new Error("Firebase Functions not initialized");
  return firebaseFunctions;
}

function getDb() {
  if (!firestore) throw new Error("Firestore not initialized");
  return firestore;
}

export async function inviteStaff(params: {
  propertyId: string;
  name?: string;
  phone: string;
  email?: string;
  permissions?: PropertyPermission[];
}): Promise<{
  invitationId: string;
  rawToken: string;
  inviteUrl: string;
  expiresAt: string;
  propertyName: string;
  emailDelivered?: boolean;
  whatsappDelivered?: boolean;
}> {
  const fn = httpsCallable<typeof params, any>(getFunctions(), "invitePropertyStaff");
  const res = await fn(params);
  return res.data;
}

export async function getInvitationDetails(params: {
  invitationId: string;
  token: string;
}): Promise<{
  invitationId: string;
  propertyId: string;
  propertyName?: string;
  inviteeName: string;
  maskedPhone: string;
  role: string;
  permissions: PropertyPermission[];
  expiresAt: string;
}> {
  const fn = httpsCallable<typeof params, any>(getFunctions(), "getStaffInvitationDetails");
  const res = await fn(params);
  return res.data;
}

export async function acceptInvitation(params: {
  invitationId: string;
  token: string;
}): Promise<{
  success: boolean;
  propertyId: string;
  propertyName?: string;
  assignmentId: string;
}> {
  const fn = httpsCallable<typeof params, any>(getFunctions(), "acceptPropertyStaffInvitation");
  const res = await fn(params);
  clearSupervisorPropertyCache();
  return res.data;
}

export async function updateStaffStatus(params: {
  propertyId: string;
  userId: string;
  status: "active" | "suspended" | "deactivated" | "revoked" | "deleted";
  reason?: string;
}): Promise<{ success: boolean; assignmentId: string; status: string }> {
  const fn = httpsCallable<typeof params, any>(getFunctions(), "updatePropertyStaffStatus");
  const res = await fn(params);
  clearSupervisorPropertyCache();
  return res.data;
}

export async function updateStaffPermissions(params: {
  propertyId: string;
  userId: string;
  permissions: PropertyPermission[];
}): Promise<{ success: boolean; assignmentId: string; permissions: PropertyPermission[] }> {
  const fn = httpsCallable<typeof params, any>(getFunctions(), "updatePropertyStaffPermissions");
  const res = await fn(params);
  return res.data;
}

export async function getOwnerStaffMembers(): Promise<{
  staff: PropertyStaffDocument[];
  properties: Array<{ id: string; title: string }>;
}> {
  const fn = httpsCallable<void, any>(getFunctions(), "getOwnerStaffMembers");
  const res = await fn();
  return res.data;
}

export async function submitApprovalRequest(params: {
  propertyId: string;
  action: BookingApprovalAction;
  proposedChanges: BookingProposedChanges;
  reason: string;
  bookingId?: string;
  bookingReference?: string;
}): Promise<{ requestId: string; status: string }> {
  const fn = httpsCallable<typeof params, any>(getFunctions(), "submitBookingApprovalRequest");
  const res = await fn(params);
  return res.data;
}

export async function reviewApprovalRequest(params: {
  requestId: string;
  decision: "APPROVE" | "REJECT";
  reviewReason?: string;
}): Promise<{ success: boolean; status: string; executionResult?: any }> {
  const fn = httpsCallable<typeof params, any>(getFunctions(), "reviewBookingApprovalRequest");
  const res = await fn(params);
  return res.data;
}

export async function recordCheckIn(params: {
  bookingId: string;
}): Promise<{ success: boolean; bookingId: string; checkedIn: boolean; alreadyCheckedIn?: boolean }> {
  const fn = httpsCallable<typeof params, any>(getFunctions(), "recordSupervisorCheckIn");
  const res = await fn(params);
  return res.data;
}

export async function recordCheckOut(params: {
  bookingId: string;
}): Promise<{ success: boolean; bookingId: string; checkedOut: boolean; alreadyCheckedOut?: boolean }> {
  const fn = httpsCallable<typeof params, any>(getFunctions(), "recordSupervisorCheckOut");
  const res = await fn(params);
  return res.data;
}

export type SupervisorAssignedPropertiesResult = {
  properties: Array<{
    id: string;
    title: string;
    location: string;
    images: string[];
    units?: any[];
  }>;
  assignments: PropertyStaffDocument[];
};

const SUPERVISOR_PROPS_CACHE_TTL_MS = 45_000;
let cachedAssignedProps: {
  uid: string;
  expiresAtMs: number;
  data: SupervisorAssignedPropertiesResult;
} | null = null;
let inFlightAssignedProps: {
  uid: string;
  promise: Promise<SupervisorAssignedPropertiesResult>;
} | null = null;

export function clearSupervisorPropertyCache() {
  cachedAssignedProps = null;
  inFlightAssignedProps = null;
}

export async function getSupervisorAssignedProperties(
  options?: { forceRefresh?: boolean },
): Promise<SupervisorAssignedPropertiesResult> {
  const fns = getFunctions();
  let uid = "anonymous";
  try {
    if (fns?.app) {
      uid = getAuth(fns.app).currentUser?.uid ?? "anonymous";
    }
  } catch {
    uid = "anonymous";
  }
  const now = Date.now();
  if (
    !options?.forceRefresh &&
    cachedAssignedProps &&
    cachedAssignedProps.uid === uid &&
    cachedAssignedProps.expiresAtMs > now
  ) {
    return cachedAssignedProps.data;
  }
  if (!options?.forceRefresh && inFlightAssignedProps && inFlightAssignedProps.uid === uid) {
    return inFlightAssignedProps.promise;
  }

  const fn = httpsCallable<unknown, any>(fns, "getSupervisorAssignedProperties");
  const promise = fn({})
    .then((res) => {
      const data = res.data as SupervisorAssignedPropertiesResult;
      cachedAssignedProps = {
        uid,
        expiresAtMs: Date.now() + SUPERVISOR_PROPS_CACHE_TTL_MS,
        data,
      };
      return data;
    })
    .finally(() => {
      if (inFlightAssignedProps?.uid === uid) {
        inFlightAssignedProps = null;
      }
    });

  inFlightAssignedProps = { uid, promise };
  return promise;
}

export async function getSupervisorBookings(propertyId: string): Promise<{
  bookings: Array<{
    id: string;
    bookingReference: string;
    propertyId: string;
    status: string;
    checkIn: string;
    checkOut: string;
    guestDetails: { fullName: string; phone: string; email: string };
    checkedIn: boolean;
    checkedOut: boolean;
    totalAmount: number;
    paymentStatus: string;
    createdAt: string;
  }>;
}> {
  const fn = httpsCallable<{ propertyId: string }, any>(getFunctions(), "getSupervisorBookings");
  const res = await fn({ propertyId });
  return res.data;
}

export async function getPropertyStaffList(propertyId: string): Promise<{
  activeStaff: PropertyStaffDocument[];
  pendingInvitations: StaffInvitationDocument[];
}> {
  try {
    const db = getDb();
    const staffQuery = query(
      collection(db, "propertyStaff"),
      where("propertyId", "==", propertyId),
    );
    const invQuery = query(
      collection(db, "staffInvitations"),
      where("propertyId", "==", propertyId),
      where("status", "==", "pending"),
    );

    const [staffSnap, invSnap] = await Promise.all([getDocs(staffQuery), getDocs(invQuery)]);

    const activeStaff = staffSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    })) as PropertyStaffDocument[];

    const pendingInvitations = invSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    })) as StaffInvitationDocument[];

    return { activeStaff, pendingInvitations };
  } catch {
    return { activeStaff: [], pendingInvitations: [] };
  }
}

export async function getOwnerApprovalRequests(propertyId?: string): Promise<BookingApprovalRequestDocument[]> {
  try {
    const fn = httpsCallable<{ propertyId?: string }, BookingApprovalRequestDocument[]>(
      getFunctions(),
      "getOwnerApprovalRequests",
    );
    const res = await fn({ propertyId });
    return res.data;
  } catch (callableErr) {
    console.warn("Callable getOwnerApprovalRequests error, falling back to direct Firestore query:", callableErr);
    try {
      const db = getDb();
      const col = collection(db, "bookingApprovalRequests");
      let q = propertyId
        ? query(col, where("propertyId", "==", propertyId), orderBy("createdAt", "desc"), limit(50))
        : query(col, orderBy("createdAt", "desc"), limit(50));

      const snap = await getDocs(q);
      return snap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      })) as BookingApprovalRequestDocument[];
    } catch {
      return [];
    }
  }
}
