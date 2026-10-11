import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/https";
import { getAuth } from "firebase-admin/auth";
import { z } from "zod";

const codeSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{2,31}$/);
const createSchema = z.object({
  action: z.literal("create"),
  code: codeSchema,
  discountPercent: z.number().int().min(1).max(100),
  validityDays: z.number().int().min(1).max(365),
  propertyId: z.string().min(1).optional(),
});
const validateSchema = z.object({
  action: z.literal("validate"),
  code: codeSchema,
  propertyId: z.string().min(1),
});
const listSchema = z.object({ action: z.literal("list") });

export function normalizeCouponCode(value: unknown) {
  return codeSchema.parse(String(value ?? ""));
}

export async function readCoupon(
  db: FirebaseFirestore.Firestore,
  code: string,
  propertyId: string,
  now = Date.now(),
) {
  const snapshot = await db.doc(`coupons/${normalizeCouponCode(code)}`).get();
  const coupon = snapshot.data();
  if (!snapshot.exists || !coupon?.active || !(coupon.expiresAt instanceof Timestamp))
    throw new HttpsError("failed-precondition", "This coupon is not valid.");
  if (coupon.expiresAt.toMillis() <= now)
    throw new HttpsError("failed-precondition", "This coupon has expired.");
  if (coupon.scope === "host") {
    const property = await db.doc(`properties/${propertyId}`).get();
    if (
      !property.exists ||
      property.get("ownerId") !== coupon.ownerId ||
      coupon.propertyId !== propertyId
    )
      throw new HttpsError("failed-precondition", "This coupon is not valid for this property.");
  }
  return {
    code: snapshot.id,
    discountPercent: Number(coupon.discountPercent),
    scope: coupon.scope as "platform" | "host",
    expiresAt: coupon.expiresAt,
  };
}

export const couponCommand = onCall({ region: "asia-south1" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to manage coupons.");
  const db = getFirestore();
  const user = await getAuth().getUser(request.auth.uid);
  const role = String(user.customClaims?.role ?? "guest");
  const action = String((request.data as Record<string, unknown> | null)?.action ?? "");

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
          issuedAt: data.issuedAt instanceof Timestamp ? data.issuedAt.toMillis() : null,
          expiresAt: data.expiresAt instanceof Timestamp ? data.expiresAt.toMillis() : null,
          active: data.active === true,
        };
      }),
    };
  }

  const input = createSchema.parse(request.data);
  const isAdmin = ["super_admin", "operations_admin"].includes(role);
  const isHost = role === "owner";
  if (!isAdmin && !isHost)
    throw new HttpsError("permission-denied", "Only admins and hosts can issue coupons.");
  if (isHost && !input.propertyId)
    throw new HttpsError("invalid-argument", "Choose a property for a host coupon.");
  if (isHost) {
    const property = await db.doc(`properties/${input.propertyId}`).get();
    if (!property.exists || property.get("ownerId") !== user.uid)
      throw new HttpsError("permission-denied", "You can only issue coupons for your properties.");
  }
  const ref = db.doc(`coupons/${input.code}`);
  const now = Date.now();
  const expiresAt = Timestamp.fromMillis(now + input.validityDays * 86400000);
  await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) throw new HttpsError("already-exists", "Coupon code already exists.");
    tx.create(ref, {
      code: input.code,
      scope: isAdmin ? "platform" : "host",
      ownerId: isHost ? user.uid : null,
      propertyId: isHost ? input.propertyId : null,
      discountPercent: input.discountPercent,
      issuedAt: Timestamp.fromMillis(now),
      expiresAt,
      active: true,
      createdBy: user.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return { ok: true, code: input.code, expiresAt: expiresAt.toMillis() };
});
