import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/https";
import { z } from "zod";
import { documentIdSchema } from "./domain/validation.js";
import { getAuth } from "firebase-admin/auth";
import { getApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/https";

const propertySchema = z.object({
  status: z.literal("published"),
  approvalStatus: z.literal("approved"),
  ownerId: documentIdSchema,
  cancellationPolicy: z.enum(["flexible", "moderate", "strict"]),
  checkIn: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  minimumStay: z.number().int().positive().max(90).optional(),
  serviceFeePercent: z.number().min(0).max(100).optional(),
  taxPercent: z.number().min(0).max(100).optional(),
});
export function validateUnitBookingActivation(
  property: unknown,
  types: Record<string, unknown>[],
  units: Record<string, unknown>[],
  propertyId: string,
) {
  const parsed = propertySchema.safeParse(property);
  if (!parsed.success)
    throw new HttpsError(
      "failed-precondition",
      "Publish and approve the property, and configure a valid cancellation policy, check-in time and pricing before enabling booking.",
    );
  if (!units.length || !types.length)
    throw new HttpsError(
      "failed-precondition",
      "Create active individual-unit inventory first. Submitted unit previews are not bookable inventory.",
    );
  for (const unit of units) {
    const type = types.find((item) => item.id === unit.unitTypeId);
    if (
      !type ||
      unit.propertyId !== propertyId ||
      type.propertyId !== propertyId ||
      type.ownerId !== parsed.data.ownerId ||
      unit.ownerId !== parsed.data.ownerId ||
      type.inventoryMode !== "individual_units" ||
      type.status !== "active" ||
      !["available", "blocked", "maintenance"].includes(String(unit.status))
    )
      throw new HttpsError(
        "failed-precondition",
        "All units must belong to this owner and an active individual-unit type.",
      );
    const price = unit.priceOverride ?? type.pricePerNight;
    if (
      !z.number().positive().max(10000000).safeParse(price).success ||
      !z.number().int().positive().max(10000).safeParse(unit.maxGuests).success ||
      !z.number().int().positive().safeParse(type.baseGuests).success ||
      Number(type.baseGuests) > Number(unit.maxGuests) ||
      [type.cleaningFee ?? 0, type.extraGuestPrice ?? 0].some(
        (value) => !z.number().nonnegative().max(10000000).safeParse(value).success,
      ) ||
      Number(type.securityDeposit ?? 0) !== 0
    )
      throw new HttpsError(
        "failed-precondition",
        "Correct unit prices, capacity and fees before enabling booking. Security deposits are not supported.",
      );
  }
}

export async function setUnitBookingEnabled(
  db: Firestore,
  actorId: string,
  propertyId: string,
  enabled: boolean,
  ownerOnly = false,
  unitId?: string,
) {
  documentIdSchema.parse(propertyId);
  // Production rollout remains gated pending the complete payment smoke test.
  if (
    enabled &&
    getApp().options.projectId !== "stayo-staging" &&
    process.env.GCLOUD_PROJECT !== "stayo-staging"
  )
    throw new HttpsError(
      "failed-precondition",
      "Unit booking activation is currently restricted to staging.",
    );
  return db.runTransaction(async (tx) => {
    const ref = db.doc(`properties/${propertyId}`);
    const property = await tx.get(ref);
    if (!property.exists) throw new HttpsError("not-found", "Property not found.");
    if (ownerOnly && property.get("ownerId") !== actorId)
      throw new HttpsError(
        "permission-denied",
        "You can only manage booking for your own property.",
      );
    if (ownerOnly && property.get("inventoryVersion") !== 2)
      throw new HttpsError(
        "failed-precondition",
        "Admin must activate individual-unit inventory before you can pause or resume bookings.",
      );
    const types = await tx.get(db.collection("unitTypes").where("propertyId", "==", propertyId));
    if (unitId) {
      documentIdSchema.parse(unitId);
      const unitRef = db.doc(`propertyUnits/${unitId}`);
      const unit = await tx.get(unitRef);
      if (
        !unit.exists ||
        unit.get("propertyId") !== propertyId ||
        unit.get("ownerId") !== property.get("ownerId")
      )
        throw new HttpsError("permission-denied", "Unit does not belong to this property.");
      if (!["available", "maintenance"].includes(unit.get("status")))
        throw new HttpsError(
          "failed-precondition",
          "Blocked or inactive units must be reviewed separately.",
        );
      if (enabled) {
        if (property.get("individualUnitBookingEnabled") !== true)
          throw new HttpsError(
            "failed-precondition",
            "Enable booking for the property before resuming this unit.",
          );
        validateUnitBookingActivation(
          property.data(),
          types.docs.map((doc) => ({ ...doc.data(), id: doc.id })),
          [{ ...unit.data(), id: unit.id }],
          propertyId,
        );
        if (
          !types.docs.some(
            (type) => type.id === unit.get("unitTypeId") && type.get("bookingEnabled") === true,
          )
        )
          throw new HttpsError("failed-precondition", "Unit type booking must be enabled first.");
      }
      const status = enabled ? "available" : "maintenance";
      if (unit.get("status") === status) return { ok: true };
      const now = FieldValue.serverTimestamp();
      tx.update(unitRef, { status, updatedAt: now, updatedBy: actorId });
      tx.create(db.collection("auditLogs").doc(), {
        action: "individual_unit_booking_toggle",
        actorId,
        propertyId,
        unitId,
        enabled,
        previousStatus: unit.get("status"),
        createdAt: now,
      });
      return { ok: true };
    }
    if (enabled) {
      const units = await tx.get(
        db.collection("propertyUnits").where("propertyId", "==", propertyId),
      );
      const bookings = await tx.get(
        db.collection("bookings").where("propertyId", "==", propertyId),
      );
      if (
        bookings.docs.some(
          (doc) =>
            doc.get("inventoryVersion") !== 2 &&
            ![
              "expired",
              "cancelled",
              "cancelled_by_guest",
              "cancelled_by_owner",
              "rejected",
              "completed",
              "refunded",
            ].includes(doc.get("status")),
        )
      )
        throw new HttpsError(
          "failed-precondition",
          "Resolve existing property-level bookings before enabling unit booking.",
        );
      validateUnitBookingActivation(
        property.data(),
        types.docs.map((doc) => ({ ...doc.data(), id: doc.id })),
        units.docs.map((doc) => ({ ...doc.data(), id: doc.id })),
        propertyId,
      );
    }
    const now = FieldValue.serverTimestamp();
    tx.update(ref, {
      individualUnitBookingEnabled: enabled,
      ...(enabled ? { inventoryVersion: 2 } : {}),
      updatedAt: now,
    });
    for (const type of types.docs) {
      if (type.get("inventoryMode") === "individual_units")
        tx.update(type.ref, { bookingEnabled: enabled, updatedAt: now });
    }
    tx.create(db.collection("auditLogs").doc(), {
      action: "unit_booking_toggle",
      propertyId,
      actorId,
      enabled,
      previousEnabled: property.get("individualUnitBookingEnabled") === true,
      createdAt: now,
    });
    return { ok: true };
  });
}

export const ownerUnitBookingControl = onCall({ region: "asia-south1" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to continue.");
  const actor = await getAuth().getUser(request.auth.uid);
  if (
    actor.disabled ||
    !request.auth.token.auth_time ||
    request.auth.token.auth_time * 1000 < Date.parse(actor.tokensValidAfterTime ?? "1970-01-01")
  )
    throw new HttpsError("permission-denied", "An active session is required.");
  const input = z
    .object({
      propertyId: documentIdSchema,
      enabled: z.boolean(),
      unitId: documentIdSchema.optional(),
    })
    .strict()
    .safeParse(request.data);
  if (!input.success)
    throw new HttpsError("invalid-argument", "Property and booking state are required.");
  return setUnitBookingEnabled(
    getFirestore(),
    actor.uid,
    input.data.propertyId,
    input.data.enabled,
    true,
    input.data.unitId,
  );
});
