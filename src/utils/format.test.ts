import { expect, it } from "vitest";
import { formatDateDisplay } from "./format";
it("displays dates in day-month-year order without timezone shifts", () => {
  expect(formatDateDisplay("2026-09-25")).toBe("25-09-2026");
  expect(formatDateDisplay("2027-01-01")).toBe("01-01-2027");
  expect(formatDateDisplay("")).toBe("");
});
