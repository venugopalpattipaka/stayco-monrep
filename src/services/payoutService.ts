import { httpsCallable } from "firebase/functions";
import { collection, getDocs, query, where } from "firebase/firestore";
import { firebaseAuth, firebaseFunctions, firestore } from "@/lib/firebase";

export type HostPayoutRow = {
  id: string;
  reference: string;
  propertyId?: string;
  propertyName: string;
  guestName?: string;
  bookingDate?: string;
  checkIn: string;
  checkOut: string;
  grossPaise?: number;
  gross: number;
  gatewayFeePaise?: number;
  gatewayFee?: number;
  gstPaise?: number;
  gst?: number;
  commissionPercent: number;
  commissionPaise?: number;
  commission: number;
  netPaise?: number;
  net: number;
  heldAmount?: number;
  eligibleAmount?: number;
  processingAmount?: number;
  paidAmount?: number;
  failedAmount?: number;
  refundedAmount?: number;
  expectedPayoutDate?: string;
  settledAt?: string;
  settlementReference?: string;
  payoutFailureReason?: string;
  razorpayPaymentId?: string;
  payoutStatus: string;
  bookingStatus: string;
  paymentStatus: string;
  settlementStatus?: string;
};

export type HostPayoutStatement = {
  receiptNumber: string;
  generatedAt: string;
  owner: { id: string; name: string; email: string };
  status: string;
  settlementStatus: string;
  note: string;
  rows: HostPayoutRow[];
  totals: {
    gross: number;
    commission: number;
    net: number;
    eligibleBookings: number;
    totalGuestPayments?: number;
    hostEarnings?: number;
    heldAmount?: number;
    availableForPayout?: number;
    payoutProcessing?: number;
    paidToHost?: number;
    payoutFailed?: number;
    refundedAmount?: number;
    gatewayFees?: number;
    totalBookings?: number;
  };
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

function toPaise(rupees: unknown): number {
  const num = Number(rupees);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100);
}

function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

function normalizePaymentStatus(raw: unknown): string {
  const s = String(raw ?? "pending").toLowerCase();
  if (s === "paid" || s === "captured") return "paid_to_stayco";
  if (s === "failed") return "failed";
  if (s === "refund_pending") return "refund_pending";
  if (s === "refunded") return "refunded";
  if (s === "partially_refunded") return "partially_refunded";
  return "pending";
}

