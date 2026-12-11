"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.manageUnitCatalogue = exports.UnitCatalogue = void 0;
exports.catalogueTransport = catalogueTransport;
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const zod_1 = require("zod");
const validation_js_1 = require("./domain/validation.js");
/** Internal server repository. Actor must be verified by the callable boundary. */
class UnitCatalogue {
    constructor(db, actor) {
        this.db = db;
        this.actor = actor;
        if (!actor.uid)
            throw new https_1.HttpsError("unauthenticated", "Sign in to manage units.");
    }
    assertOwner(property) {
        if (!property.exists)
            throw new https_1.HttpsError("not-found", "Property not found.");
        if (property.get("ownerId") !== this.actor.uid)
            throw new https_1.HttpsError("permission-denied", "Property ownership required.");
    }
    async validatePropertyOwnership(propertyId) {
        validation_js_1.documentIdSchema.parse(propertyId);
        this.assertOwner(await this.db.doc(`properties/${propertyId}`).get());
    }
    async write(collection, input, id, expectedVersion, deactivate = false) {
        if (id)
            validation_js_1.documentIdSchema.parse(id);
        const ref = id ? this.db.collection(collection).doc(id) : this.db.collection(collection).doc();
        const audit = this.db.collection("auditLogs").doc();
        return this.db.runTransaction(async (tx) => {
            const old = id ? await tx.get(ref) : undefined;
            if (id && !old?.exists)
                throw new https_1.HttpsError("not-found", "Catalogue record not found.");
            const previous = old?.data();
            if (previous && (previous.version !== expectedVersion || previous.schemaVersion !== 2))
                throw new https_1.HttpsError("failed-precondition", "Refresh the record, or migrate the legacy unit first.");
            const fields = Object.keys(collection === "unitTypes"
                ? validation_js_1.unitTypeCreationSchema.shape
                : validation_js_1.individualUnitCreationSchema.shape);
            const candidate = deactivate
                ? {
                    ...Object.fromEntries(Object.entries(previous ?? {}).filter(([key]) => fields.includes(key))),
                    status: "inactive",
                }
                : input;
            // Full validated updates merge with stored data, preserving unknown historical fields.
            const value = collection === "unitTypes"
                ? validation_js_1.unitTypeCreationSchema.parse(candidate)
                : validation_js_1.individualUnitCreationSchema.parse(candidate);
            if (previous &&
                (previous.propertyId !== value.propertyId ||
                    (collection === "propertyUnits" &&
                        previous.unitTypeId !== value.unitTypeId) ||
                    (collection === "unitTypes" &&
                        previous.inventoryMode !== value.inventoryMode))) {
                throw new https_1.HttpsError("failed-precondition", "Catalogue parent and inventory mode are immutable.");
            }
            const property = await tx.get(this.db.doc(`properties/${value.propertyId}`));
            this.assertOwner(property);
            if (property.get("inventoryVersion") === 2 || property.get("migrationLock"))
                throw new https_1.HttpsError("failed-precondition", "Live inventory changes require the allocation engine.");
            if (collection === "propertyUnits") {
                const unit = value;
                const parent = await tx.get(this.db.doc(`unitTypes/${unit.unitTypeId}`));
                if (!parent.exists ||
                    parent.get("propertyId") !== unit.propertyId ||
                    parent.get("ownerId") !== this.actor.uid ||
                    parent.get("inventoryMode") !== "individual_units")
                    throw new https_1.HttpsError("failed-precondition", "Invalid unit type relationship.");
                if (unit.maxGuests > parent.get("maxGuests"))
                    throw new https_1.HttpsError("invalid-argument", "Unit capacity exceeds its type.");
                if (unit.status === "available" && parent.get("status") !== "active")
                    throw new https_1.HttpsError("failed-precondition", "Unit type is inactive.");
            }
            else if (previous && value.maxGuests < previous.maxGuests) {
                // Until allocation-aware edits exist, reductions cannot invalidate existing child units.
                throw new https_1.HttpsError("failed-precondition", "Capacity reductions require allocation-aware validation.");
            }
            const now = firestore_1.Timestamp.now();
            const record = {
                ...value,
                ownerId: this.actor.uid,
                schemaVersion: 2,
                bookingEnabled: false,
                version: (previous?.version ?? 0) + 1,
                createdAt: previous?.createdAt ?? now,
                createdBy: previous?.createdBy ?? this.actor.uid,
                updatedAt: now,
                updatedBy: this.actor.uid,
            };
            // merge retains unknown historical fields. No delete operation exists.
            tx.set(ref, record, { merge: true });
            tx.create(audit, {
                actorId: this.actor.uid,
                action: `${collection}.${deactivate ? "deactivate" : id ? "update" : "create"}`,
                targetType: collection,
                targetId: ref.id,
                propertyId: value.propertyId,
                previousVersion: previous?.version ?? null,
                version: record.version,
                status: "active",
                createdAt: now,
                updatedAt: now,
            });
            return { ...record, id: ref.id };
        });
    }
    createUnitType(input) {
        return this.write("unitTypes", validation_js_1.unitTypeCreationSchema.parse(input));
    }
    updateUnitType(id, input, version) {
        return this.write("unitTypes", validation_js_1.unitTypeCreationSchema.parse(input), id, version);
    }
    deactivateUnitType(id, version) {
        return this.write("unitTypes", {}, id, version, true);
    }
    createIndividualUnit(input) {
        return this.write("propertyUnits", validation_js_1.individualUnitCreationSchema.parse(input));
    }
    updateIndividualUnit(id, input, version) {
        return this.write("propertyUnits", validation_js_1.individualUnitCreationSchema.parse(input), id, version);
    }
    deactivateIndividualUnit(id, version) {
        return this.write("propertyUnits", {}, id, version, true);
    }
    async listUnitTypes(propertyId) {
        await this.validatePropertyOwnership(propertyId);
        const result = await this.db
            .collection("unitTypes")
            .where("propertyId", "==", propertyId)
            .get();
        return result.docs
            .filter((doc) => doc.get("ownerId") === this.actor.uid)
            .map((doc) => ({ ...doc.data(), id: doc.id }));
    }
    async listIndividualUnits(propertyId, unitTypeId) {
        await this.validatePropertyOwnership(propertyId);
        validation_js_1.documentIdSchema.parse(unitTypeId);
        const parent = await this.db.doc(`unitTypes/${unitTypeId}`).get();
        if (!parent.exists ||
            parent.get("propertyId") !== propertyId ||
            parent.get("ownerId") !== this.actor.uid)
            throw new https_1.HttpsError("permission-denied", "Invalid unit type relationship.");
        const result = await this.db
            .collection("propertyUnits")
            .where("unitTypeId", "==", unitTypeId)
            .get();
        return result.docs
            .filter((doc) => doc.get("propertyId") === propertyId && doc.get("ownerId") === this.actor.uid)
            .map((doc) => ({ ...doc.data(), id: doc.id }));
    }
    async getAvailableUnits(propertyId, unitTypeId, dates) {
        validation_js_1.dateRangeSchema.parse(dates);
        const units = await this.listIndividualUnits(propertyId, unitTypeId);
        return {
            status: "allocation_engine_required",
            bookable: false,
            availableQuantity: null,
            units: [],
            catalogueCandidates: units.filter((unit) => unit.status === "available"),
        };
    }
}
exports.UnitCatalogue = UnitCatalogue;
const command = zod_1.z
    .object({
    action: zod_1.z.enum([
        "createUnitType",
        "updateUnitType",
        "deactivateUnitType",
        "createIndividualUnit",
        "updateIndividualUnit",
        "deactivateIndividualUnit",
        "listUnitTypes",
        "listIndividualUnits",
        "getAvailableUnits",
    ]),
    id: validation_js_1.documentIdSchema.optional(),
    version: zod_1.z.number().int().positive().optional(),
    propertyId: validation_js_1.documentIdSchema.optional(),
    unitTypeId: validation_js_1.documentIdSchema.optional(),
    input: zod_1.z.unknown().optional(),
    dates: validation_js_1.dateRangeSchema.optional(),
})
    .strict();
