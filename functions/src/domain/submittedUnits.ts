import { z } from "zod";

// Onboarding metadata, not active inventory or allocation records.
export const submittedUnitSchema = z.object({
  name: z.string().trim().min(1).max(120),
  quantity: z.coerce.number().int().positive().max(1000).default(1),
  maxGuests: z.coerce.number().int().positive().max(1000),
  bedrooms: z.coerce.number().int().nonnegative().max(1000).default(1),
  beds: z.coerce.number().int().nonnegative().max(1000).default(1),
  bathrooms: z.coerce.number().int().nonnegative().max(1000).default(1),
  pricePerNight: z.coerce.number().positive().max(10000000),
});
export type SubmittedUnit = z.infer<typeof submittedUnitSchema>;
export const submittedUnitsSchema = z.array(submittedUnitSchema).min(1).max(100);

export function submittedUnitFields(profile: Record<string, unknown>) {
  if (profile.hasMultipleUnits === undefined && profile.units === undefined) return {};
  if (profile.hasMultipleUnits === false) return { hasMultipleUnits: false, units: [] };
  const units = submittedUnitsSchema.parse(profile.units);
  return { hasMultipleUnits: true, units };
}
