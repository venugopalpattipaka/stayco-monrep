"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.planUnitInventory = planUnitInventory;
exports.setupUnitInventory = setupUnitInventory;
const node_crypto_1 = require("node:crypto");
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const zod_1 = require("zod");
const submittedUnits_js_1 = require("./domain/submittedUnits.js");
const validation_js_1 = require("./domain/validation.js");
const unitBookingControl_js_1 = require("./unitBookingControl.js");
function planUnitInventory(propertyId, property, cancellationPolicy) {
    validation_js_1.documentIdSchema.parse(propertyId);
    const policy = zod_1.z.enum(["flexible", "moderate", "strict"]).parse(cancellationPolicy);
    const submitted = submittedUnits_js_1.submittedUnitsSchema.parse(property.units);
    const ownerId = validation_js_1.documentIdSchema.parse(property.ownerId);
    const cleaningFee = zod_1.z
        .number()
        .nonnegative()
        .max(10000000)
        .parse(property.cleaningFee ?? 0);
    const types = submitted.map((unit, index) => ({
        id: `setup_${(0, node_crypto_1.createHash)("sha256").update(`${propertyId}:${index}`).digest("hex").slice(0, 32)}`,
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
    (0, unitBookingControl_js_1.validateUnitBookingActivation)({ ...property, cancellationPolicy: policy }, types, units, propertyId);
    return { types, units, policy };
}
async function setupUnitInventory(db, actorId, propertyId, cancellationPolicy) {
    validation_js_1.documentIdSchema.parse(propertyId);
    if (((0, app_1.getApp)().options.projectId ?? process.env.GCLOUD_PROJECT) !== "stayo-staging")
        throw new https_1.HttpsError("failed-precondition", "Inventory setup is restricted to staging.");
    return db.runTransaction(async (tx) => {
        const ref = db.doc(`properties/${propertyId}`);
        const property = await tx.get(ref);
        if (!property.exists)
            throw new https_1.HttpsError("not-found", "Property not found.");
        const marker = db.doc(`auditLogs/unit_setup_${propertyId}`);
        const previous = await tx.get(marker);
        if (previous.exists) {
            if (previous.get("cancellationPolicy") !== cancellationPolicy)
                throw new https_1.HttpsError("failed-precondition", "Inventory was already configured with another policy. Use the property editor.");
            return { ok: true }; // Retries must not re-enable units paused for maintenance.
        }
        const types = await tx.get(db.collection("unitTypes").where("propertyId", "==", propertyId));
        const units = await tx.get(db.collection("propertyUnits").where("propertyId", "==", propertyId));
        if (!types.empty || !units.empty || property.get("inventoryVersion") === 2)
            throw new https_1.HttpsError("failed-precondition", "Existing inventory requires review; setup will not overwrite it.");
        for (const collection of ["bookings", "bookingHolds", "inventoryHolds"]) {
            const records = await tx.get(db.collection(collection).where("propertyId", "==", propertyId));
            if (records.docs.some((record) => ![
                "expired",
                "cancelled",
                "cancelled_by_guest",
                "cancelled_by_owner",
                "rejected",
                "completed",
                "refunded",
                "released",
            ].includes(record.get("status"))))
                throw new https_1.HttpsError("failed-precondition", "Resolve existing bookings and holds before setting up units.");
        }
        let plan;
        try {
            plan = planUnitInventory(propertyId, property.data() ?? {}, cancellationPolicy);
        }
        catch (error) {
            if (error instanceof https_1.HttpsError)
                throw error;
            throw new https_1.HttpsError("failed-precondition", "Correct submitted units, owner, pricing and cancellation policy before setup.");
        }
        const now = firestore_1.FieldValue.serverTimestamp();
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
