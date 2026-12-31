import { getApps, initializeApp } from "firebase/app";
import { getAuth, onAuthStateChanged, type User } from "firebase/auth";
import { collection, getFirestore, getDocs, query, where } from "firebase/firestore";

export type LiveHostBooking = {
  id: string;
  bookingReference: string;
  guest: string;
  property: string;
  dates: string;
  checkInIso: string;
  status: "Paid" | "Pending" | "Inactive";
  gross: number;
  gst: number;
  commission: number;
  payout: number;
};

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const getFirebase = () => {
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId) return null;
  const app = getApps()[0] ?? initializeApp(firebaseConfig);
  return { auth: getAuth(app), db: getFirestore(app) };
};

const numberValue = (value: unknown) => {
  const num = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(num) ? num : 0;
};
const dateLabel = (value: unknown) => {
  if (!value) return "—";
  const date = typeof value === "object" && value !== null && "toDate" in value ? (value as { toDate: () => Date }).toDate() : new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const mapBooking = (
  id: string,
  data: Record<string, unknown>,
  propertyNameMap: Map<string, string>,
): LiveHostBooking => {
  const gross = numberValue(data.totalAmount ?? data.total ?? data.grossAmount ?? data.amount);
  const pricing =
    data.pricing && typeof data.pricing === "object"
      ? (data.pricing as Record<string, unknown>)
      : undefined;
  const gst = numberValue(
    data.gstAmount ?? data.taxAmount ?? pricing?.gstAmount ?? pricing?.taxAmount ?? 0,
  );
  const commission = numberValue(data.commissionAmount ?? data.platformFee ?? 0);
  const bookingStatus = String(data.status ?? "pending").toLowerCase();
  const paymentStatus = String(data.paymentStatus ?? data.payoutStatus ?? "").toLowerCase();

  const isInactive = [
    "expired",
    "payment_expired",
    "cancelled",
    "cancelled_by_guest",
    "cancelled_by_owner",
    "rejected",
    "owner_rejected",
    "refund_pending",
    "refunded",
  ].includes(bookingStatus) || paymentStatus === "refunded";
  const isPaid =
    !isInactive &&
    (paymentStatus.includes("paid") ||
      paymentStatus.includes("captured") ||
      bookingStatus === "confirmed" ||
      bookingStatus === "completed" ||
      bookingStatus === "checked_in");

  const startRaw = data.checkIn ?? data.startDate ?? data.arrivalDate;
  const start = dateLabel(startRaw);
  const end = dateLabel(data.checkOut ?? data.endDate ?? data.departureDate);
  const guestDetails =
    data.guestDetails && typeof data.guestDetails === "object"
      ? (data.guestDetails as Record<string, unknown>)
      : undefined;
  const nestedGuest =
    data.guest && typeof data.guest === "object"
      ? (data.guest as Record<string, unknown>)
      : undefined;
  const nestedProperty =
    data.property && typeof data.property === "object"
      ? (data.property as Record<string, unknown>)
      : undefined;
  const propId = String(data.propertyId ?? "");
  const resolvedProperty =
    String(
      data.propertyName ??
        data.propertyTitle ??
        nestedProperty?.name ??
        nestedProperty?.title ??
        data.listingName ??
        "",
    ).trim() ||
    propertyNameMap.get(propId) ||
    propId ||
    "StayCo Property";

  const resolvedGuest =
    String(
      guestDetails?.fullName ??
        data.guestName ??
        nestedGuest?.name ??
        data.customerName ??
        guestDetails?.email ??
        "",
    ).trim() || "StayCo Guest";

  return {
    id,
    bookingReference: String(data.bookingReference ?? data.reference ?? id),
    guest: resolvedGuest,
    property: resolvedProperty,
    dates: `${start} — ${end}`,
    checkInIso: typeof startRaw === "string" ? startRaw : "",
    status: isInactive ? "Inactive" : isPaid ? "Paid" : "Pending",
    gross,
    gst,
    commission,
    payout: Math.max(0, gross - commission),
  };
};

export function subscribeToHostBookings(onData: (rows: LiveHostBooking[]) => void, onError: (error: Error) => void) {
  const firebase = getFirebase();
  if (!firebase) return () => undefined;
  return onAuthStateChanged(firebase.auth, async (user: User | null) => {
    if (!user) {
      onData([]);
      return;
    }
    try {
      const fields = ["hostId", "ownerId", "propertyOwnerId"];
      const [propertiesSnap, ...snapshots] = await Promise.all([
        getDocs(query(collection(firebase.db, "properties"), where("ownerId", "==", user.uid))).catch(
          () => null,
        ),
        ...fields.map(async (field) => {
          try {
            return await getDocs(query(collection(firebase.db, "bookings"), where(field, "==", user.uid)));
          } catch {
            return null;
          }
        }),
      ]);
      const propertyNameMap = new Map<string, string>();
      propertiesSnap?.forEach((pDoc) => {
        const pData = pDoc.data() as Record<string, unknown>;
        const title = String(pData.name ?? pData.title ?? "").trim();
        if (title) propertyNameMap.set(pDoc.id, title);
      });
      const unique = new Map<string, LiveHostBooking>();
      snapshots
        .filter(Boolean)
        .forEach((snapshot) =>
          snapshot!.forEach((item) =>
            unique.set(item.id, mapBooking(item.id, item.data() as Record<string, unknown>, propertyNameMap)),
          ),
        );
      const sorted = [...unique.values()].sort((a, b) =>
        b.checkInIso.localeCompare(a.checkInIso),
      );
      onData(sorted);
    } catch (error) {
      onError(error instanceof Error ? error : new Error("Unable to load host bookings"));
    }
  });
}
