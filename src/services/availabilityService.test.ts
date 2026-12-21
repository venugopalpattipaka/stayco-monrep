import { describe, expect, it } from "vitest";
import {
  hasUnavailableNight,
  validateSearchDateRange,
  validateStayRules,
} from "@/services/availabilityService";
import type { AvailabilityDayDocument } from "@/types/firestore";

const day = (date: string, status: AvailabilityDayDocument["status"]): AvailabilityDayDocument => ({
  id: date,
  propertyId: "property-1",
  unitId: "unit-1",
  date,
  status,
  bookingId: null,
  price: null,
  minimumStay: null,
  createdAt: {} as AvailabilityDayDocument["createdAt"],
  updatedAt: {} as AvailabilityDayDocument["updatedAt"],
});

describe("availability rules", () => {
  it("rejects stays that overlap a held or confirmed night", () => {
    expect(hasUnavailableNight([day("2026-04-11", "held")], "2026-04-10", "2026-04-12")).toBe(true);
    expect(hasUnavailableNight([day("2026-04-11", "booked")], "2026-04-10", "2026-04-12")).toBe(
      true,
    );
  });

  it("rejects multi-unit stays when entire property or all units are blocked", () => {
    // Entire property block without unitId
    const entirePropertyDay: AvailabilityDayDocument = {
      ...day("2026-04-11", "held"),
      unitId: "",
    };
    expect(hasUnavailableNight([entirePropertyDay], "2026-04-10", "2026-04-12", 3)).toBe(true);

    // Entire property block with entire_property suffix
    const entirePropertySuffixDay: AvailabilityDayDocument = {
      ...day("2026-04-11", "held"),
      unitId: "property-1_entire_property",
    };
    expect(hasUnavailableNight([entirePropertySuffixDay], "2026-04-10", "2026-04-12", 2)).toBe(
      true,
    );

    // Booked night with bookingId and propertyId as unitId
    const bookingDay: AvailabilityDayDocument = {
      ...day("2026-04-11", "booked"),
      unitId: "property-1",
      bookingId: "bk_123",
    };
    expect(hasUnavailableNight([bookingDay], "2026-04-10", "2026-04-12", 4)).toBe(true);
  });

  it("allows dates whose inventory remains available", () => {
    expect(hasUnavailableNight([day("2026-04-11", "available")], "2026-04-10", "2026-04-12")).toBe(
      false,
    );
  });

  it("enforces minimum stays and advance-booking windows", () => {
    expect(
      validateStayRules("2026-04-10", "2026-04-11", { minimumStay: 2 }, "2026-04-01"),
    ).toContain("at least 2 nights");
    expect(
      validateStayRules(
        "2026-06-15",
        "2026-06-17",
        { minimumStay: 2, advanceBookingDays: 30 },
        "2026-04-01",
      ),
    ).toContain("advance-booking");
  });

  it("allows same-day booking and same-day checkout by default", () => {
    expect(
      validateStayRules("2026-04-10", "2026-04-10", { minimumStay: 3 }, "2026-04-10"),
    ).toBeNull();
  });

  it("rejects same-day and reversed ranges for search", () => {
    expect(validateSearchDateRange("2026-04-10", "2026-04-10", "2026-04-01")).toBe(
      "Check-out must be after check-in.",
    );
    expect(validateSearchDateRange("2026-04-11", "2026-04-10", "2026-04-01")).toBe(
      "Check-out must be after check-in.",
    );
    expect(validateSearchDateRange("2026-03-31", "", "2026-04-01")).toBe(
      "Check-in cannot be before today.",
    );
    expect(validateSearchDateRange("", "2026-04-01", "2026-04-01")).toBe(
      "Check-out must be after today.",
    );
  });
});
