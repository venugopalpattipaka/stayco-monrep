"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ownerAvailabilityBlock = exports.inventoryCommand = exports.InventoryService = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const zod_1 = require("zod");
const validation_js_1 = require("./domain/validation.js");
const inventoryKey = (propertyId, unitTypeId, unitId, date) => [propertyId, unitTypeId, unitId ?? "pool", date].join("_");
const allocationKey = (bookingId, unitTypeId, unitId, date) => [bookingId, unitTypeId, unitId ?? "pool", date].join("_");
const dates = (checkIn, checkOut) => {
    const result = [];
    for (let cursor = new Date(`${checkIn}T00:00:00Z`), end = new Date(`${checkOut}T00:00:00Z`); cursor < end; cursor.setUTCDate(cursor.getUTCDate() + 1))
        result.push(cursor.toISOString().slice(0, 10));
    if (!result.length && checkIn === checkOut)
        result.push(checkIn);
    return result;
};
const requestSchema = zod_1.z
    .object({
    propertyId: validation_js_1.documentIdSchema,
    unitTypeId: validation_js_1.documentIdSchema,
    unitId: validation_js_1.documentIdSchema.nullable().optional(),
    quantity: zod_1.z.number().int().positive().max(100),
    checkIn: zod_1.z.string(),
    checkOut: zod_1.z.string(),
})
    .strict()
    .superRefine((value, ctx) => {
    const parsed = validation_js_1.dateRangeSchema.safeParse(value);
    if (!parsed.success)
        ctx.addIssue({ code: "custom", path: ["checkOut"], message: "Invalid date range." });
});
/** The only v2 writer for holds, allocations, blocks and releases. */
class InventoryService {
    constructor(db, actor, now = Date.now) {
        this.db = db;
        this.actor = actor;
        this.now = now;
        if (!actor.uid)
            throw new https_1.HttpsError("unauthenticated", "Sign in to continue.");
    }
    readDoc(tx, ref, preloaded) {
        const cached = preloaded?.get(ref.path);
        return cached ? Promise.resolve(cached) : tx.get(ref);
    }
    async assertPropertyAccess(tx, propertyId, ownerOnly = false, preloaded) {
        const property = await this.readDoc(tx, this.db.doc(`properties/${propertyId}`), preloaded);
        if (!property.exists ||
            (ownerOnly &&
                !["super_admin", "operations_admin"].includes(this.actor.role) &&
                (this.actor.role !== "owner" || property.get("ownerId") !== this.actor.uid)))
            throw new https_1.HttpsError("permission-denied", "Property access denied.");
        return property;
    }
    async assertCatalogue(tx, input, reserving = true, preloaded) {
        const [type, unit] = await Promise.all([
            this.readDoc(tx, this.db.doc(`unitTypes/${input.unitTypeId}`), preloaded),
            input.unitId
                ? this.readDoc(tx, this.db.doc(`propertyUnits/${input.unitId}`), preloaded)
                : Promise.resolve(null),
        ]);
        if (!type.exists ||
            type.get("propertyId") !== input.propertyId ||
            (reserving && (type.get("status") !== "active" || type.get("bookingEnabled") !== true)))
            throw new https_1.HttpsError("failed-precondition", "Multi-unit booking is not enabled for this property.");
        if (type.get("inventoryMode") === "quantity" && input.unitId)
            throw new https_1.HttpsError("invalid-argument", "Quantity inventory cannot select a unit.");
        if (type.get("inventoryMode") === "individual_units" && (!input.unitId || input.quantity !== 1))
            throw new https_1.HttpsError("invalid-argument", "Select one individual unit.");
        if (input.unitId) {
            if (!unit ||
                !unit.exists ||
                unit.get("propertyId") !== input.propertyId ||
                unit.get("unitTypeId") !== input.unitTypeId ||
                (reserving && unit.get("status") !== "available"))
                throw new https_1.HttpsError("failed-precondition", "Unit is unavailable.");
        }
        return type;
    }
    async checkAvailability(raw, reader) {
        const input = requestSchema.parse(raw);
        const directReader = reader ?? {
            get: (ref) => ref.get(),
        };
        return this.checkAvailabilityInTransaction(input, directReader);
    }
    async checkAvailabilityInTransaction(raw, tx) {
        const input = requestSchema.parse(raw);
        await this.assertPropertyAccess(tx, input.propertyId);
        const type = await this.assertCatalogue(tx, input);
        const refs = dates(input.checkIn, input.checkOut).map((date) => this.db.doc(`unitInventoryDays/${inventoryKey(input.propertyId, input.unitTypeId, input.unitId ?? null, date)}`));
        const snapshots = await Promise.all(refs.map((ref) => tx.get(ref)));
        const capacity = input.unitId ? 1 : Number(type.get("quantity") ?? 0);
        const availableQuantity = Math.min(capacity, ...snapshots.map((snap) => {
            const value = snap.data() ?? {};
            return (capacity -
                Number(value.bookedQuantity ?? 0) -
                Number(value.heldQuantity ?? 0) -
                Number(value.blockedQuantity ?? 0));
        }));
        return {
            available: availableQuantity >= input.quantity,
            availableQuantity,
            capacity,
            inventoryVersion: 2,
        };
    }
    transact(work, tx) {
        return tx ? work(tx) : this.db.runTransaction(work);
    }
    async createInventoryHold(raw, transaction, preloaded) {
        const input = requestSchema
            .safeExtend({
            bookingId: validation_js_1.documentIdSchema,
            idempotencyKey: zod_1.z.string().min(16).max(128),
            expiresAt: zod_1.z.instanceof(firestore_1.Timestamp),
            renewExpired: zod_1.z.boolean().optional(),
        })
            .parse(raw);
        return this.transact(async (tx) => {
            const holdRef = this.db.doc(`inventoryHolds/${input.bookingId}`);
            const nightsList = dates(input.checkIn, input.checkOut);
            const dayRefs = nightsList.map((date) => this.db.doc(`unitInventoryDays/${inventoryKey(input.propertyId, input.unitTypeId, input.unitId ?? null, date)}`));
            const allocRefs = nightsList.map((date) => this.db.doc(`inventoryAllocations/${allocationKey(input.bookingId, input.unitTypeId, input.unitId ?? null, date)}`));
            const [, hold] = await Promise.all([
                this.assertPropertyAccess(tx, input.propertyId, false, preloaded),
                this.readDoc(tx, holdRef, preloaded),
            ]);
            const identity = JSON.stringify([
                input.propertyId,
                input.unitTypeId,
                input.unitId ?? null,
                input.quantity,
                input.checkIn,
                input.checkOut,
            ]);
            if (hold.exists) {
                if (hold.get("createdBy") !== this.actor.uid &&
                    !["super_admin", "operations_admin"].includes(this.actor.role))
                    throw new https_1.HttpsError("permission-denied", "Hold access denied.");
                if (hold.get("identity") !== identity ||
                    hold.get("idempotencyKey") !== input.idempotencyKey)
                    throw new https_1.HttpsError("already-exists", "This booking already has a different allocation.");
                const expiry = zod_1.z.instanceof(firestore_1.Timestamp).parse(hold.get("expiresAt"));
                const status = zod_1.z.enum(["held", "confirmed", "expired"]).safeParse(hold.get("status"));
                const isExpiredHold = status.success &&
                    (status.data === "expired" || (status.data === "held" && this.now() >= expiry.toMillis()));
                if (!status.success || (isExpiredHold && !input.renewExpired))
                    throw new https_1.HttpsError("failed-precondition", "Inventory hold is no longer active.");
                if (!isExpiredHold) {
                    return {
                        bookingId: input.bookingId,
                        status: status.data,
                        expiresAt: expiry.toDate().toISOString(),
                        inventoryVersion: 2,
                    };
                }
                if (input.expiresAt.toMillis() <= this.now())
                    throw new https_1.HttpsError("invalid-argument", "Hold deadline must be in the future.");
                const [type, daySnaps, allocSnaps] = await Promise.all([
                    this.assertCatalogue(tx, input, true, preloaded),
                    Promise.all(dayRefs.map((r) => this.readDoc(tx, r, preloaded))),
                    Promise.all(allocRefs.map((r) => this.readDoc(tx, r, preloaded))),
                ]);
                const capacity = input.unitId ? 1 : Number(type.get("quantity") ?? 0);
                const needRehold = status.data === "expired";
                if (needRehold &&
                    daySnaps.some((snap) => {
                        const v = snap.data() ?? {};
                        return (Number(v.bookedQuantity ?? 0) +
                            Number(v.heldQuantity ?? 0) +
                            Number(v.blockedQuantity ?? 0) +
                            input.quantity >
                            capacity);
                    }))
                    throw new https_1.HttpsError("aborted", "Inventory is no longer available.");
                tx.update(holdRef, {
                    status: "held",
                    expiresAt: input.expiresAt,
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
                for (let i = 0; i < nightsList.length; i += 1) {
                    if (needRehold) {
                        const v = daySnaps[i].data() ?? {};
                        tx.set(dayRefs[i], {
                            heldQuantity: Number(v.heldQuantity ?? 0) + input.quantity,
                            updatedAt: firestore_1.FieldValue.serverTimestamp(),
                        }, { merge: true });
                    }
                    if (allocSnaps[i].exists) {
                        tx.update(allocRefs[i], {
                            status: "held",
                            expiresAt: input.expiresAt,
                            updatedAt: firestore_1.FieldValue.serverTimestamp(),
                        });
                    }
                    else {
                        tx.create(allocRefs[i], {
                            bookingId: input.bookingId,
                            propertyId: input.propertyId,
                            unitTypeId: input.unitTypeId,
                            unitId: input.unitId ?? null,
                            quantity: input.quantity,
                            date: nightsList[i],
                            status: "held",
                            expiresAt: input.expiresAt,
                            idempotencyKey: input.idempotencyKey,
                            createdAt: firestore_1.FieldValue.serverTimestamp(),
                            updatedAt: firestore_1.FieldValue.serverTimestamp(),
                        });
                    }
                }
                return {
                    bookingId: input.bookingId,
                    status: "held",
                    expiresAt: input.expiresAt.toDate().toISOString(),
                    inventoryVersion: 2,
                };
            }
            if (input.expiresAt.toMillis() <= this.now())
                throw new https_1.HttpsError("invalid-argument", "Hold deadline must be in the future.");
            const [type, snapshots, allocationSnapshots] = await Promise.all([
                this.assertCatalogue(tx, input, true, preloaded),
                Promise.all(dayRefs.map((ref) => this.readDoc(tx, ref, preloaded))),
                Promise.all(allocRefs.map((ref) => this.readDoc(tx, ref, preloaded))),
            ]);
            const capacity = input.unitId ? 1 : Number(type.get("quantity") ?? 0);
            if (allocationSnapshots.some((snap) => snap.exists))
                throw new https_1.HttpsError("already-exists", "Existing allocations require reconciliation.");
            if (snapshots.some((snap) => {
                const value = snap.data() ?? {};
                return (Number(value.bookedQuantity ?? 0) +
                    Number(value.heldQuantity ?? 0) +
                    Number(value.blockedQuantity ?? 0) +
                    input.quantity >
                    capacity);
            }))
                throw new https_1.HttpsError("aborted", "Inventory is no longer available.");
            tx.create(holdRef, {
                ...input,
                unitId: input.unitId ?? null,
                identity,
                status: "held",
                createdBy: this.actor.uid,
                createdAt: firestore_1.FieldValue.serverTimestamp(),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            });
            for (const [index, ref] of dayRefs.entries()) {
                const value = snapshots[index].data() ?? {};
                const allocation = allocRefs[index];
                const existing = allocationSnapshots[index];
                if (existing.exists) {
                    const existingValue = existing.data() ?? {};
                    if (existingValue.bookingId === input.bookingId &&
                        existingValue.idempotencyKey === input.idempotencyKey &&
                        ["held", "confirmed"].includes(String(existingValue.status)))
                        continue;
                    throw new https_1.HttpsError("already-exists", "This booking request already has a different allocation.");
                }
                tx.set(ref, {
                    propertyId: input.propertyId,
                    unitTypeId: input.unitTypeId,
                    unitId: input.unitId ?? null,
                    date: nightsList[index],
                    capacity,
                    heldQuantity: Number(value.heldQuantity ?? 0) + input.quantity,
                    bookedQuantity: Number(value.bookedQuantity ?? 0),
                    blockedQuantity: Number(value.blockedQuantity ?? 0),
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                }, { merge: true });
                tx.create(allocation, {
                    bookingId: input.bookingId,
                    propertyId: input.propertyId,
                    unitTypeId: input.unitTypeId,
                    unitId: input.unitId ?? null,
                    quantity: input.quantity,
                    date: nightsList[index],
                    status: "held",
                    expiresAt: input.expiresAt,
                    idempotencyKey: input.idempotencyKey,
                    createdAt: firestore_1.FieldValue.serverTimestamp(),
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
            }
            return {
                bookingId: input.bookingId,
                status: "held",
                expiresAt: input.expiresAt.toDate().toISOString(),
                inventoryVersion: 2,
            };
        }, transaction);
    }
    async createInventoryHolds(raw, transaction, preloaded) {
        const inputs = raw.map((value) => requestSchema
            .safeExtend({
            bookingId: validation_js_1.documentIdSchema,
            idempotencyKey: zod_1.z.string().min(16).max(128),
            expiresAt: zod_1.z.instanceof(firestore_1.Timestamp),
            renewExpired: zod_1.z.boolean().optional(),
        })
            .parse(value));
        return this.transact(async (tx) => {
            if (!inputs.length)
                throw new https_1.HttpsError("invalid-argument", "Select at least one unit.");
            if (inputs.some((input) => input.propertyId !== inputs[0].propertyId))
                throw new https_1.HttpsError("invalid-argument", "All selected units must belong to one property.");
            if (inputs.some((input) => input.expiresAt.toMillis() <= this.now()))
                throw new https_1.HttpsError("invalid-argument", "Hold deadline must be in the future.");
            const datesByInput = inputs.map((input) => dates(input.checkIn, input.checkOut));
            const holdRefs = inputs.map((input) => this.db.doc(`inventoryHolds/${input.bookingId}`));
            const dayRefs = inputs.map((input, index) => datesByInput[index].map((date) => this.db.doc(`unitInventoryDays/${inventoryKey(input.propertyId, input.unitTypeId, input.unitId ?? null, date)}`)));
            const allocationRefs = inputs.map((input, index) => datesByInput[index].map((date) => this.db.doc(`inventoryAllocations/${allocationKey(input.bookingId, input.unitTypeId, input.unitId ?? null, date)}`)));
            const [, types, holds, daySnapshots, allocationSnapshots] = await Promise.all([
                this.assertPropertyAccess(tx, inputs[0].propertyId, false, preloaded),
                Promise.all(inputs.map((input) => this.assertCatalogue(tx, input, true, preloaded))),
                Promise.all(holdRefs.map((ref) => this.readDoc(tx, ref, preloaded))),
                Promise.all(dayRefs.flat().map((ref) => this.readDoc(tx, ref, preloaded))),
                Promise.all(allocationRefs.flat().map((ref) => this.readDoc(tx, ref, preloaded))),
            ]);
            let dayOffset = 0;
            let allocationOffset = 0;
            const renewalModes = inputs.map((input, index) => {
                const holdSnap = holds[index];
                const capacity = input.unitId ? 1 : Number(types[index].get("quantity") ?? 0);
                let mode = "new";
                if (holdSnap.exists) {
                    const identity = JSON.stringify([
                        input.propertyId,
                        input.unitTypeId,
                        input.unitId ?? null,
                        input.quantity,
                        input.checkIn,
                        input.checkOut,
                    ]);
                    const holdStatus = String(holdSnap.get("status") ?? "");
                    if (!input.renewExpired ||
                        holdSnap.get("identity") !== identity ||
                        holdSnap.get("idempotencyKey") !== input.idempotencyKey ||
                        !["held", "expired"].includes(holdStatus)) {
                        throw new https_1.HttpsError("already-exists", "Existing allocations require reconciliation.");
                    }
                    mode = holdStatus === "expired" ? "rehold_expired" : "extend_held";
                }
                else if (datesByInput[index].some((_, dateIndex) => allocationSnapshots[allocationOffset + dateIndex].exists)) {
                    throw new https_1.HttpsError("already-exists", "Existing allocations require reconciliation.");
                }
                if (mode !== "extend_held") {
                    datesByInput[index].forEach((_, dateIndex) => {
                        const value = daySnapshots[dayOffset + dateIndex].data() ?? {};
                        if (Number(value.bookedQuantity ?? 0) +
                            Number(value.heldQuantity ?? 0) +
                            Number(value.blockedQuantity ?? 0) +
                            input.quantity > capacity)
                            throw new https_1.HttpsError("aborted", "One or more selected units are no longer available.");
                    });
                }
                dayOffset += datesByInput[index].length;
                allocationOffset += datesByInput[index].length;
                return mode;
            });
            dayOffset = 0;
            allocationOffset = 0;
            for (let inputIndex = 0; inputIndex < inputs.length; inputIndex += 1) {
                const input = inputs[inputIndex];
                const holdRef = holdRefs[inputIndex];
                const mode = renewalModes[inputIndex];
                const identity = JSON.stringify([
                    input.propertyId,
                    input.unitTypeId,
                    input.unitId ?? null,
                    input.quantity,
                    input.checkIn,
                    input.checkOut,
                ]);
                if (mode === "new") {
                    tx.create(holdRef, {
                        ...input,
                        unitId: input.unitId ?? null,
                        identity,
                        status: "held",
                        createdBy: this.actor.uid,
                        createdAt: firestore_1.FieldValue.serverTimestamp(),
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                }
                else {
                    tx.update(holdRef, {
                        status: "held",
                        expiresAt: input.expiresAt,
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                }
                const capacity = input.unitId ? 1 : Number(types[inputIndex].get("quantity") ?? 0);
                datesByInput[inputIndex].forEach((date, dateIndex) => {
                    if (mode !== "extend_held") {
                        const value = daySnapshots[dayOffset + dateIndex].data() ?? {};
                        tx.set(dayRefs[inputIndex][dateIndex], {
                            propertyId: input.propertyId,
                            unitTypeId: input.unitTypeId,
                            unitId: input.unitId ?? null,
                            date,
                            capacity,
                            heldQuantity: Number(value.heldQuantity ?? 0) + input.quantity,
                            bookedQuantity: Number(value.bookedQuantity ?? 0),
                            blockedQuantity: Number(value.blockedQuantity ?? 0),
                            updatedAt: firestore_1.FieldValue.serverTimestamp(),
                        }, { merge: true });
                    }
                    const allocSnap = allocationSnapshots[allocationOffset + dateIndex];
                    if (allocSnap.exists) {
                        tx.update(allocationRefs[inputIndex][dateIndex], {
                            status: "held",
                            expiresAt: input.expiresAt,
                            updatedAt: firestore_1.FieldValue.serverTimestamp(),
                        });
                    }
                    else {
                        tx.create(allocationRefs[inputIndex][dateIndex], {
                            bookingId: input.bookingId,
                            propertyId: input.propertyId,
                            unitTypeId: input.unitTypeId,
                            unitId: input.unitId ?? null,
                            quantity: input.quantity,
                            date,
                            status: "held",
                            expiresAt: input.expiresAt,
                            idempotencyKey: input.idempotencyKey,
                            createdAt: firestore_1.FieldValue.serverTimestamp(),
                            updatedAt: firestore_1.FieldValue.serverTimestamp(),
                        });
                    }
                });
                dayOffset += datesByInput[inputIndex].length;
                allocationOffset += datesByInput[inputIndex].length;
            }
            return inputs.map((input) => ({
                bookingId: input.bookingId,
                status: "held",
                expiresAt: input.expiresAt.toDate().toISOString(),
                inventoryVersion: 2,
            }));
        }, transaction);
    }
    async confirmBookingAllocation(bookingId, input, tx) {
        return this.transition(bookingId, input, "held", "confirmed", tx);
    }
    async releaseInventoryHold(bookingId, input, tx) {
        return this.transition(bookingId, input, "held", "released", tx);
    }
    async cancelBookingAllocation(bookingId, input, tx) {
        return this.transition(bookingId, input, "confirmed", "cancelled", tx);
    }
    async expireInventoryHold(bookingId, input, tx) {
        return this.transition(bookingId, input, "held", "expired", tx);
    }
    async transition(bookingId, input, from, to, transaction) {
        validation_js_1.documentIdSchema.parse(bookingId);
        const parsed = requestSchema.parse(input);
        const result = await this.transact(async (tx) => {
            const property = await this.assertPropertyAccess(tx, parsed.propertyId);
            await this.assertCatalogue(tx, parsed, false);
            const holdRef = this.db.doc(`inventoryHolds/${bookingId}`);
            const hold = await tx.get(holdRef);
            if (hold.exists &&
                hold.get("identity") !==
                    JSON.stringify([
                        parsed.propertyId,
                        parsed.unitTypeId,
                        parsed.unitId ?? null,
                        parsed.quantity,
                        parsed.checkIn,
                        parsed.checkOut,
                    ]))
                throw new https_1.HttpsError("failed-precondition", "Allocation does not match the hold.");
            if (property.get("ownerId") !== this.actor.uid &&
                hold.get("createdBy") !== this.actor.uid &&
                !["super_admin", "operations_admin"].includes(this.actor.role))
                throw new https_1.HttpsError("permission-denied", "Allocation access denied.");
            const nights = dates(parsed.checkIn, parsed.checkOut);
            const records = await Promise.all(nights.map(async (date) => {
                const allocation = this.db.doc(`inventoryAllocations/${allocationKey(bookingId, parsed.unitTypeId, parsed.unitId ?? null, date)}`);
                const day = this.db.doc(`unitInventoryDays/${inventoryKey(parsed.propertyId, parsed.unitTypeId, parsed.unitId ?? null, date)}`);
                return {
                    date,
                    allocation,
                    allocationSnap: await tx.get(allocation),
                    day,
                    daySnap: await tx.get(day),
                };
            }));
            const now = this.now();
            const states = records.map(({ allocationSnap: snap }) => {
                if (!snap.exists)
                    throw new https_1.HttpsError("not-found", "Inventory allocation not found.");
                if (snap.get("bookingId") !== bookingId ||
                    snap.get("propertyId") !== parsed.propertyId ||
                    snap.get("unitTypeId") !== parsed.unitTypeId ||
                    (snap.get("unitId") ?? null) !== (parsed.unitId ?? null) ||
                    snap.get("quantity") !== parsed.quantity)
                    throw new https_1.HttpsError("failed-precondition", "Allocation identity mismatch.");
                return {
                    status: zod_1.z
                        .enum(["held", "confirmed", "released", "expired", "cancelled"])
                        .parse(snap.get("status")),
                    deadline: zod_1.z.instanceof(firestore_1.Timestamp).parse(snap.get("expiresAt")).toMillis(),
                };
            });
            const state = states[0];
            if (!state ||
                states.some((other) => other.status !== state.status || other.deadline !== state.deadline))
                throw new https_1.HttpsError("failed-precondition", "Inconsistent allocation state.");
            if (to === "confirmed" && state.status === "expired")
                return { bookingId, status: "expired", inventoryVersion: 2, late: true };
            if (state.status === to ||
                (to === "expired" && (state.status !== "held" || now < state.deadline)))
                return { bookingId, status: state.status, inventoryVersion: 2, late: false };
            if (state.status !== from)
                throw new https_1.HttpsError("failed-precondition", "Allocation state changed; refresh and retry.");
            const late = to === "confirmed" && now >= state.deadline;
            const target = late ? "expired" : to;
            for (const record of records) {
                const { date, allocation, allocationSnap: snap, day, daySnap } = record;
                if (!snap.exists)
                    throw new https_1.HttpsError("not-found", "Inventory allocation not found.");
                const value = snap.data() ?? {};
                const current = daySnap.data() ?? {};
                const field = from === "held" ? "heldQuantity" : "bookedQuantity";
                const next = Number(current[field] ?? 0) - parsed.quantity;
                if (!Number.isSafeInteger(next) || next < 0)
                    throw new https_1.HttpsError("failed-precondition", "Inventory counter mismatch.");
                const patch = {
                    [field]: next,
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                };
                if (target === "confirmed")
                    patch.bookedQuantity = Number(current.bookedQuantity ?? 0) + parsed.quantity;
                tx.set(day, patch, { merge: true });
                tx.update(allocation, { status: target, updatedAt: firestore_1.FieldValue.serverTimestamp() });
            }
            if (hold.exists)
                tx.update(holdRef, { status: target, updatedAt: firestore_1.FieldValue.serverTimestamp() });
            return { bookingId, status: target, inventoryVersion: 2, late };
        }, transaction);
        // Throw after commit so rejecting late confirmation does not undo inventory release.
        if (result.late && !transaction)
            throw new https_1.HttpsError("failed-precondition", "Inventory hold expired.", {
                reason: "hold-expired",
            });
        return result;
    }
    async blockCommand(input, unblock) {
        const auditRef = this.db.collection("inventoryAudit").doc();
        const audit = {
            actorId: this.actor.uid,
            action: unblock ? "unblock" : "block",
            blockId: input.blockId,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        };
        try {
            const parsed = requestSchema
                .safeExtend({
                blockId: validation_js_1.documentIdSchema,
                reason: zod_1.z.string().trim().min(1).max(500).optional(),
            })
                .parse({ ...input, quantity: input.quantity === undefined ? 1 : input.quantity });
            if (!unblock && !parsed.reason)
                throw new https_1.HttpsError("invalid-argument", "Block reason is required.");
            return await this.db.runTransaction(async (tx) => {
                const property = await this.assertPropertyAccess(tx, parsed.propertyId, true);
                const blockRef = this.db.doc(`inventoryBlocks/${parsed.blockId}`);
                const block = await tx.get(blockRef);
                const identity = JSON.stringify([
                    parsed.propertyId,
                    parsed.unitTypeId,
                    parsed.unitId ?? null,
                    parsed.checkIn,
                    parsed.checkOut,
                ]);
                let quantity = parsed.quantity;
                if (block.exists) {
                    if (block.get("identity") !== identity ||
                        (input.quantity !== undefined && block.get("quantity") !== parsed.quantity))
                        throw new https_1.HttpsError("failed-precondition", "Block identity mismatch.");
                    if (block.get("ownerId") !== this.actor.uid &&
                        !["super_admin", "operations_admin"].includes(this.actor.role))
                        throw new https_1.HttpsError("permission-denied", "Block access denied.");
                    quantity = zod_1.z.number().int().positive().parse(block.get("quantity"));
                    if ((unblock && block.get("status") === "released") ||
                        (!unblock && block.get("status") === "blocked" && block.get("reason") === parsed.reason)) {
                        tx.create(auditRef, { ...audit, outcome: "success", repeated: true });
                        return {
                            blockId: parsed.blockId,
                            status: unblock ? "available" : "blocked",
                            inventoryVersion: 2,
                        };
                    }
                    if (!unblock || block.get("status") !== "blocked")
                        throw new https_1.HttpsError("failed-precondition", "Block state changed.");
                }
                else if (unblock)
                    throw new https_1.HttpsError("not-found", "Inventory block not found.");
                const type = await this.assertCatalogue(tx, { ...parsed, quantity });
                const capacity = parsed.unitId
                    ? 1
                    : zod_1.z.number().int().positive().parse(type.get("quantity"));
                const records = await Promise.all(dates(parsed.checkIn, parsed.checkOut).map(async (date) => {
                    const ref = this.db.doc(`unitInventoryDays/${inventoryKey(parsed.propertyId, parsed.unitTypeId, parsed.unitId ?? null, date)}`);
                    const value = (await tx.get(ref)).data() ?? {};
                    const blocked = zod_1.z
                        .number()
                        .int()
                        .nonnegative()
                        .parse(value.blockedQuantity ?? 0) + (unblock ? -quantity : quantity);
                    if (blocked < 0)
                        throw new https_1.HttpsError("failed-precondition", "Blocked inventory counter mismatch.");
                    if (!unblock &&
                        blocked + Number(value.heldQuantity ?? 0) + Number(value.bookedQuantity ?? 0) >
                            capacity)
                        throw new https_1.HttpsError("aborted", "Inventory is no longer available.");
                    return { ref, blocked, date };
                }));
                for (const { ref, blocked, date } of records)
                    tx.set(ref, {
                        propertyId: parsed.propertyId,
                        unitTypeId: parsed.unitTypeId,
                        unitId: parsed.unitId ?? null,
                        date,
                        capacity,
                        blockedQuantity: blocked,
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    }, { merge: true });
                if (unblock)
                    tx.update(blockRef, {
                        status: "released",
                        updatedBy: this.actor.uid,
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                else
                    tx.create(blockRef, {
                        ...parsed,
                        unitId: parsed.unitId ?? null,
                        quantity,
                        identity,
                        status: "blocked",
                        ownerId: property.get("ownerId"),
                        createdBy: this.actor.uid,
                        createdAt: firestore_1.FieldValue.serverTimestamp(),
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                tx.create(auditRef, { ...audit, outcome: "success", repeated: false });
                return {
                    blockId: parsed.blockId,
                    status: unblock ? "available" : "blocked",
                    inventoryVersion: 2,
                };
            });
        }
        catch (error) {
            // Rejected transactions cannot persist their own audit record.
            await auditRef.set({
                ...audit,
                outcome: "rejected",
                code: error instanceof https_1.HttpsError ? error.code : "invalid-or-internal",
            });
            throw error;
        }
    }
    async blockInventoryDates(input) {
        return this.blockCommand(input, false);
    }
    async unblockInventoryDates(input) {
        return this.blockCommand(input, true);
    }
}
exports.InventoryService = InventoryService;
exports.inventoryCommand = (0, https_1.onCall)({ region: "asia-south1" }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in to continue.");
    const actor = { uid: request.auth.uid, role: String(request.auth.token.role ?? "") };
    if (!["owner", "super_admin", "operations_admin"].includes(actor.role))
        throw new https_1.HttpsError("permission-denied", "Inventory access denied.");
    const { action, ...data } = requestSchema
        .safeExtend({ action: zod_1.z.literal("availability") })
        .parse(request.data);
    return new InventoryService((0, firestore_1.getFirestore)(), actor).checkAvailability(data);
});
/** Owner-only calendar blocks for individual units. */
exports.ownerAvailabilityBlock = (0, https_1.onCall)({ region: "asia-south1" }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in to continue.");
    const input = zod_1.z
        .object({
        action: zod_1.z.enum(["block", "unblock"]),
        propertyId: validation_js_1.documentIdSchema,
        unitId: validation_js_1.documentIdSchema.optional(),
        unitIds: zod_1.z.array(validation_js_1.documentIdSchema).min(1).max(100).optional(),
        checkIn: zod_1.z.string(),
        checkOut: zod_1.z.string(),
        blockId: validation_js_1.documentIdSchema,
        reason: zod_1.z.string().trim().min(1).max(500).optional(),
        bookingDetailsName: zod_1.z.string().trim().max(120).optional(),
        bookingPurpose: zod_1.z.string().trim().max(300).optional(),
    })
        .strict()
        .parse(request.data);
    const db = (0, firestore_1.getFirestore)();
    const property = await db.doc(`properties/${input.propertyId}`).get();
    if (!property.exists || property.get("ownerId") !== request.auth.uid)
        throw new https_1.HttpsError("permission-denied", "Property access denied.");
    const unitIds = input.unitIds ?? (input.unitId ? [input.unitId] : []);
    if (!unitIds.length)
        throw new https_1.HttpsError("invalid-argument", "Select a unit or the entire property.");
    const service = new InventoryService(db, { uid: request.auth.uid, role: "owner" });
    const results = [];
    for (const unitId of unitIds) {
        const unit = await db.doc(`propertyUnits/${unitId}`).get();
        if (!unit.exists || unit.get("propertyId") !== input.propertyId)
            throw new https_1.HttpsError("permission-denied", "Unit access denied.");
        const base = {
            propertyId: input.propertyId,
            unitTypeId: String(unit.get("unitTypeId")),
            unitId,
            checkIn: input.checkIn,
            checkOut: input.checkOut,
            blockId: `${input.blockId}-${unitId}`,
        };
        const result = input.action === "block"
            ? await service.blockInventoryDates({ ...base, reason: input.reason ?? "Owner reservation" })
            : await service.unblockInventoryDates(base);
        await db.doc(`availabilityDays/${input.propertyId}_${unitId}_${input.checkIn}`).set({
            propertyId: input.propertyId,
            unitId,
            date: input.checkIn,
            status: input.action === "block" ? "held" : "available",
            bookingId: null,
            blockReason: input.action === "block" ? "owner" : null,
            price: null,
            minimumStay: null,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
        results.push(result);
    }
    return results[results.length - 1];
});
