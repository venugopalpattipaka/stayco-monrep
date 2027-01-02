"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hostPayouts = void 0;
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const zod_1 = require("zod");
const commission_js_1 = require("./domain/commission.js");
const inputSchema = zod_1.z.object({ ownerId: zod_1.z.string().trim().min(1).max(160).optional() }).strict();
const staffRoles = new Set([
    "super_admin",
    "operations_admin",
    "finance_admin",
]);
function toPaise(rupees) {
    const num = Number(rupees);
    if (!Number.isFinite(num) || num <= 0)
        return 0;
    return Math.round(num * 100);
}
function fromPaise(paise) {
    return Math.round(paise) / 100;
}
function normalizePaymentStatus(raw) {
    const s = String(raw ?? "pending").toLowerCase();
    if (s === "paid" || s === "captured")
        return "paid_to_stayco";
    if (s === "failed")
        return "failed";
    if (s === "refund_pending")
        return "refund_pending";
    if (s === "refunded")
        return "refunded";
    if (s === "partially_refunded")
        return "partially_refunded";
    return "pending";
}
function resolvePayoutLifecycle(booking, todayIst) {
    const settlement = String(booking.settlementStatus ?? "").toLowerCase();
    if (settlement === "paid" && booking.settlementReference)
        return "paid_to_host";
    if (settlement === "processing")
        return "payout_processing";
    if (settlement === "failed")
        return "payout_failed";
    if (settlement === "reversed")
        return "payout_reversed";
    const bookingStatus = String(booking.status ?? "").toLowerCase();
    const paymentStatus = normalizePaymentStatus(booking.paymentStatus);
    const isDisputedOrCancelled = [
        "refund_pending",
        "refunded",
        "cancelled",
        "cancelled_by_guest",
        "cancelled_by_owner",
        "owner_rejected",
        "expired",
    ].includes(bookingStatus) ||
        ["refunded", "partially_refunded", "refund_pending"].includes(paymentStatus);
    if (isDisputedOrCancelled)
        return "held";
    if (paymentStatus !== "paid_to_stayco")
        return "held";
    const checkOut = typeof booking.checkOut === "string" ? booking.checkOut : "";
    if (!checkOut || checkOut > todayIst)
        return "held";
    return "payout_pending";
}
exports.hostPayouts = (0, https_1.onCall)({ region: "asia-south1", minInstances: 0, timeoutSeconds: 120, invoker: "public" }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in to view payout statements.");
    const parsed = inputSchema.safeParse(request.data ?? {});
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Invalid payout report request.");
    const account = await (0, auth_1.getAuth)().getUser(request.auth.uid);
    if (account.disabled)
        throw new https_1.HttpsError("permission-denied", "This account is disabled.");
    const role = String(account.customClaims?.role ?? "guest");
    const requestedOwnerId = parsed.data.ownerId;
    const ownerId = requestedOwnerId ?? request.auth.uid;
    if (ownerId !== request.auth.uid && !staffRoles.has(role))
        throw new https_1.HttpsError("permission-denied", "You cannot view this host statement.");
    if (ownerId === request.auth.uid && role !== "owner" && !staffRoles.has(role))
        throw new https_1.HttpsError("permission-denied", "A host account is required.");
    const db = (0, firestore_1.getFirestore)();
    const defaultCommissionPercent = 0;
    const todayIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const snapshot = await db
        .collection("bookings")
        .where("ownerId", "==", ownerId)
        .limit(500)
        .get();
    const rows = await Promise.all(snapshot.docs.map(async (doc) => {
        const booking = doc.data();
        const property = typeof booking.propertyId === "string"
            ? ((await db.doc(`properties/${booking.propertyId}`).get()).data() ?? {})
            : {};
        const split = (0, commission_js_1.calculateCommissionSplit)(Number(booking.totalAmount) || 0, (0, commission_js_1.resolveCommissionPercent)(booking.commissionPercent, property.commissionPercent, defaultCommissionPercent));
        const grossPaise = toPaise(split.gross);
        const commissionPaise = toPaise(split.commissionAmount);
        const gatewayFeePaise = toPaise(booking.gatewayFee ?? 0);
        const checkInDate = booking.checkIn ? new Date(`${String(booking.checkIn)}T00:00:00`) : null;
        const checkOutDate = booking.checkOut ? new Date(`${String(booking.checkOut)}T00:00:00`) : null;
        const nights = checkInDate &&
            checkOutDate &&
            !Number.isNaN(checkInDate.getTime()) &&
            !Number.isNaN(checkOutDate.getTime())
            ? Math.max(1, Math.round((checkOutDate.getTime() - checkInDate.getTime()) / 86400000))
            : 1;
        const perNightRupees = split.gross / nights;
        const gstRate = Number(booking.gstPercent) > 0
            ? Number(booking.gstPercent)
            : perNightRupees > 7500
                ? 18
                : split.gross > 0
                    ? 5
                    : 0;
        const recordedGstPaise = toPaise(booking.gstAmount ?? booking.gstOut ?? booking.pricing?.taxes ?? 0);
        const gstPaise = recordedGstPaise > 0
            ? recordedGstPaise
            : grossPaise > 0 && gstRate > 0
                ? Math.round(grossPaise * (gstRate / (100 + gstRate)))
                : 0;
        const netPaise = Math.max(0, grossPaise - gstPaise - commissionPaise);
        const paymentStatus = normalizePaymentStatus(booking.paymentStatus);
        const payoutStatus = resolvePayoutLifecycle(booking, todayIst);
        const isCaptured = paymentStatus === "paid_to_stayco";
        const heldPaise = isCaptured && payoutStatus === "held" ? netPaise : 0;
        const eligiblePaise = payoutStatus === "payout_pending" ? netPaise : 0;
        const processingPaise = payoutStatus === "payout_processing" ? netPaise : 0;
        const paidPaise = payoutStatus === "paid_to_host"
            ? toPaise(booking.settledAmount ?? split.hostNetAmount)
            : 0;
        const failedPaise = payoutStatus === "payout_failed" ? netPaise : 0;
        const refundedPaise = paymentStatus === "refunded" || paymentStatus === "partially_refunded"
            ? toPaise(booking.refundAmount ?? split.gross)
            : 0;
        const createdAtIso = typeof booking.createdAt?.toDate === "function"
            ? booking.createdAt.toDate().toISOString()
            : typeof booking.createdAt === "string"
                ? booking.createdAt
                : "";
        return {
            id: doc.id,
            reference: booking.bookingReference ?? booking.reference ?? doc.id,
            propertyId: typeof booking.propertyId === "string" ? booking.propertyId : "",
            propertyName: property.name ?? property.title ?? booking.propertyName ?? "Property unavailable",
            guestName: booking.guestDetails?.fullName ?? booking.guestName ?? "Guest",
            bookingDate: createdAtIso ? createdAtIso.slice(0, 10) : "",
            checkIn: booking.checkIn ?? "",
            checkOut: booking.checkOut ?? "",
            grossPaise,
            gross: fromPaise(grossPaise),
            gatewayFeePaise,
            gatewayFee: fromPaise(gatewayFeePaise),
            gstPaise,
            gst: fromPaise(gstPaise),
            commissionPercent: split.commissionPercent,
            commissionPaise,
            commission: fromPaise(commissionPaise),
            netPaise,
            net: fromPaise(netPaise),
            heldAmount: fromPaise(heldPaise),
            eligibleAmount: fromPaise(eligiblePaise),
            processingAmount: fromPaise(processingPaise),
            paidAmount: fromPaise(paidPaise),
            failedAmount: fromPaise(failedPaise),
            refundedAmount: fromPaise(refundedPaise),
            expectedPayoutDate: typeof booking.checkOut === "string" && booking.checkOut ? `${booking.checkOut} EOD (IST)` : "—",
            settledAt: typeof booking.settledAt?.toDate === "function"
                ? booking.settledAt.toDate().toISOString()
                : typeof booking.settledAt === "string"
                    ? booking.settledAt
                    : "",
            settlementReference: typeof booking.settlementReference === "string" ? booking.settlementReference : "",
            payoutFailureReason: typeof booking.payoutFailureReason === "string" ? booking.payoutFailureReason : "",
            razorpayPaymentId: typeof booking.razorpayPaymentId === "string" ? booking.razorpayPaymentId : "",
            payoutStatus,
            bookingStatus: String(booking.status ?? "unknown"),
            paymentStatus,
            settlementStatus: String(booking.settlementStatus ?? "unpaid"),
        };
    }));
    rows.sort((a, b) => String(b.checkOut).localeCompare(String(a.checkOut)));
    const paiseTotals = rows.reduce((acc, row) => {
        if (row.paymentStatus === "paid_to_stayco") {
            acc.totalGuestPaymentsPaise += row.grossPaise;
            acc.hostEarningsPaise += row.netPaise;
            acc.stayCoRevenuePaise += row.commissionPaise;
            acc.gatewayFeesPaise += row.gatewayFeePaise;
        }
        acc.heldPaise += toPaise(row.heldAmount);
        acc.availableForPayoutPaise += toPaise(row.eligibleAmount);
        acc.payoutProcessingPaise += toPaise(row.processingAmount);
        acc.paidToHostPaise += toPaise(row.paidAmount);
        acc.payoutFailedPaise += toPaise(row.failedAmount);
        acc.refundedPaise += toPaise(row.refundedAmount);
        if (row.payoutStatus === "payout_pending")
            acc.eligibleBookings += 1;
        return acc;
    }, {
        totalGuestPaymentsPaise: 0,
        hostEarningsPaise: 0,
        stayCoRevenuePaise: 0,
        gatewayFeesPaise: 0,
        heldPaise: 0,
        availableForPayoutPaise: 0,
        payoutProcessingPaise: 0,
        paidToHostPaise: 0,
        payoutFailedPaise: 0,
        refundedPaise: 0,
        eligibleBookings: 0,
    });
    const owner = await (0, auth_1.getAuth)().getUser(ownerId).catch(() => null);
    const receiptNumber = `STAYCO-${todayIst.replace(/-/g, "")}-${ownerId.slice(0, 8).toUpperCase()}`;
    return {
        receiptNumber,
        generatedAt: new Date().toISOString(),
        owner: { id: ownerId, name: owner?.displayName ?? "Host", email: owner?.email ?? "" },
        status: "reconciled_statement",
        settlementStatus: paiseTotals.paidToHostPaise > 0 && paiseTotals.availableForPayoutPaise === 0
            ? "paid_to_host"
            : paiseTotals.availableForPayoutPaise > 0
                ? "payout_pending"
                : "held",
        note: "Payout eligibility is calculated at EOD (Asia/Kolkata) after guest payment capture and checkout completion. Bank settlements are tracked separately via verified transfer references.",
        rows,
        totals: {
            gross: fromPaise(paiseTotals.totalGuestPaymentsPaise),
            commission: fromPaise(paiseTotals.stayCoRevenuePaise),
            net: fromPaise(paiseTotals.availableForPayoutPaise),
            eligibleBookings: paiseTotals.eligibleBookings,
            totalGuestPayments: fromPaise(paiseTotals.totalGuestPaymentsPaise),
            hostEarnings: fromPaise(paiseTotals.hostEarningsPaise),
            heldAmount: fromPaise(paiseTotals.heldPaise),
            availableForPayout: fromPaise(paiseTotals.availableForPayoutPaise),
            payoutProcessing: fromPaise(paiseTotals.payoutProcessingPaise),
            paidToHost: fromPaise(paiseTotals.paidToHostPaise),
            payoutFailed: fromPaise(paiseTotals.payoutFailedPaise),
            refundedAmount: fromPaise(paiseTotals.refundedPaise),
            gatewayFees: fromPaise(paiseTotals.gatewayFeesPaise),
            totalBookings: rows.length,
        },
        counts: rows.reduce((result, row) => {
            result[row.payoutStatus] = (result[row.payoutStatus] ?? 0) + 1;
            return result;
        }, {}),
    };
});
