import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/https";
import { z } from "zod";
import { documentIdSchema } from "./domain/validation.js";
import { unitDetailsSchema, projectUnitDetails, canEditUnitDetails } from "./domain/unitDetails.js";

export const unitDetails = onCall({ region: "asia-south1" }, async (request) => {
  const command = z
    .discriminatedUnion("action", [
      z.object({ action: z.literal("list"), propertyId: documentIdSchema }).strict(),
      z
        .object({
          action: z.literal("update"),
          propertyId: documentIdSchema,
          unitId: documentIdSchema,
          version: z.number().int().nonnegative(),
          details: unitDetailsSchema,
        })
        .strict(),
    ])
    .safeParse(request.data);
  if (!command.success) throw new HttpsError("invalid-argument", "Check the unit details.");
  const input = command.data;
  const db = getFirestore();
  if (input.action === "list") {
    let property = await db.doc(`properties/${input.propertyId}`).get();
    let actualPropertyId = input.propertyId;
    if (!property.exists) {
      const bySlug = await db
        .collection("properties")
        .where("slug", "==", input.propertyId)
        .limit(1)
        .get();
      if (!bySlug.empty) {
        property = bySlug.docs[0];
        actualPropertyId = property.id;
      }
    }
    if (
      !property.exists ||
      property.get("status") !== "published" ||
      property.get("approvalStatus") !== "approved"
    )
      throw new HttpsError("not-found", "Property is unavailable.");
    const units = await db
      .collection("propertyUnits")
      .where("propertyId", "==", actualPropertyId)
      .limit(100)
      .get();
    const types = await db
      .collection("unitTypes")
      .where("propertyId", "==", actualPropertyId)
      .get();
    const submittedUnits = Array.isArray(property.get("units"))
      ? (property.get("units") as Record<string, unknown>[])
      : [];
    const catalogue = units.docs.flatMap((unit) => {
      const submitted = submittedUnits.find((item) => item.name === unit.get("name"));
      const type = types.docs.find((type) => type.id === unit.get("unitTypeId"));
      const maxGuests = Number(
        unit.get("maxGuests") ?? type?.get("maxGuests") ?? submitted?.maxGuests,
      );
      const pricePerNight = Number(
        unit.get("priceOverride") ?? type?.get("pricePerNight") ?? submitted?.pricePerNight,
      );
      if (
        !Number.isFinite(maxGuests) ||
        maxGuests < 1 ||
        !Number.isFinite(pricePerNight) ||
        pricePerNight <= 0
      )
        return [];
      // Keep display quantity aligned while older records are migrated independently.
      const quantities = [unit.get("quantity"), type?.get("quantity"), submitted?.quantity]
        .map(Number)
        .filter((value) => Number.isInteger(value) && value > 0);
      const quantity = Math.max(...quantities, 1);
      const detailsSource = unit.data();
      if (
        (!Array.isArray(detailsSource.images) || detailsSource.images.length === 0) &&
        Array.isArray(type?.get("images"))
      ) {
        detailsSource.images = type?.get("images");
      }
      return [
        {
          id: unit.id,
          unitId: unit.id,
          unitTypeId: String(unit.get("unitTypeId") ?? unit.id),
          ...projectUnitDetails(detailsSource),
          maxGuests,
          pricePerNight,
          quantity: Number.isInteger(quantity) && quantity > 0 ? quantity : 1,
        },
      ];
    });
    if (catalogue.length || !submittedUnits.length) return { units: catalogue };
    return {
      units: submittedUnits
        .map((item, index) => ({
          id: `submitted-${index}`,
          ...projectUnitDetails(item),
          maxGuests: Number(item.maxGuests),
          pricePerNight: Number(item.pricePerNight),
          quantity: Math.max(1, Number(item.quantity ?? 1)),
        }))
        .filter(
          (unit) =>
            Number.isFinite(unit.maxGuests) &&
            unit.maxGuests > 0 &&
            Number.isFinite(unit.pricePerNight) &&
            unit.pricePerNight > 0,
        ),
    };
  }
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to edit units.");
  const actor = await getAuth().getUser(request.auth.uid);
  if (
    actor.disabled ||
    !request.auth.token.auth_time ||
    request.auth.token.auth_time * 1000 < Date.parse(actor.tokensValidAfterTime ?? "1970-01-01")
  )
    throw new HttpsError("permission-denied", "An active session is required.");
  return db.runTransaction(async (tx) => {
    const property = await tx.get(db.doc(`properties/${input.propertyId}`));
    const ref = db.doc(`propertyUnits/${input.unitId}`);
    const unit = await tx.get(ref);
    if (
      !property.exists ||
      !unit.exists ||
      !canEditUnitDetails(
        actor.uid,
        actor.customClaims?.role,
        property.get("ownerId"),
        unit.get("ownerId"),
        input.propertyId,
        unit.get("propertyId"),
      )
    )
      throw new HttpsError(
        "permission-denied",
        "Only the property owner or Super Admin can edit this unit.",
      );
    if ((unit.get("detailsVersion") ?? 0) !== input.version)
      throw new HttpsError(
        "aborted",
        "Unit details changed. Close the editor and reopen it before saving.",
      );
    const now = FieldValue.serverTimestamp();
    const unitTypeId = unit.get("unitTypeId");
    const unitTypeRef =
      typeof unitTypeId === "string" && unitTypeId.length > 0
        ? db.doc(`unitTypes/${unitTypeId}`)
        : null;
    const unitType = unitTypeRef ? await tx.get(unitTypeRef) : null;
    const previousName = String(unit.get("name") ?? "");
    const submittedUnits = Array.isArray(property.get("units"))
      ? (property.get("units") as Record<string, unknown>[])
      : null;
    const submittedUnitUpdates = submittedUnits?.map((item) =>
      item.name === previousName
        ? { ...item, name: input.details.name, quantity: input.details.quantity }
        : item,
    );
    tx.update(ref, {
      ...input.details,
      detailsVersion: input.version + 1,
      updatedAt: now,
      updatedBy: actor.uid,
    });
    if (unitTypeRef && unitType?.exists)
      tx.update(unitTypeRef, {
        name: input.details.name,
        quantity: input.details.quantity,
        updatedAt: now,
        updatedBy: actor.uid,
      });
    if (
      submittedUnits &&
      submittedUnitUpdates?.some((item, index) => item !== submittedUnits[index])
    )
      tx.update(property.ref, { units: submittedUnitUpdates, updatedAt: now });
    tx.create(db.collection("auditLogs").doc(), {
      action: "unit_details_update",
      propertyId: input.propertyId,
      unitId: input.unitId,
      actorId: actor.uid,
      createdAt: FieldValue.serverTimestamp(),
    });
    return { ok: true };
  });
});
