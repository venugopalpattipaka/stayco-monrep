export const DEFAULT_PLATFORM_COMMISSION_PERCENT = 8;

export function resolveCommissionPercent(
  bookingCommissionPercent: unknown,
  propertyCommissionPercent: unknown,
  defaultCommissionPercent: number = DEFAULT_PLATFORM_COMMISSION_PERCENT,
): number {
  const defaultRate =
    Number.isFinite(Number(defaultCommissionPercent)) && Number(defaultCommissionPercent) > 0
      ? Number(defaultCommissionPercent)
      : DEFAULT_PLATFORM_COMMISSION_PERCENT;
  const bookingRate = Number(bookingCommissionPercent);
  if (Number.isFinite(bookingRate) && bookingRate > 0 && bookingRate <= 100) {
    return bookingRate;
  }
  const propertyRate = Number(propertyCommissionPercent);
  if (Number.isFinite(propertyRate) && propertyRate > 0 && propertyRate <= 100) {
    return propertyRate;
  }
  return defaultRate;
}

export function calculateCommissionSplit(
  grossRupees: unknown,
  commissionPercent: number = DEFAULT_PLATFORM_COMMISSION_PERCENT,
) {
  const gross = Math.max(0, Number(grossRupees) || 0);
  const rate =
    Number.isFinite(commissionPercent) && commissionPercent >= 0 && commissionPercent <= 100
      ? commissionPercent
      : DEFAULT_PLATFORM_COMMISSION_PERCENT;
  const commissionAmount = Math.round((gross * rate) / 100);
  const hostNetAmount = Math.max(0, gross - commissionAmount);
  return {
    gross,
    commissionPercent: rate,
    commissionAmount,
    hostNetAmount,
  };
}
