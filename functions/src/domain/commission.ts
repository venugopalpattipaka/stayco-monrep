export const DEFAULT_PLATFORM_COMMISSION_PERCENT = 0;

export function resolveCommissionPercent(
  _bookingCommissionPercent?: unknown,
  _propertyCommissionPercent?: unknown,
  _defaultCommissionPercent: number = DEFAULT_PLATFORM_COMMISSION_PERCENT,
): number {
  return 0;
}

export function calculateCommissionSplit(
  grossRupees: unknown,
  _commissionPercent: number = DEFAULT_PLATFORM_COMMISSION_PERCENT,
) {
  const gross = Math.max(0, Number(grossRupees) || 0);
  return {
    gross,
    commissionPercent: 0,
    commissionAmount: 0,
    hostNetAmount: gross,
  };
}
