import { httpsCallable } from "firebase/functions";
import { collection, getDocs, query, where } from "firebase/firestore";
import { firebaseAuth, firebaseFunctions, firestore } from "@/lib/firebase";

export type HostPayoutStatement = {
  receiptNumber: string;
  generatedAt: string;
  owner: { id: string; name: string; email: string };
  status: string;
  settlementStatus: string;
  note: string;
  rows: Array<{
    id: string;
    reference: string;
    propertyName: string;
    checkIn: string;
    checkOut: string;
    gross: number;
    commissionPercent: number;
    commission: number;
    net: number;
    payoutStatus: string;
    bookingStatus: string;
    paymentStatus: string;
  }>;
  totals: { gross: number; commission: number; net: number; eligibleBookings: number };
  counts: Record<string, number>;
};

export async function getHostPayoutStatement(ownerId?: string) {
  if (!firebaseFunctions) return getFirestorePayoutStatement(ownerId);
  try {
    const operation = httpsCallable<{ ownerId?: string }, HostPayoutStatement>(
      firebaseFunctions,
      "hostPayouts",
    );
    return (await operation(ownerId ? { ownerId } : {})).data;
  } catch {
    return getFirestorePayoutStatement(ownerId);
  }
}

async function getFirestorePayoutStatement(ownerId?: string): Promise<HostPayoutStatement> {
  const currentOwnerId = ownerId ?? firebaseAuth?.currentUser?.uid;
  if (!firestore || !currentOwnerId) throw new Error("Sign in to view your earnings.");
  const [result, propertiesSnap] = await Promise.all([
    getDocs(query(collection(firestore, "bookings"), where("ownerId", "==", currentOwnerId))),
    getDocs(query(collection(firestore, "properties"), where("ownerId", "==", currentOwnerId))).catch(
      () => null,
    ),
  ]);
  const propertyNameMap = new Map<string, string>();
  propertiesSnap?.forEach((propDoc) => {
    const pData = propDoc.data() as Record<string, unknown>;
    const resolvedName = String(pData.name ?? pData.title ?? "").trim();
    if (resolvedName) propertyNameMap.set(propDoc.id, resolvedName);
  });
  const today = new Date();
  const todayIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(today);
  const rows = result.docs
    .map((item) => {
      const data = item.data() as Record<string, unknown>;
      const checkout = String(data.checkOut ?? "");
      const bookingStatus = String(data.status ?? "").toLowerCase();
      const paymentStatus = String(data.paymentStatus ?? "").toLowerCase();
      const gross = Number(data.totalAmount ?? data.total ?? 0);
      const commissionPercent = 0;
      const commission = 0;
      const propertyId = String(data.propertyId ?? "");
      const resolvedPropertyName =
        String(data.propertyName ?? data.propertyTitle ?? "").trim() ||
        propertyNameMap.get(propertyId) ||
        propertyId ||
        "Stay booking";
      return {
        id: item.id,
        reference: String(data.reference ?? data.bookingReference ?? item.id),
        propertyName: resolvedPropertyName,
        checkIn: String(data.checkIn ?? "—"),
        checkOut: checkout || "—",
        gross,
        commissionPercent,
        commission,
        net: Math.max(0, gross - commission),
        payoutStatus: "calculated",
        bookingStatus,
        paymentStatus,
        eligible:
          (bookingStatus === "confirmed" || bookingStatus === "completed") &&
          (paymentStatus === "paid" || paymentStatus === "captured") &&
          (!checkout || checkout <= todayIst),
      };
    })
    .filter((row) => row.eligible);
  const totals = rows.reduce(
    (sum, row) => ({ gross: sum.gross + row.gross, commission: sum.commission + row.commission, net: sum.net + row.net }),
    { gross: 0, commission: 0, net: 0 },
  );
  return {
    receiptNumber: `STAYO-${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`,
    generatedAt: today.toISOString(),
    owner: { id: currentOwnerId, name: firebaseAuth?.currentUser?.displayName ?? "Host", email: firebaseAuth?.currentUser?.email ?? "" },
    status: "calculated",
    settlementStatus: "pending",
    note: rows.length ? "Calculated from paid stays whose checkout date has passed." : "No eligible paid stays have checked out yet.",
    rows: rows.map(({ eligible: _eligible, ...row }) => row),
    totals: { ...totals, eligibleBookings: rows.length },
    counts: { eligible: rows.length },
  };
}
