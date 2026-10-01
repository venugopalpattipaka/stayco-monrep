import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ getDocs: vi.fn() }));
vi.mock("@/lib/firebase", () => ({ firestore: {} }));
vi.mock("firebase/firestore", () => ({
  getDocs: mocks.getDocs,
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
}));
import { recoverSubmittedUnits } from "./submittedUnits";
beforeEach(() => vi.clearAllMocks());
const units = [{ name: "Cottage", maxGuests: 2, pricePerNight: 1000 }];
const application = (userId: string) => ({
  data: () => ({ userId, propertyProfile: { hasMultipleUnits: true, units } }),
});
it("recovers the matching owner's submission without writing", async () => {
  mocks.getDocs.mockResolvedValue({ docs: [application("owner")] });
  expect(await recoverSubmittedUnits("property", { ownerId: "owner" })).toEqual({
    ownerId: "owner",
    hasMultipleUnits: true,
    units,
  });
});
it("rejects a different owner's submission", async () => {
  mocks.getDocs.mockResolvedValue({ docs: [application("other")] });
  expect(await recoverSubmittedUnits("property", { ownerId: "owner" })).toEqual({
    ownerId: "owner",
  });
});
it("does not overwrite explicit single-property configuration", async () => {
  const property = { ownerId: "owner", hasMultipleUnits: false };
  expect(await recoverSubmittedUnits("property", property)).toBe(property);
  expect(mocks.getDocs).not.toHaveBeenCalled();
});
it("does not choose between ambiguous submissions", async () => {
  mocks.getDocs.mockResolvedValue({ docs: [application("owner"), application("owner")] });
  expect(await recoverSubmittedUnits("property", { ownerId: "owner" })).toEqual({
    ownerId: "owner",
  });
});
