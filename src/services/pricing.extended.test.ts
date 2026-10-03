import { describe, expect, it } from "vitest";
import { calculateQuote } from "@/services/pricing";

const base = {
  checkIn: "2027-06-10",
  checkOut: "2027-06-12",
  guests: 2,
  includedGuests: 2,
  baseNightlyRate: 1000,
  cleaningFee: 250,
  extraGuestFee: 100,
  serviceFeePercent: 10,
  taxPercent: 5,
};

describe("pricing integrity", () => {
  it("uses a date override ahead of base pricing and caps discounts", () => {
    const quote = calculateQuote({
      ...base,
      dateRates: { "2027-06-10": 1800 },
      discountAmount: 99999,
    });
    expect(quote.accommodation).toBe(3080);
    expect(quote.discount).toBe(
      quote.accommodation + quote.cleaningFee + quote.extraGuestFee + quote.taxes,
    );
    expect(quote.total).toBe(0);
  });

  it("rounds INR fees deterministically", () => {
    const quote = calculateQuote({
      ...base,
      baseNightlyRate: 999,
      serviceFeePercent: 7,
      taxPercent: 18,
    });
    expect(Number.isInteger(quote.serviceFee)).toBe(true);
    expect(Number.isInteger(quote.taxes)).toBe(true);
    expect(quote.total).toBe(2773);
  });
});
