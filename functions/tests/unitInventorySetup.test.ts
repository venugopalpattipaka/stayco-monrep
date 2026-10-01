import { expect, it } from "vitest";
import { planUnitInventory } from "../src/unitInventorySetup";
const property = {
  ownerId: "host",
  status: "published",
  approvalStatus: "approved",
  checkIn: "14:00",
  units: [
    { name: "Kerala", maxGuests: 8, pricePerNight: 10000 },
    { name: "A frame", maxGuests: 15, pricePerNight: 20000 },
  ],
};
it("maps each submitted unit to stable distinct individual inventory", () => {
  const plan = planUnitInventory("p", property, "flexible");
  expect(plan.units).toHaveLength(2);
  expect(new Set(plan.units.map((unit) => unit.id)).size).toBe(2);
  expect(plan.types.map((type) => type.pricePerNight)).toEqual([10000, 20000]);
  expect(
    plan.types.every((type) => type.inventoryMode === "individual_units" && type.bookingEnabled),
  ).toBe(true);
  expect(plan.units.map((unit) => unit.unitTypeId)).toEqual(plan.types.map((type) => type.id));
  expect(planUnitInventory("p", property, "flexible")).toEqual(plan);
});
it("does not mutate the original property or invent a cancellation policy", () => {
  const original = JSON.stringify(property);
  expect(() => planUnitInventory("p", property, "")).toThrow();
  planUnitInventory("p", property, "strict");
  expect(JSON.stringify(property)).toBe(original);
});
it.each([
  { approvalStatus: "pending" },
  { status: "draft" },
  { units: [] },
  { cleaningFee: -1 },
  { ownerId: "" },
])("rejects invalid prerequisites", (override) => {
  expect(() => planUnitInventory("p", { ...property, ...override }, "moderate")).toThrow();
});
