import { describe, expect, it } from "vitest";
import {
  mapLegacyBookingToBookingModel,
  mapLegacyPropertyToPropertyModel,
  mapLegacyPricingToPricingModel,
  mapPropertyUnitToUnitModel,
} from "../../functions/src/domain/adapters";
import {
  dateRangeSchema,
  unitTypeCreationSchema,
  individualUnitCreationSchema,
  quantityInventorySchema,
  validateBookingSelection,
  validatePropertyOwnership,
  validateBookingHold,
} from "../../functions/src/domain/validation";
import { planLegacyUnitMigration } from "../../functions/src/domain/migration";
const type = {
  propertyId: "p",
  name: "Deluxe",
  description: "",
  inventoryMode: "quantity",
  quantity: 10,
  maxGuests: 4,
  baseGuests: 2,
  extraGuestCapacity: 2,
  pricePerNight: 1000,
  beds: [],
  amenities: [],
  images: [],
  status: "active",
};
describe("shared contracts", () => {
  it("retains legacy property data without inferring rooms from bedrooms", () => {
    const source = {
      ownerId: "owner",
      title: "Stay",
      status: "published",
      bedrooms: 10,
      custom: { a: 1 },
      address: "Road",
      images: [{ url: "https://example.com/image" }],
    };
    const mapped = mapLegacyPropertyToPropertyModel("p", source);
    expect(mapped).toMatchObject(source);
    expect(mapped.name).toBe("Stay");
    expect(mapped.defaultUnitId).toBeUndefined();
    expect(mapped.createdAt).toBeUndefined();
  });
  it.each(["requested", "owner_accepted", "confirmed", "cancelled", "refund_pending", "refunded"])(
    "retains legacy %s booking without fabricating guests",
    (status) => {
      const source = {
        status,
        checkIn: "2026-10-02",
        checkOut: "2026-10-03",
        guestCount: 3,
        totalAmount: 10800,
        guestDetails: { fullName: "Guest" },
      };
      expect(mapLegacyBookingToBookingModel("b", source)).toEqual({ ...source, id: "b" });
    },
  );
  it("preserves legacy unit status and distinguishes pricing units", () => {
    expect(mapPropertyUnitToUnitModel("u", { status: "active" }).status).toBe("active");
    expect(mapLegacyPricingToPricingModel({ basePrice: 10000 })).toMatchObject({
      pricePerNight: 10000,
      amountUnit: "rupees",
    });
  });
});
describe("validation", () => {
  it.each([
    ["2026-10-04", "2026-10-03"],
    ["2026-02-30", "2026-03-03"],
  ])("rejects invalid range %s %s", (checkIn, checkOut) => {
    expect(dateRangeSchema.safeParse({ checkIn, checkOut }).success).toBe(false);
  });
  it("accepts leap days and exclusive checkout", () => {
    expect(dateRangeSchema.parse({ checkIn: "2024-02-29", checkOut: "2024-03-01" })).toBeTruthy();
    expect(dateRangeSchema.parse({ checkIn: "2024-02-29", checkOut: "2024-02-29" })).toBeTruthy();
  });
  it.each([
    { quantity: 0 },
    { quantity: -1 },
    { quantity: 1.5 },
    { pricePerNight: -1 },
    { pricePerNight: Infinity },
    { maxGuests: 1 },
    { inventoryMode: "individual_units" },
  ])("rejects invalid type %j", (change) => {
    expect(unitTypeCreationSchema.safeParse({ ...type, ...change }).success).toBe(false);
  });
  it("accepts quantity stock without individual units", () => {
    expect(unitTypeCreationSchema.parse(type).quantity).toBe(10);
  });
  it("rejects unsafe image schemes and arbitrary audit fields", () => {
    expect(unitTypeCreationSchema.safeParse({ ...type, ownerId: "attacker" }).success).toBe(false);
    expect(
      individualUnitCreationSchema.safeParse({
        propertyId: "p",
        unitTypeId: "t",
        name: "Cottage",
        maxGuests: 2,
        status: "available",
        images: ["javascript:alert(1)"],
      }).success,
    ).toBe(false);
  });
  it("rejects excess stock, unauthorized owners and expired holds", () => {
    expect(() => quantityInventorySchema.parse({ quantity: 11, availableQuantity: 10 })).toThrow();
    expect(() => validatePropertyOwnership(undefined, "owner")).toThrow();
    expect(() => validatePropertyOwnership("other", "owner")).toThrow();
    const booking = {
      propertyId: "p",
      unitTypeId: "t",
      quantity: 1,
      checkIn: "2026-10-02",
      checkOut: "2026-10-03",
      guestCount: { adults: 2, children: 0 },
    };
    expect(() => validateBookingHold({ booking, expiresAtMillis: 100 }, 101)).toThrow();
    expect(() =>
      validateBookingSelection(booking, {
        propertyId: "other",
        unitTypeId: "t",
        inventoryMode: "quantity",
        maxGuests: 2,
        availableQuantity: 10,
      }),
    ).toThrow();
    expect(() =>
      validateBookingSelection(
        { ...booking, unitId: "u" },
        {
          propertyId: "p",
          unitTypeId: "t",
          inventoryMode: "quantity",
          maxGuests: 2,
          availableQuantity: 10,
        },
      ),
    ).toThrow();
  });
  it("validates individual relationships and pooled guest capacity", () => {
    const input = {
      propertyId: "p",
      unitTypeId: "t",
      unitId: "u",
      quantity: 1,
      checkIn: "2026-10-02",
      checkOut: "2026-10-03",
      guestCount: { adults: 2, children: 0 },
    };
    const context = {
      propertyId: "p",
      unitTypeId: "t",
      inventoryMode: "individual_units" as const,
      maxGuests: 4,
      availableQuantity: 1,
      unit: { id: "u", propertyId: "p", unitTypeId: "t", maxGuests: 2, status: "available" },
    };
    expect(validateBookingSelection(input, context)).toEqual(input);
    expect(() =>
      validateBookingSelection(input, {
        ...context,
        unit: { ...context.unit, propertyId: "other" },
      }),
    ).toThrow();
    expect(() =>
      validateBookingSelection(input, {
        ...context,
        unit: { ...context.unit, status: "maintenance" },
      }),
    ).toThrow();
    expect(() =>
      validateBookingSelection({ ...input, quantity: 2 }, { ...context, availableQuantity: 2 }),
    ).toThrow();
    const pooled = {
      ...input,
      unitId: undefined,
      quantity: 2,
      guestCount: { adults: 5, children: 0 },
    };
    expect(() =>
      validateBookingSelection(pooled, {
        propertyId: "p",
        unitTypeId: "t",
        inventoryMode: "quantity",
        maxGuests: 2,
        availableQuantity: 10,
      }),
    ).toThrow();
  });
});
describe("dry-run migration", () => {
  const snapshot = {
    properties: [
      { id: "p", ownerId: "o", name: "Stay", guests: 20, bedrooms: 10, basePrice: 1000 },
    ],
    bookings: [],
    bookingHolds: [],
    availabilityDays: [],
    unitTypes: [],
    propertyUnits: [],
  };
  it("proposes one inactive whole-property unit, deterministically without mutation", () => {
    const before = JSON.stringify(snapshot),
      result = planLegacyUnitMigration(snapshot);
    expect(result.proposals).toHaveLength(1);
    expect(result.proposals[0].unit.status).toBe("inactive");
    expect(result.writesPerformed).toBe(0);
    expect(result).toEqual(planLegacyUnitMigration(snapshot));
    expect(JSON.stringify(snapshot)).toBe(before);
  });
  it("quarantines existing commitments instead of reassigning bookings", () => {
    const result = planLegacyUnitMigration({
      ...snapshot,
      bookings: [{ id: "b", propertyId: "p", status: "confirmed" }],
    });
    expect(result.proposals).toHaveLength(0);
    expect(result.exceptions).toHaveLength(1);
  });
});
