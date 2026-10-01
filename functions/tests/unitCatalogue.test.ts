import { beforeEach, expect, it } from "vitest";
import type { Firestore } from "firebase-admin/firestore";
import { UnitCatalogue, manageUnitCatalogue, catalogueTransport } from "../src/unitCatalogue";
import { memoryFirestore } from "./memoryFirestore";
let db: ReturnType<typeof memoryFirestore>, service: UnitCatalogue;
const input = {
  propertyId: "p",
  name: "Cottage",
  description: "",
  inventoryMode: "individual_units" as const,
  maxGuests: 4,
  baseGuests: 2,
  extraGuestCapacity: 2,
  pricePerNight: 1000,
  beds: [],
  amenities: [],
  images: [],
  status: "active" as const,
};
beforeEach(() => {
  db = memoryFirestore();
  db.records.set("properties/p", { ownerId: "owner" });
  service = new UnitCatalogue(db as unknown as Firestore, { uid: "owner" });
});
it("rejects anonymous callable before touching Firestore", async () => {
  await expect(manageUnitCatalogue.run({ data: {} } as never)).rejects.toMatchObject({
    code: "unauthenticated",
  });
});
it("creates audited timestamped types and units without activating bookings", async () => {
  const type = await service.createUnitType(input);
  expect(catalogueTransport(type)).toMatchObject({
    createdAt: type.createdAt?.toDate().toISOString(),
    bookingEnabled: false,
  });
  const unit = await service.createIndividualUnit({
    propertyId: "p",
    unitTypeId: type.id,
    name: "Cottage 1",
    maxGuests: 2,
    status: "available",
    images: [],
  });
  expect(type.createdAt?.toMillis()).toBeGreaterThan(0);
  expect(type.bookingEnabled).toBe(false);
  expect(unit.ownerId).toBe("owner");
  expect(unit.createdBy).toBe("owner");
  expect([...db.records.keys()].filter((key) => key.startsWith("auditLogs/"))).toHaveLength(2);
  expect(await service.listIndividualUnits("p", type.id)).toHaveLength(1);
  expect(
    await service.getAvailableUnits("p", type.id, {
      checkIn: "2026-10-02",
      checkOut: "2026-10-03",
    }),
  ).toMatchObject({ bookable: false, availableQuantity: null, units: [] });
});
it("stores quantity stock without creating fake units", async () => {
  const type = await service.createUnitType({ ...input, inventoryMode: "quantity", quantity: 10 });
  expect(type.quantity).toBe(10);
  expect([...db.records.keys()].filter((key) => key.startsWith("propertyUnits/"))).toHaveLength(0);
  await expect(
    service.createIndividualUnit({
      propertyId: "p",
      unitTypeId: type.id,
      name: "Fake",
      maxGuests: 2,
      status: "available",
      images: [],
    }),
  ).rejects.toMatchObject({ code: "failed-precondition" });
});
it("updates with optimistic versions and preserves creation history on deactivation", async () => {
  const type = await service.createUnitType(input);
  const changed = await service.updateUnitType(type.id, { ...input, name: "Updated" }, 1);
  expect(changed.version).toBe(2);
  expect(changed.createdAt).toEqual(type.createdAt);
  db.records.get(`unitTypes/${type.id}`)!.historicalField = "preserve me";
  await expect(service.updateUnitType(type.id, input, 1)).rejects.toMatchObject({
    code: "failed-precondition",
  });
  const inactive = await service.deactivateUnitType(type.id, 2);
  expect(inactive.status).toBe("inactive");
  expect(db.records.has(`unitTypes/${type.id}`)).toBe(true);
  expect(db.records.get(`unitTypes/${type.id}`)?.historicalField).toBe("preserve me");
});
it("updates and deactivates individual units while keeping audit identity", async () => {
  const type = await service.createUnitType(input);
  const data = {
    propertyId: "p",
    unitTypeId: type.id,
    name: "Unit",
    maxGuests: 2,
    status: "available" as const,
    images: [],
  };
  const unit = await service.createIndividualUnit(data);
  await service.updateIndividualUnit(
    unit.id,
    { ...data, unitNumber: "C1", priceOverride: 1500, status: "maintenance" },
    1,
  );
  const inactive = await service.deactivateIndividualUnit(unit.id, 2);
  expect(inactive).toMatchObject({
    status: "inactive",
    version: 3,
    createdBy: "owner",
    unitNumber: "C1",
    priceOverride: 1500,
  });
  expect(inactive.createdAt).toEqual(unit.createdAt);
});
it("denies cross-owner writes, reparenting and live-inventory edits", async () => {
  const other = new UnitCatalogue(db as unknown as Firestore, { uid: "attacker" });
  await expect(other.createUnitType(input)).rejects.toMatchObject({ code: "permission-denied" });
  const type = await service.createUnitType(input);
  await expect(
    service.updateUnitType(type.id, { ...input, propertyId: "other" }, 1),
  ).rejects.toMatchObject({ code: "failed-precondition" });
  db.records.set("properties/p", { ownerId: "owner", inventoryVersion: 2 });
  await expect(service.deactivateUnitType(type.id, 1)).rejects.toMatchObject({
    code: "failed-precondition",
  });
});
