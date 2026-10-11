import { z } from "zod";
export const documentIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/);
const positiveInt = z.number().int().positive().max(10000);
const money = z.number().finite().nonnegative().max(100000000);
const images = z
  .array(z.url().refine((url) => url.startsWith("https://"), "Use HTTPS images."))
  .max(50);
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Invalid calendar date.");
export const dateRangeSchema = z
  .object({ checkIn: dateSchema, checkOut: dateSchema })
  .refine(({ checkIn, checkOut }) => checkOut >= checkIn, "Check-out cannot be before check-in.");
const capacityFields = {
  maxGuests: positiveInt,
  baseGuests: positiveInt,
  extraGuestCapacity: z.number().int().nonnegative().max(10000),
};
export const guestCapacitySchema = z
  .object(capacityFields)
  .refine(
    (v) => v.baseGuests + v.extraGuestCapacity <= v.maxGuests,
    "Base and extra capacity exceed maximum guests.",
  );
export const quantityInventorySchema = z
  .object({ quantity: positiveInt, availableQuantity: z.number().int().nonnegative() })
  .refine(
    (v) => v.quantity <= v.availableQuantity,
    "Requested quantity exceeds available inventory.",
  );
export const pricingSchema = z
  .object({
    pricePerNight: money,
    extraGuestPrice: money.optional(),
    cleaningFee: money.optional(),
    securityDeposit: money.optional(),
  })
  .strict();
export const unitTypeCreationSchema = z
  .object({
    propertyId: documentIdSchema,
    name: z.string().trim().min(1).max(160),
    description: z.string().max(5000),
    inventoryMode: z.enum(["individual_units", "quantity"]),
    quantity: positiveInt.optional(),
    ...capacityFields,
    ...pricingSchema.shape,
    beds: z
      .array(z.object({ type: z.string().trim().min(1).max(80), count: positiveInt }).strict())
      .max(50),
    amenities: z.array(z.string().trim().min(1).max(100)).max(100),
    images,
    status: z.enum(["active", "inactive"]),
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
export const individualUnitCreationSchema = z
  .object({
    propertyId: documentIdSchema,
    unitTypeId: documentIdSchema,
    name: z.string().trim().min(1).max(160),
    unitNumber: z.string().trim().min(1).max(80).optional(),
    maxGuests: positiveInt,
    priceOverride: money.optional(),
    images,
    status: z.enum(["available", "blocked", "maintenance", "inactive"]),
  })
  .strict();
export const bookingRequestSchema = z
  .object({
    propertyId: documentIdSchema,
    unitTypeId: documentIdSchema,
    unitId: documentIdSchema.optional(),
    quantity: positiveInt,
    checkIn: dateSchema,
    checkOut: dateSchema,
    guestCount: z
      .object({
        adults: positiveInt,
        children: z.number().int().nonnegative(),
        infants: z.number().int().nonnegative().optional(),
      })
      .strict(),
  })
  .strict()
  .refine((v) => v.checkOut >= v.checkIn, "Check-out cannot be before check-in.");
export const bookingHoldSchema = z
  .object({ booking: bookingRequestSchema, expiresAtMillis: z.number().int().positive() })
  .strict();
export function validateBookingHold(input: unknown, nowMillis: number) {
  const value = bookingHoldSchema.parse(input);
  if (value.expiresAtMillis <= nowMillis) throw new Error("Hold must expire in the future.");
  return value;
}
export const cancellationRequestSchema = z
  .object({
    bookingId: documentIdSchema,
    reason: z.string().trim().min(1).max(2000),
    idempotencyKey: documentIdSchema,
  })
  .strict();
/** Context must come from authenticated server reads, never from request data. */
export function validatePropertyOwnership(actorId: string | undefined, ownerId: unknown) {
  if (!actorId || actorId !== ownerId) throw new Error("Property ownership required.");
}
export function validateBookingSelection(
  input: unknown,
  context: {
    propertyId: string;
    unitTypeId: string;
    inventoryMode: "individual_units" | "quantity";
    maxGuests: number;
    availableQuantity: number;
    unit?: {
      id: string;
      propertyId: string;
      unitTypeId: string;
      maxGuests: number;
      status: string;
    };
  },
) {
  const request = bookingRequestSchema.parse(input);
  positiveInt.parse(context.maxGuests);
  if (context.unit) positiveInt.parse(context.unit.maxGuests);
  if (request.propertyId !== context.propertyId || request.unitTypeId !== context.unitTypeId)
    throw new Error("Invalid property/unit type relationship.");
  quantityInventorySchema.parse({
    quantity: request.quantity,
    availableQuantity: context.availableQuantity,
  });
  if (context.inventoryMode === "individual_units") {
    const unit = context.unit;
    if (
      !unit ||
      request.quantity !== 1 ||
      request.unitId !== unit.id ||
      unit.propertyId !== request.propertyId ||
      unit.unitTypeId !== request.unitTypeId ||
      unit.status !== "available"
    )
      throw new Error("Invalid individual unit selection.");
  } else if (request.unitId)
    throw new Error("Pooled inventory must not select an individual unit.");
  const capacity = Math.min(context.maxGuests, context.unit?.maxGuests ?? context.maxGuests);
  if (request.guestCount.adults + request.guestCount.children > capacity * request.quantity)
    throw new Error("Guest capacity exceeded.");
  return request;
}
