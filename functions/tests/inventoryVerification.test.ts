import { beforeEach, expect, it } from "vitest";
import { Timestamp, type Firestore } from "firebase-admin/firestore";
import { InventoryService } from "../src/inventoryService";
import { memoryFirestore } from "./memoryFirestore";

let db: ReturnType<typeof memoryFirestore>;
let service: InventoryService;
const stay = {
  propertyId: "p",
  unitTypeId: "t",
  quantity: 1,
  checkIn: "2026-10-02",
  checkOut: "2026-10-04",
};
beforeEach(() => {
  db = memoryFirestore();
  db.records.set("properties/p", {
    ownerId: "owner",
    status: "published",
    approvalStatus: "approved",
  });
  db.records.set("unitTypes/t", {
    propertyId: "p",
    ownerId: "owner",
    inventoryMode: "quantity",
    quantity: 1,
    status: "active",
    bookingEnabled: true,
  });
  service = new InventoryService(db as unknown as Firestore, { uid: "owner", role: "owner" });
});
function seededHold(expiresAt: Timestamp) {
  for (const date of ["2026-10-02", "2026-10-03"]) {
    db.records.set(`unitInventoryDays/p_t_pool_${date}`, {
      capacity: 1,
      heldQuantity: 1,
      bookedQuantity: 0,
      blockedQuantity: 0,
    });
    db.records.set(`inventoryAllocations/b_t_pool_${date}`, {
      bookingId: "b",
      propertyId: "p",
      unitTypeId: "t",
      unitId: null,
      quantity: 1,
      status: "held",
      expiresAt,
    });
  }
}
it("creates a hold across every night and accepts the same request twice", async () => {
  const request = {
    ...stay,
    bookingId: "b",
    idempotencyKey: "local-verification-key",
    expiresAt: Timestamp.fromMillis(Date.now() + 60000),
  };
  await service.createInventoryHold(request);
  await service.createInventoryHold(request);
  for (const date of ["2026-10-02", "2026-10-03"])
    expect(db.records.get(`unitInventoryDays/p_t_pool_${date}`)?.heldQuantity).toBe(1);
});
it("confirms a valid multi-night hold with all reads before writes", async () => {
  seededHold(Timestamp.fromMillis(Date.now() + 60000));
  await service.confirmBookingAllocation("b", stay);
  await service.confirmBookingAllocation("b", stay);
  for (const date of ["2026-10-02", "2026-10-03"])
    expect(db.records.get(`unitInventoryDays/p_t_pool_${date}`)).toMatchObject({
      heldQuantity: 0,
      bookedQuantity: 1,
    });
});
it("rejects confirmation after the hold deadline", async () => {
  seededHold(Timestamp.fromMillis(Date.now() - 60000));
  await expect(service.confirmBookingAllocation("b", stay)).rejects.toThrow();
});
it("does not expire a hold before its deadline", async () => {
  seededHold(Timestamp.fromMillis(Date.now() + 60000));
  await service.expireInventoryHold("b", stay).catch(() => undefined);
  expect(db.records.get("unitInventoryDays/p_t_pool_2026-10-02")?.heldQuantity).toBe(1);
});
it("does not remove another owner's block reference", async () => {
  for (const date of ["2026-10-02", "2026-10-03"])
    db.records.set(`unitInventoryDays/p_t_pool_${date}`, {
      blockedQuantity: 1,
      blockId: "original-block",
    });
  await service
    .unblockInventoryDates({ ...stay, blockId: "different-block" })
    .catch(() => undefined);
  expect(db.records.get("unitInventoryDays/p_t_pool_2026-10-02")?.blockedQuantity).toBe(1);
});
it("allows remaining pooled stock when only one of ten rooms is blocked", async () => {
  db.records.get("unitTypes/t")!.quantity = 10;
  db.records.set("unitInventoryDays/p_t_pool_2026-10-02", {
    heldQuantity: 0,
    bookedQuantity: 0,
    blockedQuantity: 1,
  });
  expect((await service.checkAvailability({ ...stay, quantity: 9 })).available).toBe(true);
});
it("rejects a block quantity above configured capacity", async () => {
  await expect(
    service.blockInventoryDates({ ...stay, quantity: 2, blockId: "block", reason: "Maintenance" }),
  ).rejects.toThrow();
});
it("denies blocks by another owner", async () => {
  const other = new InventoryService(db as unknown as Firestore, { uid: "other", role: "owner" });
  await expect(
    other.blockInventoryDates({ ...stay, blockId: "block", reason: "Maintenance" }),
  ).rejects.toMatchObject({ code: "permission-denied" });
});

