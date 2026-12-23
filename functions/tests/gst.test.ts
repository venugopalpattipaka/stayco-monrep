import { describe, expect, it } from "vitest";
import {
  calculateSlabGstForUnits,
  GST_HIGHER_SLAB_PERCENT,
  GST_LOWER_SLAB_PERCENT,
  GST_TARIFF_THRESHOLD_INR,
  resolveGstSlabPercent,
} from "../src/domain/gst";

describe("Indian GST accommodation slab rules (SAC 996311)", () => {
  it("applies 5% for tariffs up to and including ₹7,500 per unit per night and 18% above ₹7,500", () => {
    expect(resolveGstSlabPercent(0)).toBe(GST_LOWER_SLAB_PERCENT);
    expect(resolveGstSlabPercent(6000)).toBe(5);
    expect(resolveGstSlabPercent(GST_TARIFF_THRESHOLD_INR)).toBe(5);
    expect(resolveGstSlabPercent(7500.01)).toBe(GST_HIGHER_SLAB_PERCENT);
    expect(resolveGstSlabPercent(7501)).toBe(18);
    expect(resolveGstSlabPercent(14400)).toBe(18);
  });

  it("evaluates the ₹7,500 threshold per unit per night for multiple units rather than summing tariffs", () => {
    // Two cottages at ₹6,000/night each (= ₹12,000 combined/night) stay at 5% per unit.
    const twoLowerUnits = calculateSlabGstForUnits([
      { nightlyTariffPerUnit: 6000, taxableAmount: 6000 },
      { nightlyTariffPerUnit: 6000, taxableAmount: 6000 },
    ]);
    expect(twoLowerUnits.taxes).toBe(600);
    expect(twoLowerUnits.taxPercent).toBe(5);
    expect(twoLowerUnits.cgstPercent).toBe(2.5);
    expect(twoLowerUnits.sgstPercent).toBe(2.5);
    expect(twoLowerUnits.slabLabel).toBe("5%");
    expect(twoLowerUnits.hasMixedSlabs).toBe(false);
  });

  it("supports mixed-slab multi-unit selections cleanly", () => {
    // 1 BHK @ ₹6,000 (5% -> ₹300) + 2 BHK @ ₹14,400 (18% -> ₹2,592) = ₹2,892 GST
    const mixed = calculateSlabGstForUnits([
      { nightlyTariffPerUnit: 6000, taxableAmount: 6000 },
      { nightlyTariffPerUnit: 14400, taxableAmount: 14400 },
    ]);
    expect(mixed.taxes).toBe(2892);
    expect(mixed.hasMixedSlabs).toBe(true);
    expect(mixed.slabLabel).toBe("5% / 18%");
  });
});
