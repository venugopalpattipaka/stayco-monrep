import { beforeEach, expect, it, vi } from "vitest";
import { memoryFirestore } from "./memoryFirestore";
const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("firebase-admin/firestore", async (original) => ({
  ...(await original<typeof import("firebase-admin/firestore")>()),
  getFirestore: () => state.db,
}));
import { assignPropertyRecordId, propertyPrefix } from "../src/index";
let db: ReturnType<typeof memoryFirestore>;
beforeEach(() => {
  db = memoryFirestore();
  state.db = db;
  db.records.set("users/owner", { role: "owner" });
  db.records.set("properties/p", { ownerId: "owner", name: "Mango County And Events" });
});
async function assign(id = "p") {
  const ref = db.doc(`properties/${id}`);
  await assignPropertyRecordId.run({
    data: { after: await ref.get() },
    params: { propertyId: id },
  } as never);
}
it("uses first two word initials with X for single-word names", () => {
  expect(propertyPrefix("Mango County And Events")).toBe("MC");
  expect(propertyPrefix("Kerala")).toBe("KX");
});
it("assigns readable references without changing document identities", async () => {
  await assign();
  expect(db.records.get("properties/p")).toMatchObject({
    propertyRecordId: "MC00001",
    ownerRecordId: "000001",
    ownerId: "owner",
  });
  expect(db.records.get("users/owner")).toMatchObject({ ownerRecordId: "000001" });
});
it("keeps references stable on retry and property rename", async () => {
  await assign();
  await db.doc("properties/p").update({ name: "New Name" });
  await assign();
  expect(db.records.get("properties/p")?.propertyRecordId).toBe("MC00001");
  expect(db.records.get("systemCounters/property")?.next).toBe(1);
});
it("shares one owner number across distinct property numbers", async () => {
  await assign();
  db.records.set("properties/other", { ownerId: "owner", name: "Mango Cottage" });
  await assign("other");
  expect(db.records.get("properties/other")).toMatchObject({
    propertyRecordId: "MC00002",
    ownerRecordId: "000001",
  });
});
it("fails safely when the five-digit sequence is exhausted", async () => {
  db.records.set("systemCounters/property", { next: 99999 });
  await expect(assign()).rejects.toMatchObject({ code: "resource-exhausted" });
  expect(db.records.get("properties/p")?.propertyRecordId).toBeUndefined();
});