const deadline = 1800000000000;
const dayPath = "unitInventoryDays/p_t_pool_2026-10-02";
const holdRequest = () => ({
  ...stay,
  bookingId: "b",
  idempotencyKey: "local-verification-key",
  expiresAt: Timestamp.fromMillis(deadline),
});
function clockService(now: number, uid = "owner", role = "owner") {
  return new InventoryService(db as unknown as Firestore, { uid, role }, () => now);
}
function pool(quantity: number) {
  db.records.set("unitTypes/t", {
    propertyId: "p",
    ownerId: "owner",
    inventoryMode: "quantity",
    quantity,
    status: "active",
    bookingEnabled: true,
  });
}
it("preserves the original deadline for equivalent duplicate holds", async () => {
  service = clockService(deadline - 100);
  const original = await service.createInventoryHold(holdRequest());
  const repeated = await service.createInventoryHold({
    ...holdRequest(),
    unitId: null,
    expiresAt: Timestamp.fromMillis(deadline + 60000),
  });
  expect(repeated).toEqual(original);
  expect(db.records.get(dayPath)?.heldQuantity).toBe(1);
});
it("rejects another booking at full capacity", async () => {
  service = clockService(deadline - 100);
  await service.createInventoryHold(holdRequest());
  await expect(
    service.createInventoryHold({ ...holdRequest(), bookingId: "other" }),
  ).rejects.toMatchObject({ code: "aborted" });
  expect(db.records.get(dayPath)?.heldQuantity).toBe(1);
});
it.each([
  { quantity: 2 },
  { checkIn: "2026-10-05", checkOut: "2026-10-06" },
  { idempotencyKey: "different-request-key" },
])("rejects conflicting booking allocation %j", async (change) => {
  pool(10);
  service = clockService(deadline - 100);
  await service.createInventoryHold(holdRequest());
  await expect(service.createInventoryHold({ ...holdRequest(), ...change })).rejects.toMatchObject({
    code: "already-exists",
  });
  expect(db.records.get(dayPath)?.heldQuantity).toBe(1);
});
it.each([-1, 0, 1])("confirmation respects deadline offset %i", async (offset) => {
  seededHold(Timestamp.fromMillis(deadline));
  service = clockService(deadline + offset);
  if (offset < 0) {
    await service.confirmBookingAllocation("b", stay);
    await clockService(deadline + 100).confirmBookingAllocation("b", stay);
    expect(db.records.get(dayPath)).toMatchObject({ heldQuantity: 0, bookedQuantity: 1 });
  } else {
    for (let retry = 0; retry < 2; retry++)
      await expect(service.confirmBookingAllocation("b", stay)).rejects.toMatchObject({
        code: "failed-precondition",
        details: { reason: "hold-expired" },
      });
    expect(db.records.get(dayPath)).toMatchObject({ heldQuantity: 0, bookedQuantity: 0 });
    expect(db.records.get("inventoryAllocations/b_t_pool_2026-10-02")?.status).toBe("expired");
  }
  expect(
    [...db.records.keys()].some(
      (key) => key.startsWith("bookings/") || key.startsWith("payments/"),
    ),
  ).toBe(false);
});
it.each([-1, 0, 1])("expiry respects deadline offset %i and is repeatable", async (offset) => {
  seededHold(Timestamp.fromMillis(deadline));
  service = clockService(deadline + offset);
  await service.expireInventoryHold("b", stay);
  await service.expireInventoryHold("b", stay);
  expect(db.records.get(dayPath)?.heldQuantity).toBe(offset < 0 ? 1 : 0);
});
it("does not expire confirmed allocations", async () => {
  seededHold(Timestamp.fromMillis(deadline));
  await clockService(deadline - 1).confirmBookingAllocation("b", stay);
  await clockService(deadline + 1).expireInventoryHold("b", stay);
  expect(db.records.get(dayPath)).toMatchObject({ heldQuantity: 0, bookedQuantity: 1 });
});
it.each([0, -1])("rejects invalid block quantity %i without writes", async (quantity) => {
  await expect(
    service.blockInventoryDates({ ...stay, quantity, blockId: "block", reason: "Maintenance" }),
  ).rejects.toThrow();
  expect(db.records.has(dayPath)).toBe(false);
});
it.each(["quantity", "individual_units"])(
  "defaults omitted %s block quantity to one",
  async (inventoryMode) => {
    db.records.set("unitTypes/t", {
      propertyId: "p",
      inventoryMode,
      quantity: 10,
      status: "active",
      bookingEnabled: true,
    });
    db.records.set("propertyUnits/u", { propertyId: "p", unitTypeId: "t", status: "available" });
    const { quantity, ...request } = stay;
    const unitId = inventoryMode === "individual_units" ? "u" : null;
    await service.blockInventoryDates({
      ...request,
      unitId,
      blockId: "block",
      reason: "Maintenance",
    });
    expect(db.records.get("inventoryBlocks/block")?.quantity).toBe(1);
    if (unitId)
      await expect(
        service.blockInventoryDates({
          ...request,
          unitId,
          quantity: 2,
          blockId: "second",
          reason: "Maintenance",
        }),
      ).rejects.toThrow();
  },
);
it("rejects nonexistent and wrong block IDs without touching the original", async () => {
  await service.blockInventoryDates({ ...stay, blockId: "original", reason: "Maintenance" });
  for (const blockId of ["wrong", "nonexistent"])
    await expect(service.unblockInventoryDates({ ...stay, blockId })).rejects.toMatchObject({
      code: "not-found",
    });
  expect(db.records.get(dayPath)?.blockedQuantity).toBe(1);
  expect(
    [...db.records.entries()].filter(
      ([key, value]) => key.startsWith("inventoryAudit/") && value.outcome === "rejected",
    ),
  ).toHaveLength(2);
});
it("rejects cross-owner unblock and allows an admin", async () => {
  await service.blockInventoryDates({ ...stay, blockId: "block", reason: "Maintenance" });
  await expect(
    clockService(deadline, "other").unblockInventoryDates({ ...stay, blockId: "block" }),
  ).rejects.toMatchObject({ code: "permission-denied" });
  expect(db.records.get(dayPath)?.blockedQuantity).toBe(1);
  await clockService(deadline, "admin", "super_admin").unblockInventoryDates({
    ...stay,
    blockId: "block",
  });
  expect(db.records.get(dayPath)?.blockedQuantity).toBe(0);
});
it("releases only the selected block once and preserves other reservations", async () => {
  pool(10);
  service = clockService(deadline - 100);
  await service.createInventoryHold({ ...holdRequest(), quantity: 2 });
  await service.blockInventoryDates({
    ...stay,
    quantity: 3,
    blockId: "first",
    reason: "Maintenance",
  });
  await service.blockInventoryDates({ ...stay, quantity: 1, blockId: "second", reason: "Owner" });
  expect((await service.checkAvailability(stay)).availableQuantity).toBe(4);
  await service.unblockInventoryDates({ ...stay, quantity: 3, blockId: "first" });
  await service.unblockInventoryDates({ ...stay, quantity: 3, blockId: "first" });
  expect((await service.checkAvailability(stay)).availableQuantity).toBe(7);
  expect(db.records.get(dayPath)).toMatchObject({ blockedQuantity: 1, heldQuantity: 2 });
  await service.confirmBookingAllocation("b", { ...stay, quantity: 2 });
  expect((await service.checkAvailability(stay)).availableQuantity).toBe(7);
});
it("blocks one pooled room without blocking the other nine", async () => {
  pool(10);
  await service.blockInventoryDates({ ...stay, blockId: "block", reason: "Maintenance" });
  await service.blockInventoryDates({ ...stay, blockId: "block", reason: "Maintenance" });
  expect(await service.checkAvailability({ ...stay, quantity: 9 })).toMatchObject({
    available: true,
    availableQuantity: 9,
  });
  expect((await service.checkAvailability({ ...stay, quantity: 10 })).available).toBe(false);
});
it("rejects an existing block ID with another date range", async () => {
  pool(10);
  await service.blockInventoryDates({ ...stay, blockId: "first", reason: "Maintenance" });
  await service.blockInventoryDates({
    ...stay,
    checkIn: "2026-11-01",
    checkOut: "2026-11-02",
    blockId: "second",
    reason: "Maintenance",
  });
  await expect(service.unblockInventoryDates({ ...stay, blockId: "second" })).rejects.toMatchObject(
    { code: "failed-precondition" },
  );
  expect(db.records.get(dayPath)?.blockedQuantity).toBe(1);
  expect(db.records.get("inventoryBlocks/second")?.status).toBe("blocked");
});
it("expires a newly created hold and its identity atomically", async () => {
  await clockService(deadline - 1).createInventoryHold(holdRequest());
  await expect(clockService(deadline).confirmBookingAllocation("b", stay)).rejects.toThrow(
    "Inventory hold expired.",
  );
  expect(db.records.get("inventoryHolds/b")?.status).toBe("expired");
  await clockService(deadline).expireInventoryHold("b", stay);
  expect(db.records.get(dayPath)?.heldQuantity).toBe(0);
});
it("audits successful and repeated exact owner unblocks", async () => {
  await service.blockInventoryDates({ ...stay, blockId: "block", reason: "Maintenance" });
  await service.unblockInventoryDates({ ...stay, blockId: "block" });
  await service.unblockInventoryDates({ ...stay, blockId: "block" });
  const audits = [...db.records.entries()]
    .filter(([key]) => key.startsWith("inventoryAudit/"))
    .map(([, value]) => value);
  expect(audits).toHaveLength(3);
  expect(audits.every((value) => value.outcome === "success")).toBe(true);
  expect(audits.at(-1)?.repeated).toBe(true);
});
