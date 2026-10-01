import { expect, it } from "vitest";
import { bookingMinute, formatReference } from "../src/customerReferences";
it("formats the requested punctuation-free IST reference", () => {
  expect(formatReference(bookingMinute(new Date("2026-09-20T13:15:00Z")), 1, 3)).toBe(
    "2609201845001",
  );
});
it("handles IST date rollover", () => {
  expect(bookingMinute(new Date("2026-12-31T20:00:00Z"))).toBe("2701010130");
});
it("pads guest IDs to seven digits", () => {
  expect(formatReference("GU", 1, 7)).toBe("GU0000001");
});
it.each([0, -1, 1000, NaN, 1.5])("rejects invalid booking sequences", (sequence) => {
  expect(() => formatReference("2609201845", sequence, 3)).toThrow();
});
