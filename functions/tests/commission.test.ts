import { describe, expect, it } from "vitest";
import {
  DEFAULT_PLATFORM_COMMISSION_PERCENT,
  calculateCommissionSplit,
  resolveCommissionPercent,
} from "../src/domain/commission.js";

describe("StayCo zero-commission policy", () => {
  it("resolves 0% platform commission regardless of stored commissionPercent values", () => {
    expect(DEFAULT_PLATFORM_COMMISSION_PERCENT).toBe(0);
    expect(resolveCommissionPercent(undefined, 0, 8)).toBe(0);
    expect(resolveCommissionPercent(0, 0, 8)).toBe(0);
    expect(resolveCommissionPercent(undefined, undefined, 8)).toBe(0);
    expect(resolveCommissionPercent(10, 8, 8)).toBe(0);
  });

  it("allocates 100% of gross payment to host with 0 commission deduction", () => {
    expect(calculateCommissionSplit(5400, 8)).toEqual({
      gross: 5400,
      commissionPercent: 0,
      commissionAmount: 0,
      hostNetAmount: 5400,
    });
    expect(calculateCommissionSplit(6400, 8)).toEqual({
      gross: 6400,
      commissionPercent: 0,
      commissionAmount: 0,
      hostNetAmount: 6400,
    });
  });
});
