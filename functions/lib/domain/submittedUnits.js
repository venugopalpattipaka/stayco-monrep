"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.submittedUnitsSchema = exports.submittedUnitSchema = void 0;
exports.submittedUnitFields = submittedUnitFields;
const zod_1 = require("zod");
// Onboarding metadata, not active inventory or allocation records.
exports.submittedUnitSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(1).max(120),
    quantity: zod_1.z.coerce.number().int().positive().max(1000).default(1),
    maxGuests: zod_1.z.coerce.number().int().positive().max(1000),
    bedrooms: zod_1.z.coerce.number().int().nonnegative().max(1000).default(1),
    beds: zod_1.z.coerce.number().int().nonnegative().max(1000).default(1),
    bathrooms: zod_1.z.coerce.number().int().nonnegative().max(1000).default(1),
    pricePerNight: zod_1.z.coerce.number().positive().max(10000000),
});
exports.submittedUnitsSchema = zod_1.z.array(exports.submittedUnitSchema).min(1).max(100);
function submittedUnitFields(profile) {
    if (profile.hasMultipleUnits === undefined && profile.units === undefined)
        return {};
    if (profile.hasMultipleUnits === false)
        return { hasMultipleUnits: false, units: [] };
    const units = exports.submittedUnitsSchema.parse(profile.units);
    return { hasMultipleUnits: true, units };
}
