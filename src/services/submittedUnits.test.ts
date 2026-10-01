import { describe, expect, it } from "vitest";
import {
  submittedUnitFields,
  submittedUnitsSchema,
} from "../../functions/src/domain/submittedUnits";

describe("submitted unit compatibility", () => {
  const unit = { name: "Cottage A", maxGuests: 4, pricePerNight: "1200" };
  it("preserves legacy properties without unit fields", () => {
    expect(submittedUnitFields({ name: "Legacy" })).toEqual({});
  });
  it("preserves units on approval and normalizes old room defaults", () => {
    expect(submittedUnitFields({ hasMultipleUnits: true, units: [unit] })).toEqual({
      hasMultipleUnits: true,
      units: [{ ...unit, bedrooms: 1, beds: 1, bathrooms: 1, quantity: 1, pricePerNight: 1200 }],
    });
  });
  it("does not retain dormant units for single-property mode", () => {
    expect(submittedUnitFields({ hasMultipleUnits: false, units: [unit] })).toEqual({
      hasMultipleUnits: false,
      units: [],
    });
  });
  it.each([
    { name: "" },
    { maxGuests: 0 },
    { pricePerNight: -1 },
    { bedrooms: -1 },
    { bathrooms: 0.5 },
  ])("rejects invalid edits %j", (change) => {
    expect(submittedUnitsSchema.safeParse([{ ...unit, ...change }]).success).toBe(false);
  });
  it("rejects an empty multi-unit list", () => {
    expect(() => submittedUnitFields({ hasMultipleUnits: true, units: [] })).toThrow();
  });
});
