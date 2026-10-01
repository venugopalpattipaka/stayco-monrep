import { createHash } from "node:crypto";
import { getApp } from "firebase-admin/app";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/https";
import { z } from "zod";
import { submittedUnitsSchema } from "./domain/submittedUnits.js";
import { documentIdSchema } from "./domain/validation.js";
import { validateUnitBookingActivation } from "./unitBookingControl.js";

export function planUnitInventory(
  propertyId: string,
  property: Record<string, unknown>,
  cancellationPolicy: string,
) {
  documentIdSchema.parse(propertyId);
  const policy = z.enum(["flexible", "moderate", "strict"]).parse(cancellationPolicy);
  const submitted = submittedUnitsSchema.parse(property.units);
  const ownerId = documentIdSchema.parse(property.ownerId);
  const cleaningFee = z
    .number()
    .nonnegative()
    .max(10000000)
    .parse(property.cleaningFee ?? 0);
  const types = submitted.map((unit, index) => ({
    id: `setup_${createHash("sha256").update(`${propertyId}:${index}`).digest("hex").slice(0, 32)}`,
    propertyId,
    ownerId,
    name: unit.name,
    description: "",
    inventoryMode: "individual_units",
    maxGuests: unit.maxGuests,
    baseGuests: unit.maxGuests,
    extraGuestCapacity: 0,
    quantity: unit.quantity,
    pricePerNight: unit.pricePerNight,
    cleaningFee,
    extraGuestPrice: 0,
    securityDeposit: 0,
    beds: [],
    amenities: [],
    images: [],
    status: "active",
    bookingEnabled: true,
    schemaVersion: 2,
  }));
  const units = submitted.map((unit, index) => ({
    ...unit,
    id: types[index].id,
    propertyId,
    ownerId,
    unitTypeId: types[index].id,
    status: "available",
    images: [],
    schemaVersion: 2,
  }));
  validateUnitBookingActivation(
    { ...property, cancellationPolicy: policy },
    types,
    units,
    propertyId,
  );
  return { types, units, policy };
}

export async function setupUnitInventory(
  db: Firestore,
  actorId: string,
  propertyId: string,
  cancellationPolicy: string,
) {
  documentIdSchema.parse(propertyId);
  if ((getApp().options.projectId ?? process.env.GCLOUD_PROJECT) !== "stayo-staging")
    throw new HttpsError("failed-precondition", "Inventory setup is restricted to staging.");
  return db.runTransaction(async (tx) => {
    const ref = db.doc(`properties/${propertyId}`);
    const property = await tx.get(ref);
    if (!property.exists) throw new HttpsError("not-found", "Property not found.");
    const marker = db.doc(`auditLogs/unit_setup_${propertyId}`);
    const previous = await tx.get(marker);
    if (previous.exists) {
      if (previous.get("cancellationPolicy") !== cancellationPolicy)
        throw new HttpsError(
          "failed-precondition",
          "Inventory was already configured with another policy. Use the property editor.",
        );
      return { ok: true }; // Retries must not re-enable units paused for maintenance.
    }
    const types = await tx.get(db.collection("unitTypes").where("propertyId", "==", propertyId));
    const units = await tx.get(
      db.collection("propertyUnits").where("propertyId", "==", propertyId),
    );
    if (!types.empty || !units.empty || property.get("inventoryVersion") === 2)
      throw new HttpsError(
        "failed-precondition",
        "Existing inventory requires review; setup will not overwrite it.",
      );
    for (const collection of ["bookings", "bookingHolds", "inventoryHolds"]) {
      const records = await tx.get(db.collection(collection).where("propertyId", "==", propertyId));
      if (
        records.docs.some(
          (record) =>
            ![
              "expired",
              "cancelled",
              "cancelled_by_guest",
              "cancelled_by_owner",
              "rejected",
              "completed",
              "refunded",
              "released",
            ].includes(record.get("status")),
        )
      )
        throw new HttpsError(
          "failed-precondition",
          "Resolve existing bookings and holds before setting up units.",
        );
    }
    let plan;
    try {
      plan = planUnitInventory(propertyId, property.data() ?? {}, cancellationPolicy);
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      throw new HttpsError(
        "failed-precondition",
        "Correct submitted units, owner, pricing and cancellation policy before setup.",
      );
    }
    const now = FieldValue.serverTimestamp();
    for (const type of plan.types)
      tx.create(db.doc(`unitTypes/${type.id}`), {
        ...type,
        createdAt: now,
        updatedAt: now,
        createdBy: actorId,
      });
    for (const unit of plan.units)
      tx.create(db.doc(`propertyUnits/${unit.id}`), {
        ...unit,
        createdAt: now,
        updatedAt: now,
        createdBy: actorId,
      });
    tx.update(ref, {
      cancellationPolicy: plan.policy,
      inventoryVersion: 2,
      individualUnitBookingEnabled: true,
      updatedAt: now,
    });
    tx.create(marker, {
      action: "setup_individual_inventory",
      actorId,
      propertyId,
      cancellationPolicy: plan.policy,
      previousCancellationPolicy: property.get("cancellationPolicy") ?? null,
      unitIds: plan.units.map((unit) => unit.id),
      createdAt: now,
    });
    return { ok: true };
  });
}
