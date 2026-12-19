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
  cachedApprovalRequests.clear();
  return res.data;
}

export async function reviewApprovalRequest(params: {
  requestId: string;
  decision: "APPROVE" | "REJECT";
  reviewReason?: string;
}): Promise<{ success: boolean; status: string; executionResult?: any }> {
  const fn = httpsCallable<typeof params, any>(getFunctions(), "reviewBookingApprovalRequest");
  const res = await fn(params);
  cachedApprovalRequests.clear();
  return res.data;
}

export async function recordCheckIn(params: {
  bookingId: string;
}): Promise<{ success: boolean; bookingId: string; checkedIn: boolean; alreadyCheckedIn?: boolean }> {
  const fn = httpsCallable<typeof params, any>(getFunctions(), "recordSupervisorCheckIn");
  const res = await fn(params);
  clearSupervisorPropertyCache();
  return res.data;
}

export async function recordCheckOut(params: {
  bookingId: string;
}): Promise<{ success: boolean; bookingId: string; checkedOut: boolean; alreadyCheckedOut?: boolean }> {
  const fn = httpsCallable<typeof params, any>(getFunctions(), "recordSupervisorCheckOut");
  const res = await fn(params);
  clearSupervisorPropertyCache();
  return res.data;
}

export type SupervisorAssignedPropertiesResult = {
  properties: Array<{
    id: string;
    title: string;
    location: string;
    images: string[];
    units?: any[];
    guests?: number;
    bedrooms?: number;
    bathrooms?: number;
  }>;
  assignments: PropertyStaffDocument[];
  bookings?: SupervisorBookingsResponse["bookings"];
  approvalRequests?: BookingApprovalRequestDocument[];
};

const SUPERVISOR_PROPS_CACHE_TTL_MS = 45_000;
const SUPERVISOR_BOOKINGS_CACHE_TTL_MS = 20_000;
let cachedAssignedProps: {
  uid: string;
  expiresAtMs: number;
  data: SupervisorAssignedPropertiesResult;
} | null = null;
let inFlightAssignedProps: {
  uid: string;
  promise: Promise<SupervisorAssignedPropertiesResult>;
} | null = null;

