import { describe, expect, it } from "vitest";
import { calculateQuote } from "@/services/pricing";
import { indiaDateRange, stayNights } from "@/utils/indiaDate";

describe("India date and quote calculations", () => {
  it("uses date-only ranges without including check-out", () => {
    expect(indiaDateRange("2026-03-06", "2026-03-09")).toEqual([
      "2026-03-06",
      "2026-03-07",
      "2026-03-08",
    ]);
    expect(stayNights("2026-03-06", "2026-03-09")).toBe(3);
  });
  it("applies weekend and extra-guest pricing", () => {
    const quote = calculateQuote({
      checkIn: "2026-03-07",
      checkOut: "2026-03-10",
      guests: 4,
      includedGuests: 2,
      baseNightlyRate: 1000,
      weekendNightlyRate: 1500,
      cleaningFee: 200,
      extraGuestFee: 100,
      serviceFeePercent: 10,
      taxPercent: 5,
    });
    expect(quote.accommodation).toBe(4460);
    expect(quote.extraGuestFee).toBe(600);
    expect(quote.total).toBe(5513);
  });
});
