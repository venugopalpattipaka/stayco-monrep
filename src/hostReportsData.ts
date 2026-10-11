import { getApps, initializeApp } from "firebase/app";
import { getAuth, onAuthStateChanged, type User } from "firebase/auth";
import { collection, getFirestore, getDocs, query, where } from "firebase/firestore";

export type LiveHostBooking = {
  id: string;
  guest: string;
  property: string;
  dates: string;
  status: "Paid" | "Pending";
  gross: number;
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

const numberValue = (value: unknown) => typeof value === "number" ? value : Number(value ?? 0);
const dateLabel = (value: unknown) => {
  if (!value) return "—";
  const date = typeof value === "object" && value !== null && "toDate" in value ? (value as { toDate: () => Date }).toDate() : new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const mapBooking = (id: string, data: Record<string, unknown>): LiveHostBooking => {
  const gross = numberValue(data.totalAmount ?? data.total ?? data.grossAmount ?? data.amount);
  const commission = numberValue(data.commissionAmount ?? data.platformFee ?? gross * 0.1);
  const statusValue = String(data.paymentStatus ?? data.payoutStatus ?? data.status ?? "pending").toLowerCase();
  const start = dateLabel(data.checkIn ?? data.startDate ?? data.arrivalDate);
  const end = dateLabel(data.checkOut ?? data.endDate ?? data.departureDate);
  return {
    id,
    guest: String(
      data.guestName ??
        (data.guest && typeof data.guest === "object" ? (data.guest as { name?: unknown }).name : undefined) ??
        data.customerName ??
        "Guest",
    ),
    property: String(
      data.propertyName ??
        (data.property && typeof data.property === "object"
          ? (data.property as { name?: unknown }).name
          : undefined) ??
        data.listingName ??
        "Property",
    ),
    dates: `${start} — ${end}`,
    status: statusValue.includes("paid") || statusValue.includes("complete") ? "Paid" : "Pending",
    gross,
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
      const snapshots = await Promise.all(fields.map(async (field) => {
        try {
          return await getDocs(query(collection(firebase.db, "bookings"), where(field, "==", user.uid)));
        } catch {
          return null;
        }
      }));
      const unique = new Map<string, LiveHostBooking>();
      snapshots.filter(Boolean).forEach((snapshot) => snapshot!.forEach((item) => unique.set(item.id, mapBooking(item.id, item.data() as Record<string, unknown>))));
      onData([...unique.values()]);
    } catch (error) {
      onError(error instanceof Error ? error : new Error("Unable to load host bookings"));
    }
  });
}
