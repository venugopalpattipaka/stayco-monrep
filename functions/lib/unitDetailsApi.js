"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.unitDetails = void 0;
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const zod_1 = require("zod");
const validation_js_1 = require("./domain/validation.js");
const unitDetails_js_1 = require("./domain/unitDetails.js");
exports.unitDetails = (0, https_1.onCall)({ region: "asia-south1" }, async (request) => {
    const command = zod_1.z
        .discriminatedUnion("action", [
        zod_1.z.object({ action: zod_1.z.literal("list"), propertyId: validation_js_1.documentIdSchema }).strict(),
        zod_1.z
            .object({
            action: zod_1.z.literal("update"),
            propertyId: validation_js_1.documentIdSchema,
            unitId: validation_js_1.documentIdSchema,
            version: zod_1.z.number().int().nonnegative(),
            details: unitDetails_js_1.unitDetailsSchema,
        })
            .strict(),
    ])
        .safeParse(request.data);
    if (!command.success)
        throw new https_1.HttpsError("invalid-argument", "Check the unit details.");
    const input = command.data;
    const db = (0, firestore_1.getFirestore)();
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
        if (!property.exists ||
            property.get("status") !== "published" ||
            property.get("approvalStatus") !== "approved")
            throw new https_1.HttpsError("not-found", "Property is unavailable.");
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
            ? property.get("units")
            : [];
        const catalogue = units.docs.flatMap((unit) => {
            const submitted = submittedUnits.find((item) => item.name === unit.get("name"));
            const type = types.docs.find((type) => type.id === unit.get("unitTypeId"));
            const maxGuests = Number(unit.get("maxGuests") ?? type?.get("maxGuests") ?? submitted?.maxGuests);
            const pricePerNight = Number(unit.get("priceOverride") ?? type?.get("pricePerNight") ?? submitted?.pricePerNight);
            if (!Number.isFinite(maxGuests) ||
                maxGuests < 1 ||
                !Number.isFinite(pricePerNight) ||
                pricePerNight <= 0)
                return [];
            // Keep display quantity aligned while older records are migrated independently.
            const quantities = [unit.get("quantity"), type?.get("quantity"), submitted?.quantity]
                .map(Number)
                .filter((value) => Number.isInteger(value) && value > 0);
            const quantity = Math.max(...quantities, 1);
            const detailsSource = unit.data();
            if ((!Array.isArray(detailsSource.images) || detailsSource.images.length === 0) &&
                Array.isArray(type?.get("images"))) {
                detailsSource.images = type?.get("images");
            }
            return [
                {
                    id: unit.id,
                    unitId: unit.id,
                    unitTypeId: String(unit.get("unitTypeId") ?? unit.id),
                    ...(0, unitDetails_js_1.projectUnitDetails)(detailsSource),
                    maxGuests,
                    pricePerNight,
                    quantity: Number.isInteger(quantity) && quantity > 0 ? quantity : 1,
                },
            ];
        });
        if (catalogue.length || !submittedUnits.length)
            return { units: catalogue };
        return {
            units: submittedUnits
                .map((item, index) => ({
                id: `submitted-${index}`,
                ...(0, unitDetails_js_1.projectUnitDetails)(item),
                maxGuests: Number(item.maxGuests),
                pricePerNight: Number(item.pricePerNight),
                quantity: Math.max(1, Number(item.quantity ?? 1)),
            }))
                .filter((unit) => Number.isFinite(unit.maxGuests) &&
                unit.maxGuests > 0 &&
                Number.isFinite(unit.pricePerNight) &&
                unit.pricePerNight > 0),
        };
    }
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in to edit units.");
    const actor = await (0, auth_1.getAuth)().getUser(request.auth.uid);
    if (actor.disabled ||
        !request.auth.token.auth_time ||
        request.auth.token.auth_time * 1000 < Date.parse(actor.tokensValidAfterTime ?? "1970-01-01"))
        throw new https_1.HttpsError("permission-denied", "An active session is required.");
    return db.runTransaction(async (tx) => {
        const property = await tx.get(db.doc(`properties/${input.propertyId}`));
        const ref = db.doc(`propertyUnits/${input.unitId}`);
        const unit = await tx.get(ref);
        if (!property.exists ||
            !unit.exists ||
            !(0, unitDetails_js_1.canEditUnitDetails)(actor.uid, actor.customClaims?.role, property.get("ownerId"), unit.get("ownerId"), input.propertyId, unit.get("propertyId")))
            throw new https_1.HttpsError("permission-denied", "Only the property owner or Super Admin can edit this unit.");
        if ((unit.get("detailsVersion") ?? 0) !== input.version)
            throw new https_1.HttpsError("aborted", "Unit details changed. Close the editor and reopen it before saving.");
        const now = firestore_1.FieldValue.serverTimestamp();
        const unitTypeId = unit.get("unitTypeId");
        const unitTypeRef = typeof unitTypeId === "string" && unitTypeId.length > 0
            ? db.doc(`unitTypes/${unitTypeId}`)
            : null;
        const unitType = unitTypeRef ? await tx.get(unitTypeRef) : null;
        const previousName = String(unit.get("name") ?? "");
        const submittedUnits = Array.isArray(property.get("units"))
            ? property.get("units")
            : null;
        const submittedUnitUpdates = submittedUnits?.map((item) => item.name === previousName
            ? { ...item, name: input.details.name, quantity: input.details.quantity }
            : item);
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
        if (submittedUnits &&
            submittedUnitUpdates?.some((item, index) => item !== submittedUnits[index]))
            tx.update(property.ref, { units: submittedUnitUpdates, updatedAt: now });
        tx.create(db.collection("auditLogs").doc(), {
            action: "unit_details_update",
            propertyId: input.propertyId,
            unitId: input.unitId,
            actorId: actor.uid,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
        return { ok: true };
    });
});
