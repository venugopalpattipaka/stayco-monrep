import { describe, expect, it } from "vitest";
import { hostPropertyStatus } from "./hostPropertyStatus";
describe("host property approval status", () => {
  it.each(["approved", "published"])("shows %s as Active", (status) => {
    expect(hostPropertyStatus(status).label).toBe("Active");
    expect(hostPropertyStatus(status).active).toBe(true);
  });
  it.each([
    "draft",
    "submitted",
    "under_review",
    "changes_requested",
    "suspended",
    "rejected",
    "unknown",
  ])("does not activate %s", (status) => {
    expect(hostPropertyStatus(status).active).toBe(false);
  });
  it("does not claim approved properties are already public", () => {
    expect(hostPropertyStatus("approved").description).toContain("Awaiting publication");
    expect(hostPropertyStatus("published").description).toContain("live and visible");
  });
});
