"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hostPayouts = void 0;
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const zod_1 = require("zod");
const inputSchema = zod_1.z.object({ ownerId: zod_1.z.string().trim().min(1).max(160).optional() }).strict();
const staffRoles = new Set([
    "super_admin",
    "operations_admin",
    "finance_admin",
    "analyst",
]);
function money(value) {
    return Number(value) || 0;
}
function payoutStatus(booking, today) {
    const held = ["refund_pending", "refunded", "cancelled", "cancelled_by_owner", "owner_rejected", "expired"].includes(String(booking.status)) || ["refunded", "partially_refunded"].includes(String(booking.paymentStatus));
    if (held)
        return "held";
    if (booking.paymentStatus !== "paid")
        return "not_collected";
    if (typeof booking.checkOut !== "string" || booking.checkOut > today)
        return "upcoming";
    return "eligible";
}
exports.hostPayouts = (0, https_1.onCall)({ region: "asia-south1", timeoutSeconds: 120 }, async (request) => {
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
    const commissionSetting = (await db.doc("settings/commission").get()).data();
    const defaultCommissionPercent = Number(commissionSetting?.defaultCommissionPercent ?? 8);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const snapshot = await db.collection("bookings").where("ownerId", "==", ownerId).limit(500).get();
    const rows = await Promise.all(snapshot.docs.map(async (doc) => {
        const booking = doc.data();
        const property = typeof booking.propertyId === "string"
            ? (await db.doc(`properties/${booking.propertyId}`).get()).data() ?? {}
            : {};
        const gross = money(booking.totalAmount);
        // StayCo Policy: 0% booking commission for subscription-backed / trialing properties
        const isZeroCommission = booking.subscriptionCovered === true ||
            property.subscriptionStatus === "active" ||
            property.subscriptionStatus === "trialing" ||
            property.commissionPercent === 0;
        const commissionPercent = isZeroCommission
            ? 0
            : money(booking.commissionPercent ?? property.commissionPercent ?? defaultCommissionPercent);
        const commission = Math.round((gross * commissionPercent) / 100);
        const status = payoutStatus(booking, today);
        return {
            id: doc.id,
            reference: booking.bookingReference ?? booking.reference ?? doc.id,
            propertyName: property.name ?? property.title ?? "Property unavailable",
            checkIn: booking.checkIn ?? "",
            checkOut: booking.checkOut ?? "",
            gross,
            commissionPercent,
            commission,
            net: Math.max(0, gross - commission),
            payoutStatus: status,
            bookingStatus: booking.status ?? "unknown",
            paymentStatus: booking.paymentStatus ?? "unknown",
        };
    }));
    rows.sort((a, b) => String(b.checkOut).localeCompare(String(a.checkOut)));
    const eligible = rows.filter((row) => row.payoutStatus === "eligible");
    const owner = await (0, auth_1.getAuth)().getUser(ownerId).catch(() => null);
    const receiptNumber = `STAYCO-${today.replace(/-/g, "")}-${ownerId.slice(0, 8).toUpperCase()}`;
    return {
        receiptNumber,
        generatedAt: new Date().toISOString(),
        owner: { id: ownerId, name: owner?.displayName ?? "Host", email: owner?.email ?? "" },
        status: "statement",
        settlementStatus: "not_paid",
        note: "This is a payout statement based on completed, paid stays. It is not proof of bank settlement.",
        rows,
        totals: {
            gross: eligible.reduce((sum, row) => sum + row.gross, 0),
            commission: eligible.reduce((sum, row) => sum + row.commission, 0),
            net: eligible.reduce((sum, row) => sum + row.net, 0),
            eligibleBookings: eligible.length,
        },
        counts: rows.reduce((result, row) => {
            result[row.payoutStatus] = (result[row.payoutStatus] ?? 0) + 1;
            return result;
        }, {}),
    };
});
