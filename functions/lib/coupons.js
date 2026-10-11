"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.couponCommand = void 0;
exports.normalizeCouponCode = normalizeCouponCode;
exports.readCoupon = readCoupon;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const auth_1 = require("firebase-admin/auth");
const zod_1 = require("zod");
const codeSchema = zod_1.z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{2,31}$/);
const createSchema = zod_1.z.object({
    action: zod_1.z.literal("create"),
    code: codeSchema,
    discountPercent: zod_1.z.number().int().min(1).max(100),
    validityDays: zod_1.z.number().int().min(1).max(365),
    propertyId: zod_1.z.string().min(1).optional(),
});
const validateSchema = zod_1.z.object({
    action: zod_1.z.literal("validate"),
    code: codeSchema,
    propertyId: zod_1.z.string().min(1),
});
const listSchema = zod_1.z.object({ action: zod_1.z.literal("list") });
function normalizeCouponCode(value) {
    return codeSchema.parse(String(value ?? ""));
}
async function readCoupon(db, code, propertyId, now = Date.now()) {
    const snapshot = await db.doc(`coupons/${normalizeCouponCode(code)}`).get();
    const coupon = snapshot.data();
    if (!snapshot.exists || !coupon?.active || !(coupon.expiresAt instanceof firestore_1.Timestamp))
        throw new https_1.HttpsError("failed-precondition", "This coupon is not valid.");
    if (coupon.expiresAt.toMillis() <= now)
        throw new https_1.HttpsError("failed-precondition", "This coupon has expired.");
    if (coupon.scope === "host") {
        const property = await db.doc(`properties/${propertyId}`).get();
        if (!property.exists ||
            property.get("ownerId") !== coupon.ownerId ||
            coupon.propertyId !== propertyId)
            throw new https_1.HttpsError("failed-precondition", "This coupon is not valid for this property.");
    }
    return {
        code: snapshot.id,
        discountPercent: Number(coupon.discountPercent),
        scope: coupon.scope,
        expiresAt: coupon.expiresAt,
    };
}
exports.couponCommand = (0, https_1.onCall)({ region: "asia-south1" }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in to manage coupons.");
    const db = (0, firestore_1.getFirestore)();
    const user = await (0, auth_1.getAuth)().getUser(request.auth.uid);
    const role = String(user.customClaims?.role ?? "guest");
    const action = String(request.data?.action ?? "");
    if (action === "validate") {
        const input = validateSchema.parse(request.data);
        const coupon = await readCoupon(db, input.code, input.propertyId);
        return {
            valid: true,
            code: coupon.code,
            discountPercent: coupon.discountPercent,
            expiresAt: coupon.expiresAt.toMillis(),
        };
    }
    if (action === "list") {
        const query = ["super_admin", "operations_admin"].includes(role)
            ? db.collection("coupons").limit(200)
            : db.collection("coupons").where("ownerId", "==", user.uid).limit(200);
        const rows = await query.get();
        return {
            coupons: rows.docs.map((row) => {
                const data = row.data();
                return {
                    id: row.id,
                    code: row.id,
                    scope: data.scope,
                    propertyId: data.propertyId ?? null,
                    discountPercent: data.discountPercent,
                    issuedAt: data.issuedAt instanceof firestore_1.Timestamp ? data.issuedAt.toMillis() : null,
                    expiresAt: data.expiresAt instanceof firestore_1.Timestamp ? data.expiresAt.toMillis() : null,
                    active: data.active === true,
                };
            }),
        };
    }
    const input = createSchema.parse(request.data);
    const isAdmin = ["super_admin", "operations_admin"].includes(role);
    const isHost = role === "owner";
    if (!isAdmin && !isHost)
        throw new https_1.HttpsError("permission-denied", "Only admins and hosts can issue coupons.");
    if (isHost && !input.propertyId)
        throw new https_1.HttpsError("invalid-argument", "Choose a property for a host coupon.");
    if (isHost) {
        const property = await db.doc(`properties/${input.propertyId}`).get();
        if (!property.exists || property.get("ownerId") !== user.uid)
            throw new https_1.HttpsError("permission-denied", "You can only issue coupons for your properties.");
    }
    const ref = db.doc(`coupons/${input.code}`);
    const now = Date.now();
    const expiresAt = firestore_1.Timestamp.fromMillis(now + input.validityDays * 86400000);
    await db.runTransaction(async (tx) => {
        if ((await tx.get(ref)).exists)
            throw new https_1.HttpsError("already-exists", "Coupon code already exists.");
        tx.create(ref, {
            code: input.code,
            scope: isAdmin ? "platform" : "host",
            ownerId: isHost ? user.uid : null,
            propertyId: isHost ? input.propertyId : null,
            discountPercent: input.discountPercent,
            issuedAt: firestore_1.Timestamp.fromMillis(now),
            expiresAt,
            active: true,
            createdBy: user.uid,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    });
    return { ok: true, code: input.code, expiresAt: expiresAt.toMillis() };
});
