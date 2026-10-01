import { z } from "zod";
export const unitDetailsSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(5000),
    quantity: z.number().int().min(1).max(1000).default(1),
    bedrooms: z.number().int().min(0).max(100),
    bathrooms: z.number().int().min(0).max(100),
    roomSize: z.number().positive().max(100000).nullable(),
    bedDescription: z.string().trim().max(500),
    amenities: z.array(z.string().trim().min(1).max(100)).max(60),
    bathroomAmenities: z.array(z.string().trim().min(1).max(100)).max(40),
    smoking: z.enum(["not_specified", "allowed", "not_allowed"]),
    images: z
      .array(
        z
          .string()
          .url()
          .refine((value) => value.startsWith("https://")),
      )
      .max(20),
  })
  .strict();
export type UnitDetails = z.infer<typeof unitDetailsSchema>;
export function canEditUnitDetails(
  actorId: string,
  role: unknown,
  ownerId: unknown,
  unitOwnerId: unknown,
  propertyId: string,
  unitPropertyId: unknown,
) {
  return (
    typeof ownerId === "string" &&
    ownerId.length > 0 &&
    unitOwnerId === ownerId &&
    unitPropertyId === propertyId &&
    (actorId === ownerId || role === "super_admin")
  );
}
export function projectUnitDetails(value: Record<string, unknown>): UnitDetails {
  const defaults: UnitDetails = {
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
  for (const key of Object.keys(defaults) as (keyof UnitDetails)[]) {
    const parsed = unitDetailsSchema.shape[key].safeParse(value[key]);
    if (parsed.success) Object.assign(result, { [key]: parsed.data });
  }
  return result;
}
