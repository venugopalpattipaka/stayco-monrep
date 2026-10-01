import { describe, expect, it } from "vitest";
import { validateUnitBookingActivation } from "../src/unitBookingControl";

const property = {
  status: "published",
  approvalStatus: "approved",
  ownerId: "owner",
  cancellationPolicy: "flexible",
  checkIn: "14:00",
};
const type = {
  id: "type",
  propertyId: "p",
  ownerId: "owner",
  inventoryMode: "individual_units",
  status: "active",
  pricePerNight: 1000,
  baseGuests: 2,
};
const unit = {
  id: "unit",
  propertyId: "p",
  ownerId: "owner",
  unitTypeId: "type",
  status: "available",
  maxGuests: 4,
};
describe("unit booking activation prerequisites", () => {
  it("accepts approved individual inventory", () => {
    expect(() => validateUnitBookingActivation(property, [type], [unit], "p")).not.toThrow();
  });
  it("rejects preview-only inventory", () => {
    expect(() => validateUnitBookingActivation(property, [], [], "p")).toThrow(/inventory/);
  });
  it.each([
    { approvalStatus: "pending" },
    { cancellationPolicy: "Policy available before booking" },
  ])("rejects incomplete property configuration", (change) => {
    expect(() =>
      validateUnitBookingActivation({ ...property, ...change }, [type], [unit], "p"),
    ).toThrow();
  });
  it.each([
    { inventoryMode: "quantity" },
    { ownerId: "other" },
    { pricePerNight: -1 },
    { securityDeposit: 500 },
  ])("rejects unsafe catalogue configuration", (change) => {
    expect(() =>
      validateUnitBookingActivation(property, [{ ...type, ...change }], [unit], "p"),
    ).toThrow();
  });
  it("rejects cross-property units", () => {
    expect(() =>
      validateUnitBookingActivation(property, [type], [{ ...unit, propertyId: "other" }], "p"),
    ).toThrow();
  });
});
