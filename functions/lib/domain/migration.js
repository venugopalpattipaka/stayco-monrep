"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.planLegacyUnitMigration = planLegacyUnitMigration;
const validation_js_1 = require("./validation.js");
/** Pure, repeatable proposal only. No Firebase SDK, writes, apply mode or booking cutover. */
function planLegacyUnitMigration(snapshot) {
    const proposals = [];
    const exceptions = [];
    const seen = new Set();
    for (const property of snapshot.properties) {
        const id = typeof property.id === "string" ? property.id : "";
        const fail = (reason) => exceptions.push({ propertyId: id, reason });
        if (!validation_js_1.documentIdSchema.safeParse(id).success || seen.has(id)) {
            fail("Missing, invalid or duplicate property ID.");
            continue;
        }
        seen.add(id);
        if (!validation_js_1.documentIdSchema.safeParse(property.ownerId).success) {
            fail("Owner missing or invalid.");
            continue;
        }
        if (property.inventoryVersion === 2 || property.migrationLock) {
            fail("Already migrated or migration locked.");
            continue;
        }
        if (snapshot.unitTypes.some((v) => v.propertyId === id) ||
            snapshot.propertyUnits.some((v) => v.propertyId === id)) {
            fail("Existing catalogue needs explicit reconciliation.");
            continue;
        }
        // Conservative: all non-terminal history requires reconciliation, including undated holds/blocks.
        const commitments = snapshot.bookings.some((v) => v.propertyId === id &&
            !["cancelled", "owner_rejected", "expired", "refunded", "completed"].includes(String(v.status))) ||
            snapshot.bookingHolds.some((v) => v.propertyId === id && !["expired", "released"].includes(String(v.status))) ||
            snapshot.availabilityDays.some((v) => v.propertyId === id && v.status !== "available");
        if (commitments) {
            fail("Whole-property bookings, holds or blocks require allocation reconciliation before migration.");
            continue;
        }
        const parsed = validation_js_1.unitTypeCreationSchema.safeParse({
            propertyId: id,
            name: property.name ?? property.title,
            description: typeof property.description === "string" ? property.description : "",
            inventoryMode: "individual_units",
            maxGuests: property.guests,
            baseGuests: property.includedGuests ?? property.guests,
            extraGuestCapacity: typeof property.guests === "number" && typeof property.includedGuests === "number"
                ? property.guests - property.includedGuests
                : 0,
            pricePerNight: property.basePrice,
            cleaningFee: property.cleaningFee,
            extraGuestPrice: property.extraGuestFee,
            beds: [],
            amenities: [],
            images: [],
            status: "inactive",
        });
        if (!parsed.success) {
            fail("Legacy name, capacity or pricing is missing/invalid; manual review required.");
            continue;
        }
        const unitTypeId = `legacy_${id}`, unitId = `legacy_${id}_whole`;
        if (!validation_js_1.documentIdSchema.safeParse(unitTypeId).success ||
            !validation_js_1.documentIdSchema.safeParse(unitId).success) {
            fail("Legacy ID requires an explicit migration identifier mapping.");
            continue;
        }
        if ([...snapshot.unitTypes, ...snapshot.propertyUnits].some((v) => v.id === unitTypeId || v.id === unitId)) {
            fail("Deterministic ID collision.");
            continue;
        }
        proposals.push({
            propertyId: id,
            before: { ...property },
            unitTypeId,
            unitId,
            type: { ...parsed.data, ownerId: property.ownerId, bookingEnabled: false, schemaVersion: 2 },
            unit: {
                propertyId: id,
                unitTypeId,
                ownerId: property.ownerId,
                name: "Entire property",
                maxGuests: property.guests,
                status: "inactive",
                bookingEnabled: false,
                schemaVersion: 2,
                images: [],
            },
        });
    }
    return {
        mode: "dry-run",
        writesPerformed: 0,
        bookingCutoverAllowed: false,
        proposals,
        exceptions,
    };
}
