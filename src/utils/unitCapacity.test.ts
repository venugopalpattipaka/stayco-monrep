import { describe, expect, it } from "vitest";
import { canUnitsAccommodate, totalUnitCapacity, unitsForGuests } from "./unitCapacity";

const units = [
  { name: "2 BHK", maxGuests: 10, quantity: 1 },
  { name: "1 BHK", maxGuests: 5, quantity: 2 },
];

describe("unit capacity combinations", () => {
  it("calculates the full property capacity from quantities", () => {
    expect(totalUnitCapacity(units)).toBe(20);
  });

  it.each([10, 11, 15, 16, 20])("accommodates %s guests", (guests) => {
    expect(canUnitsAccommodate(units, guests)).toBe(true);
  });

  it("rejects a group larger than all available units", () => {
    expect(canUnitsAccommodate(units, 21)).toBe(false);
    expect(unitsForGuests(units, 21)).toEqual([]);
  });

  it("keeps both unit types for each valid mixed combination", () => {
    expect(unitsForGuests(units, 10).map((unit) => unit.name)).toEqual(["2 BHK", "1 BHK"]);
    expect(unitsForGuests(units, 15).map((unit) => unit.name)).toEqual(["2 BHK", "1 BHK"]);
    expect(unitsForGuests(units, 20).map((unit) => unit.name)).toEqual(["2 BHK", "1 BHK"]);
  });
});