type SupervisorBookingsResponse = {
  bookings: Array<{
    id: string;
    bookingReference: string;
    propertyId: string;
    unitId?: string | null;
    unitName?: string | null;
    unitSelections?: any[] | null;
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
};

const cachedSupervisorBookings = new Map<string, { expiresAtMs: number; data: SupervisorBookingsResponse }>();
const inFlightSupervisorBookings = new Map<string, Promise<SupervisorBookingsResponse>>();

function readSupervisorPropsSession(uid: string): SupervisorAssignedPropertiesResult | null {
  if (typeof window === "undefined" || uid === "anonymous") return null;
  try {
    const raw = sessionStorage.getItem(`stayco_sup_props_${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { expiresAtMs?: number; data?: SupervisorAssignedPropertiesResult };
    if (parsed && typeof parsed.expiresAtMs === "number" && parsed.expiresAtMs > Date.now() && parsed.data) {
      return parsed.data;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeSupervisorPropsSession(uid: string, data: SupervisorAssignedPropertiesResult) {
  if (typeof window === "undefined" || uid === "anonymous") return;
  try {
    sessionStorage.setItem(
      `stayco_sup_props_${uid}`,
      JSON.stringify({ expiresAtMs: Date.now() + SUPERVISOR_PROPS_CACHE_TTL_MS, data }),
    );
  } catch {
    // ignore storage errors
  }
}

export function clearSupervisorPropertyCache() {
  cachedAssignedProps = null;
  inFlightAssignedProps = null;
  cachedSupervisorBookings.clear();
  inFlightSupervisorBookings.clear();
  cachedApprovalRequests.clear();
  inFlightApprovalRequests.clear();
  if (typeof window !== "undefined") {
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const key = sessionStorage.key(i);
        if (key && key.startsWith("stayco_sup_props_")) {
          sessionStorage.removeItem(key);
        }
      }
    } catch {
      // ignore
    }
  }
}

export function hasCachedSupervisorAccess(uid: string | undefined | null): boolean {
  if (!uid) return false;
  if (cachedAssignedProps && cachedAssignedProps.uid === uid && cachedAssignedProps.expiresAtMs > Date.now()) {
    return Boolean(
      cachedAssignedProps.data.properties?.length || cachedAssignedProps.data.assignments?.length,
    );
  }
  const sessionData = readSupervisorPropsSession(uid);
  if (sessionData && (sessionData.properties?.length || sessionData.assignments?.length)) {
    cachedAssignedProps = {
      uid,
      expiresAtMs: Date.now() + SUPERVISOR_PROPS_CACHE_TTL_MS,
      data: sessionData,
    };
    return true;
  }
  return false;
}

export async function getSupervisorAssignedProperties(
  options?: { forceRefresh?: boolean; includeDashboardData?: boolean },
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
  const cachedHasDashboardData =
    !options?.includeDashboardData || Boolean(cachedAssignedProps?.data.bookings);
  if (
    !options?.forceRefresh &&
    cachedAssignedProps &&
    cachedAssignedProps.uid === uid &&
    cachedAssignedProps.expiresAtMs > now &&
    cachedHasDashboardData
  ) {
    return cachedAssignedProps.data;
  }
  if (!options?.forceRefresh && !options?.includeDashboardData) {
    const sessionData = readSupervisorPropsSession(uid);
    if (sessionData) {
      cachedAssignedProps = {
        uid,
        expiresAtMs: now + SUPERVISOR_PROPS_CACHE_TTL_MS,
        data: sessionData,
      };
      return sessionData;
    }
  }
  if (!options?.forceRefresh && inFlightAssignedProps && inFlightAssignedProps.uid === uid) {
    return inFlightAssignedProps.promise;
  }

  const fn = httpsCallable<{ includeDashboardData?: boolean }, any>(
    fns,
    "getSupervisorAssignedProperties",
  );
  const promise = fn(options?.includeDashboardData ? { includeDashboardData: true } : {})
    .then((res) => {
      const data = res.data as SupervisorAssignedPropertiesResult;
      cachedAssignedProps = {
        uid,
        expiresAtMs: Date.now() + SUPERVISOR_PROPS_CACHE_TTL_MS,
        data,
      };
      writeSupervisorPropsSession(uid, {
        properties: data.properties,
        assignments: data.assignments,
      });

      if (Array.isArray(data.bookings)) {
        const grouped = new Map<string, SupervisorBookingsResponse["bookings"]>();
        for (const prop of data.properties || []) {
          grouped.set(prop.id, []);
        }
        for (const booking of data.bookings) {
          const list = grouped.get(booking.propertyId);
          if (list) list.push(booking);
          else grouped.set(booking.propertyId, [booking]);
        }
        const bookingExpires = Date.now() + SUPERVISOR_BOOKINGS_CACHE_TTL_MS;
        for (const [pid, rows] of grouped.entries()) {
          cachedSupervisorBookings.set(pid, {
            expiresAtMs: bookingExpires,
            data: { bookings: rows },
          });
        }
      }

      if (Array.isArray(data.approvalRequests)) {
        cachedApprovalRequests.set("__all__", {
          expiresAtMs: Date.now() + 20_000,
          data: data.approvalRequests,
        });
      }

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

export async function getSupervisorBookings(
  propertyId: string,
  options?: { forceRefresh?: boolean },
): Promise<SupervisorBookingsResponse> {
  const cached = cachedSupervisorBookings.get(propertyId);
  if (!options?.forceRefresh && cached && cached.expiresAtMs > Date.now()) {
    return cached.data;
  }
  const inflight = !options?.forceRefresh ? inFlightSupervisorBookings.get(propertyId) : undefined;
  if (inflight) return inflight;

  const fn = httpsCallable<{ propertyId: string }, any>(getFunctions(), "getSupervisorBookings");
  const promise = fn({ propertyId })
    .then((res) => {
      const data = res.data as SupervisorBookingsResponse;
      cachedSupervisorBookings.set(propertyId, {
        expiresAtMs: Date.now() + SUPERVISOR_BOOKINGS_CACHE_TTL_MS,
        data,
      });
      return data;
    })
    .finally(() => {
      inFlightSupervisorBookings.delete(propertyId);
    });

  inFlightSupervisorBookings.set(propertyId, promise);
  return promise;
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

const cachedApprovalRequests = new Map<string, { expiresAtMs: number; data: BookingApprovalRequestDocument[] }>();
const inFlightApprovalRequests = new Map<string, Promise<BookingApprovalRequestDocument[]>>();

export async function getOwnerApprovalRequests(propertyId?: string): Promise<BookingApprovalRequestDocument[]> {
  const key = propertyId || "__all__";
  const cached = cachedApprovalRequests.get(key);
  if (cached && cached.expiresAtMs > Date.now()) {
    return cached.data;
  }
  const inflight = inFlightApprovalRequests.get(key);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const fn = httpsCallable<{ propertyId?: string }, BookingApprovalRequestDocument[]>(
        getFunctions(),
        "getOwnerApprovalRequests",
      );
      const res = await fn({ propertyId });
      cachedApprovalRequests.set(key, {
        expiresAtMs: Date.now() + 20_000,
        data: res.data,
      });
      return res.data;
    } catch (callableErr) {
      console.warn("Callable getOwnerApprovalRequests error, falling back to direct Firestore query:", callableErr);
      try {
        const db = getDb();
        const col = collection(db, "bookingApprovalRequests");
        const q = propertyId
          ? query(col, where("propertyId", "==", propertyId), orderBy("createdAt", "desc"), limit(50))
          : query(col, orderBy("createdAt", "desc"), limit(50));

        const snap = await getDocs(q);
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as BookingApprovalRequestDocument[];
        cachedApprovalRequests.set(key, {
          expiresAtMs: Date.now() + 20_000,
          data: rows,
        });
        return rows;
      } catch {
        return [];
      }
    } finally {
      inFlightApprovalRequests.delete(key);
    }
  })();

  inFlightApprovalRequests.set(key, promise);
  return promise;
}