function resolvePayoutLifecycle(data: Record<string, unknown>, todayIst: string): string {
  const settlement = String(data.settlementStatus ?? "").toLowerCase();
  if (settlement === "paid" && data.settlementReference) return "paid_to_host";
  if (settlement === "processing") return "payout_processing";
  if (settlement === "failed") return "payout_failed";
  if (settlement === "reversed") return "payout_reversed";

  const bookingStatus = String(data.status ?? "").toLowerCase();
  const paymentStatus = normalizePaymentStatus(data.paymentStatus);
  const isDisputedOrCancelled =
    [
      "refund_pending",
      "refunded",
      "cancelled",
      "cancelled_by_guest",
      "cancelled_by_owner",
      "owner_rejected",
      "expired",
    ].includes(bookingStatus) ||
    ["refunded", "partially_refunded", "refund_pending"].includes(paymentStatus);

  if (isDisputedOrCancelled || paymentStatus !== "paid_to_stayco") return "held";
  const checkout = String(data.checkOut ?? "");
  if (!checkout || checkout > todayIst) return "held";
  return "payout_pending";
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
  const rows: HostPayoutRow[] = result.docs.map((item) => {
    const data = item.data() as Record<string, unknown>;
    const checkout = String(data.checkOut ?? "");
    const bookingStatus = String(data.status ?? "unknown").toLowerCase();
    const paymentStatus = normalizePaymentStatus(data.paymentStatus);
    const payoutStatus = resolvePayoutLifecycle(data, todayIst);
    const grossPaise = toPaise(data.totalAmount ?? data.total ?? 0);
    const commissionPaise = 0;
    const checkInStr = String(data.checkIn ?? "");
    const checkInDate = checkInStr ? new Date(`${checkInStr}T00:00:00`) : null;
    const checkOutDate = checkout ? new Date(`${checkout}T00:00:00`) : null;
    const nights =
      checkInDate &&
      checkOutDate &&
      !Number.isNaN(checkInDate.getTime()) &&
      !Number.isNaN(checkOutDate.getTime())
        ? Math.max(1, Math.round((checkOutDate.getTime() - checkInDate.getTime()) / 86400000))
        : 1;
    const perNight = fromPaise(grossPaise) / nights;
    const gstRate =
      Number(data.gstPercent) > 0
        ? Number(data.gstPercent)
        : perNight > 7500
          ? 18
          : grossPaise > 0
            ? 5
            : 0;
    const pricingObj = (data.pricing ?? {}) as Record<string, unknown>;
    const recordedGstPaise = toPaise(data.gstAmount ?? data.gstOut ?? pricingObj.taxes ?? 0);
    const gstPaise =
      recordedGstPaise > 0
        ? recordedGstPaise
        : grossPaise > 0 && gstRate > 0
          ? Math.round(grossPaise * (gstRate / (100 + gstRate)))
          : 0;
    const netPaise = Math.max(0, grossPaise - gstPaise - commissionPaise);
    const isCaptured = paymentStatus === "paid_to_stayco";
    const propertyId = String(data.propertyId ?? "");
    const resolvedPropertyName =
      String(data.propertyName ?? data.propertyTitle ?? "").trim() ||
      propertyNameMap.get(propertyId) ||
      propertyId ||
      "Stay booking";
    const guestDetails = (data.guestDetails ?? {}) as Record<string, unknown>;
    return {
      id: item.id,
      reference: String(data.bookingReference ?? data.reference ?? item.id),
      propertyId,
      propertyName: resolvedPropertyName,
      guestName: String(guestDetails.fullName ?? data.guestName ?? "Guest"),
      checkIn: String(data.checkIn ?? "—"),
      checkOut: checkout || "—",
      grossPaise,
      gross: fromPaise(grossPaise),
      commissionPercent: 0,
      commissionPaise,
      commission: 0,
      netPaise,
      net: fromPaise(netPaise),
      heldAmount: isCaptured && payoutStatus === "held" ? fromPaise(netPaise) : 0,
      eligibleAmount: payoutStatus === "payout_pending" ? fromPaise(netPaise) : 0,
      processingAmount: payoutStatus === "payout_processing" ? fromPaise(netPaise) : 0,
      paidAmount:
        payoutStatus === "paid_to_host"
          ? fromPaise(toPaise(data.settledAmount ?? fromPaise(netPaise)))
          : 0,
      failedAmount: payoutStatus === "payout_failed" ? fromPaise(netPaise) : 0,
      refundedAmount:
        paymentStatus === "refunded" || paymentStatus === "partially_refunded"
          ? fromPaise(toPaise(data.refundAmount ?? fromPaise(grossPaise)))
          : 0,
      expectedPayoutDate: checkout ? `${checkout} EOD (IST)` : "—",
      settledAt: typeof data.settledAt === "string" ? data.settledAt : "",
      settlementReference:
        typeof data.settlementReference === "string" ? data.settlementReference : "",
      payoutFailureReason:
        typeof data.payoutFailureReason === "string" ? data.payoutFailureReason : "",
      razorpayPaymentId: typeof data.razorpayPaymentId === "string" ? data.razorpayPaymentId : "",
      payoutStatus,
      bookingStatus,
      paymentStatus,
      settlementStatus: String(data.settlementStatus ?? "unpaid"),
    };
  });
  rows.sort((a, b) => String(b.checkOut).localeCompare(String(a.checkOut)));

  const paiseTotals = rows.reduce(
    (acc, row) => {
      if (row.paymentStatus === "paid_to_stayco") {
        acc.totalGuestPaymentsPaise += row.grossPaise ?? toPaise(row.gross);
        acc.hostEarningsPaise += row.netPaise ?? toPaise(row.net);
      }
      acc.heldPaise += toPaise(row.heldAmount);
      acc.availablePaise += toPaise(row.eligibleAmount);
      acc.processingPaise += toPaise(row.processingAmount);
      acc.paidPaise += toPaise(row.paidAmount);
      acc.failedPaise += toPaise(row.failedAmount);
      acc.refundedPaise += toPaise(row.refundedAmount);
      if (row.payoutStatus === "payout_pending") acc.eligibleBookings += 1;
      return acc;
    },
    {
      totalGuestPaymentsPaise: 0,
      hostEarningsPaise: 0,
      heldPaise: 0,
      availablePaise: 0,
      processingPaise: 0,
      paidPaise: 0,
      failedPaise: 0,
      refundedPaise: 0,
      eligibleBookings: 0,
    },
  );

  return {
    receiptNumber: `STAYCO-${todayIst.replace(/-/g, "")}-${currentOwnerId.slice(0, 8).toUpperCase()}`,
    generatedAt: today.toISOString(),
    owner: {
      id: currentOwnerId,
      name: firebaseAuth?.currentUser?.displayName ?? "Host",
      email: firebaseAuth?.currentUser?.email ?? "",
    },
    status: "reconciled_statement",
    settlementStatus:
      paiseTotals.paidPaise > 0 && paiseTotals.availablePaise === 0
        ? "paid_to_host"
        : paiseTotals.availablePaise > 0
          ? "payout_pending"
          : "held",
    note: "Payout eligibility is calculated at EOD (Asia/Kolkata) after guest payment capture and checkout completion. Bank settlements are tracked separately via verified transfer references.",
    rows,
    totals: {
      gross: fromPaise(paiseTotals.totalGuestPaymentsPaise),
      commission: 0,
      net: fromPaise(paiseTotals.availablePaise),
      eligibleBookings: paiseTotals.eligibleBookings,
      totalGuestPayments: fromPaise(paiseTotals.totalGuestPaymentsPaise),
      hostEarnings: fromPaise(paiseTotals.hostEarningsPaise),
      heldAmount: fromPaise(paiseTotals.heldPaise),
      availableForPayout: fromPaise(paiseTotals.availablePaise),
      payoutProcessing: fromPaise(paiseTotals.processingPaise),
      paidToHost: fromPaise(paiseTotals.paidPaise),
      payoutFailed: fromPaise(paiseTotals.failedPaise),
      refundedAmount: fromPaise(paiseTotals.refundedPaise),
      totalBookings: rows.length,
    },
    counts: rows.reduce(
      (result, row) => {
        result[row.payoutStatus] = (result[row.payoutStatus] ?? 0) + 1;
        return result;
      },
      {} as Record<string, number>,
    ),
  };
}
