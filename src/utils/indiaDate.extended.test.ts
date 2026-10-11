import { describe, expect, it } from "vitest";
import { addIndiaDays, indiaDateRange, stayNights } from "@/utils/indiaDate";

describe("India date-only handling", () => {
  it("treats same-day checkout as one billable day and rejects reversed stays", () => {
    expect(stayNights("2028-02-29", "2028-02-29")).toBe(1);
    expect(() => stayNights("2028-03-01", "2028-02-29")).toThrow();
  });

  it("keeps leap days and month/year boundaries as date-only values", () => {
    expect(addIndiaDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addIndiaDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(indiaDateRange("2027-12-31", "2028-01-02")).toEqual(["2027-12-31", "2028-01-01"]);
  });

  it("does not shift a YYYY-MM-DD value across the India timezone boundary", () => {
    expect(addIndiaDays("2027-06-30", 0)).toBe("2027-06-30");
  });

  it("includes the check-in date for same-day checkout", () => {
    expect(indiaDateRange("2027-06-30", "2027-06-30")).toEqual(["2027-06-30"]);
  });
});