exports.manageUnitCatalogue = (0, https_1.onCall)({ region: "asia-south1" }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in to manage units.");
    try {
        const user = await (0, auth_1.getAuth)().getUser(request.auth.uid);
        const roles = Array.from(new Set([
            ...(Array.isArray(user.customClaims?.roles) ? user.customClaims.roles : []),
            ...(user.customClaims?.role ? [user.customClaims.role] : []),
        ]));
        if (user.disabled ||
            !roles.includes("owner") ||
            !request.auth.token.auth_time ||
            request.auth.token.auth_time * 1000 < Date.parse(user.tokensValidAfterTime ?? "1970-01-01"))
            throw new https_1.HttpsError("permission-denied", "An active owner session is required.");
        const value = command.parse(request.data);
        const service = new UnitCatalogue((0, firestore_1.getFirestore)(), { uid: user.uid });
        const id = () => validation_js_1.documentIdSchema.parse(value.id);
        const version = () => zod_1.z.number().int().positive().parse(value.version);
        const result = await (async () => {
            switch (value.action) {
                case "createUnitType":
                    return await service.createUnitType(validation_js_1.unitTypeCreationSchema.parse(value.input));
                case "updateUnitType":
                    return await service.updateUnitType(id(), validation_js_1.unitTypeCreationSchema.parse(value.input), version());
                case "deactivateUnitType":
                    return await service.deactivateUnitType(id(), version());
                case "createIndividualUnit":
                    return await service.createIndividualUnit(validation_js_1.individualUnitCreationSchema.parse(value.input));
                case "updateIndividualUnit":
                    return await service.updateIndividualUnit(id(), validation_js_1.individualUnitCreationSchema.parse(value.input), version());
                case "deactivateIndividualUnit":
                    return await service.deactivateIndividualUnit(id(), version());
                case "listUnitTypes":
                    return await service.listUnitTypes(validation_js_1.documentIdSchema.parse(value.propertyId));
                case "listIndividualUnits":
                    return await service.listIndividualUnits(validation_js_1.documentIdSchema.parse(value.propertyId), validation_js_1.documentIdSchema.parse(value.unitTypeId));
                case "getAvailableUnits":
                    return await service.getAvailableUnits(validation_js_1.documentIdSchema.parse(value.propertyId), validation_js_1.documentIdSchema.parse(value.unitTypeId), validation_js_1.dateRangeSchema.parse(value.dates));
            }
        })();
        return catalogueTransport(result);
    }
    catch (error) {
        if (error instanceof https_1.HttpsError)
            throw error;
        if (error instanceof zod_1.z.ZodError)
            throw new https_1.HttpsError("invalid-argument", "Invalid catalogue request.", error.flatten());
        throw new https_1.HttpsError("internal", "Catalogue request could not be completed. Retry safely after refreshing the record.");
    }
});
/** Callable transport uses documented ISO UTC timestamps, never SDK object internals. */
function catalogueTransport(value) {
    if (value instanceof firestore_1.Timestamp)
        return value.toDate().toISOString();
    if (Array.isArray(value))
        return value.map(catalogueTransport);
    if (value && typeof value === "object")
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, catalogueTransport(item)]));
    return value;
}
