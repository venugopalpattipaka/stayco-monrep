import { describe, expect, it } from "vitest";
import {
  DEFAULT_PLATFORM_COMMISSION_PERCENT,
  calculateCommissionSplit,
  resolveCommissionPercent,
} from "../src/domain/commission.js";

describe("StayCo 8% platform commission cut", () => {
  it("resolves default 8% commission and ignores stale 0% property values", () => {
    expect(DEFAULT_PLATFORM_COMMISSION_PERCENT).toBe(8);
    expect(resolveCommissionPercent(undefined, 0, 8)).toBe(8);
    expect(resolveCommissionPercent(0, 0, 8)).toBe(8);
    expect(resolveCommissionPercent(undefined, undefined, 8)).toBe(8);
    expect(resolveCommissionPercent(10, 8, 8)).toBe(10);
  });

  it("cuts 8% commission from gross payment and pays 92% net to host", () => {
    expect(calculateCommissionSplit(5400, 8)).toEqual({
      gross: 5400,
      commissionPercent: 8,
      commissionAmount: 432,
      hostNetAmount: 4968,
    });
    expect(calculateCommissionSplit(6400, 8)).toEqual({
      gross: 6400,
      commissionPercent: 8,
      commissionAmount: 512,
      hostNetAmount: 5888,
    });
  });
});
