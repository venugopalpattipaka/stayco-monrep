"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.unitDetailsSchema = void 0;
exports.canEditUnitDetails = canEditUnitDetails;
exports.projectUnitDetails = projectUnitDetails;
const zod_1 = require("zod");
exports.unitDetailsSchema = zod_1.z
    .object({
    name: zod_1.z.string().trim().min(1).max(120),
    description: zod_1.z.string().trim().max(5000),
    quantity: zod_1.z.number().int().min(1).max(1000).default(1),
    bedrooms: zod_1.z.number().int().min(0).max(100),
    bathrooms: zod_1.z.number().int().min(0).max(100),
    roomSize: zod_1.z.number().positive().max(100000).nullable(),
    bedDescription: zod_1.z.string().trim().max(500),
    amenities: zod_1.z.array(zod_1.z.string().trim().min(1).max(100)).max(60),
    bathroomAmenities: zod_1.z.array(zod_1.z.string().trim().min(1).max(100)).max(40),
    smoking: zod_1.z.enum(["not_specified", "allowed", "not_allowed"]),
    images: zod_1.z
        .array(zod_1.z
        .string()
        .url()
        .refine((value) => value.startsWith("https://")))
        .max(20),
})
    .strict();
function canEditUnitDetails(actorId, role, ownerId, unitOwnerId, propertyId, unitPropertyId) {
    return (typeof ownerId === "string" &&
        ownerId.length > 0 &&
        unitOwnerId === ownerId &&
        unitPropertyId === propertyId &&
        (actorId === ownerId || role === "super_admin"));
}
function projectUnitDetails(value) {
    const defaults = {
        name: "Unit",
        description: "",
        quantity: 1,
        bedrooms: 0,
        bathrooms: 0,
        roomSize: null,
        bedDescription: "",
        amenities: [],
        bathroomAmenities: [],
        smoking: "not_specified",
        images: [],
    };
    const result = { ...defaults };
    for (const key of Object.keys(defaults)) {
        const parsed = exports.unitDetailsSchema.shape[key].safeParse(value[key]);
        if (parsed.success)
            Object.assign(result, { [key]: parsed.data });
    }
    return result;
}
