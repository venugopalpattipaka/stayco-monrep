import { expect, it } from "vitest";
import {
  projectUnitDetails,
  unitDetailsSchema,
  canEditUnitDetails,
} from "../src/domain/unitDetails";
it("permits owner and Super Admin edits but rejects unrelated users and mismatched units", () => {
  expect(canEditUnitDetails("host", "owner", "host", "host", "p", "p")).toBe(true);
  expect(canEditUnitDetails("admin", "super_admin", "host", "host", "p", "p")).toBe(true);
  expect(canEditUnitDetails("other", "owner", "host", "host", "p", "p")).toBe(false);
  expect(canEditUnitDetails("staff", "operations_admin", "host", "host", "p", "p")).toBe(false);
  expect(canEditUnitDetails("admin", "super_admin", "host", "host", "p", "other")).toBe(false);
  expect(canEditUnitDetails("admin", "super_admin", "host", "other", "p", "p")).toBe(false);
});
it("projects only public descriptive information", () => {
  const result = projectUnitDetails({
    name: "Cottage",
    ownerId: "private",
    guestId: "private",
    images: ["https://example.invalid/photo.jpg"],
  });
  expect(result.name).toBe("Cottage");
  expect(result).not.toHaveProperty("ownerId");
  expect(result).not.toHaveProperty("guestId");
});
it("rejects operational changes and unsafe image schemes", () => {
  const details = projectUnitDetails({ name: "Cottage" });
  expect(unitDetailsSchema.safeParse({ ...details, status: "available" }).success).toBe(false);
  expect(unitDetailsSchema.safeParse({ ...details, images: ["javascript:alert(1)"] }).success).toBe(
    false,
  );
  expect(unitDetailsSchema.safeParse({ ...details, roomSize: -1 }).success).toBe(false);
});
it("handles legacy units with missing details", () => {
  expect(projectUnitDetails({ name: "Legacy" }).images).toEqual([]);
  expect(projectUnitDetails({}).smoking).toBe("not_specified");
});
