"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancellationRequestSchema = exports.bookingHoldSchema = exports.bookingRequestSchema = exports.individualUnitCreationSchema = exports.unitTypeCreationSchema = exports.pricingSchema = exports.quantityInventorySchema = exports.guestCapacitySchema = exports.dateRangeSchema = exports.dateSchema = exports.documentIdSchema = void 0;
exports.validateBookingHold = validateBookingHold;
exports.validatePropertyOwnership = validatePropertyOwnership;
exports.validateBookingSelection = validateBookingSelection;
const zod_1 = require("zod");
exports.documentIdSchema = zod_1.z
    .string()
    .min(1)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/);
const positiveInt = zod_1.z.number().int().positive().max(10000);
const money = zod_1.z.number().finite().nonnegative().max(100000000);
const images = zod_1.z
    .array(zod_1.z.url().refine((url) => url.startsWith("https://"), "Use HTTPS images."))
    .max(50);
exports.dateSchema = zod_1.z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Invalid calendar date.");
exports.dateRangeSchema = zod_1.z
    .object({ checkIn: exports.dateSchema, checkOut: exports.dateSchema })
    .refine(({ checkIn, checkOut }) => checkOut >= checkIn, "Check-out cannot be before check-in.");
const capacityFields = {
    maxGuests: positiveInt,
    baseGuests: positiveInt,
    extraGuestCapacity: zod_1.z.number().int().nonnegative().max(10000),
};
exports.guestCapacitySchema = zod_1.z
    .object(capacityFields)
    .refine((v) => v.baseGuests + v.extraGuestCapacity <= v.maxGuests, "Base and extra capacity exceed maximum guests.");
exports.quantityInventorySchema = zod_1.z
    .object({ quantity: positiveInt, availableQuantity: zod_1.z.number().int().nonnegative() })
    .refine((v) => v.quantity <= v.availableQuantity, "Requested quantity exceeds available inventory.");
exports.pricingSchema = zod_1.z
    .object({
    pricePerNight: money,
    extraGuestPrice: money.optional(),
    cleaningFee: money.optional(),
    securityDeposit: money.optional(),
})
    .strict();
exports.unitTypeCreationSchema = zod_1.z
    .object({
    propertyId: exports.documentIdSchema,
    name: zod_1.z.string().trim().min(1).max(160),
    description: zod_1.z.string().max(5000),
    inventoryMode: zod_1.z.enum(["individual_units", "quantity"]),
    quantity: positiveInt.optional(),
    ...capacityFields,
    ...exports.pricingSchema.shape,
    beds: zod_1.z
        .array(zod_1.z.object({ type: zod_1.z.string().trim().min(1).max(80), count: positiveInt }).strict())
        .max(50),
    amenities: zod_1.z.array(zod_1.z.string().trim().min(1).max(100)).max(100),
    images,
    status: zod_1.z.enum(["active", "inactive"]),
})
    .strict()
    .superRefine((v, ctx) => {
    if (v.baseGuests + v.extraGuestCapacity > v.maxGuests)
        ctx.addIssue({ code: "custom", path: ["maxGuests"], message: "Capacity is inconsistent." });
    if ((v.inventoryMode === "quantity") !== (v.quantity !== undefined))
        ctx.addIssue({
            code: "custom",
            path: ["quantity"],
            message: "Quantity is required only for pooled inventory.",
        });
});
exports.individualUnitCreationSchema = zod_1.z
    .object({
    propertyId: exports.documentIdSchema,
    unitTypeId: exports.documentIdSchema,
    name: zod_1.z.string().trim().min(1).max(160),
    unitNumber: zod_1.z.string().trim().min(1).max(80).optional(),
    maxGuests: positiveInt,
    priceOverride: money.optional(),
    images,
    status: zod_1.z.enum(["available", "blocked", "maintenance", "inactive"]),
})
    .strict();
exports.bookingRequestSchema = zod_1.z
    .object({
    propertyId: exports.documentIdSchema,
    unitTypeId: exports.documentIdSchema,
    unitId: exports.documentIdSchema.optional(),
    quantity: positiveInt,
    checkIn: exports.dateSchema,
    checkOut: exports.dateSchema,
    guestCount: zod_1.z
        .object({
        adults: positiveInt,
        children: zod_1.z.number().int().nonnegative(),
        infants: zod_1.z.number().int().nonnegative().optional(),
    })
        .strict(),
})
    .strict()
    .refine((v) => v.checkOut >= v.checkIn, "Check-out cannot be before check-in.");
exports.bookingHoldSchema = zod_1.z
    .object({ booking: exports.bookingRequestSchema, expiresAtMillis: zod_1.z.number().int().positive() })
    .strict();
function validateBookingHold(input, nowMillis) {
    const value = exports.bookingHoldSchema.parse(input);
    if (value.expiresAtMillis <= nowMillis)
        throw new Error("Hold must expire in the future.");
    return value;
}
exports.cancellationRequestSchema = zod_1.z
    .object({
    bookingId: exports.documentIdSchema,
    reason: zod_1.z.string().trim().min(1).max(2000),
    idempotencyKey: exports.documentIdSchema,
})
    .strict();
/** Context must come from authenticated server reads, never from request data. */
function validatePropertyOwnership(actorId, ownerId) {
    if (!actorId || actorId !== ownerId)
        throw new Error("Property ownership required.");
}
function validateBookingSelection(input, context) {
    const request = exports.bookingRequestSchema.parse(input);
    positiveInt.parse(context.maxGuests);
    if (context.unit)
        positiveInt.parse(context.unit.maxGuests);
    if (request.propertyId !== context.propertyId || request.unitTypeId !== context.unitTypeId)
        throw new Error("Invalid property/unit type relationship.");
    exports.quantityInventorySchema.parse({
        quantity: request.quantity,
        availableQuantity: context.availableQuantity,
    });
    if (context.inventoryMode === "individual_units") {
        const unit = context.unit;
        if (!unit ||
            request.quantity !== 1 ||
            request.unitId !== unit.id ||
            unit.propertyId !== request.propertyId ||
            unit.unitTypeId !== request.unitTypeId ||
            unit.status !== "available")
            throw new Error("Invalid individual unit selection.");
    }
    else if (request.unitId)
        throw new Error("Pooled inventory must not select an individual unit.");
    const capacity = Math.min(context.maxGuests, context.unit?.maxGuests ?? context.maxGuests);
    if (request.guestCount.adults + request.guestCount.children > capacity * request.quantity)
        throw new Error("Guest capacity exceeded.");
    return request;
}
