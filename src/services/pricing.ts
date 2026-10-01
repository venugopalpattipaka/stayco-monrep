import { indiaDateRange, isWeekendIndia, stayNights } from "@/utils/indiaDate";

export type PricingInput = {
  checkIn: string;
  checkOut: string;
  guests: number;
  includedGuests: number;
  baseNightlyRate: number;
  weekendNightlyRate?: number | null;
  dateRates?: Record<string, number>;
  cleaningFee: number;
  extraGuestFee: number;
  serviceFeePercent: number;
  taxPercent: number;
  discountAmount?: number;
};
export type Quote = {
  nights: number;
  accommodation: number;
  cleaningFee: number;
  extraGuestFee: number;
  serviceFee: number;
  taxes: number;
  discount: number;
  total: number;
  nightlyRates: Record<string, number>;
};
export function calculateQuote(input: PricingInput): Quote {
  const dates = indiaDateRange(input.checkIn, input.checkOut);
  const nightlyRates = Object.fromEntries(
    dates.map((date) => [
      date,
      input.dateRates?.[date] ??
        (isWeekendIndia(date) && input.weekendNightlyRate
          ? input.weekendNightlyRate
          : input.baseNightlyRate),
    ]),
  );
  const accommodation = Object.values(nightlyRates).reduce((total, rate) => total + rate, 0);
  const extraGuestFee =
    Math.max(0, input.guests - input.includedGuests) *
    input.extraGuestFee *
    stayNights(input.checkIn, input.checkOut);
  const serviceFee = Math.round(((accommodation + extraGuestFee) * input.serviceFeePercent) / 100);
  const taxableSubtotal = accommodation + extraGuestFee + serviceFee;
  const taxes = Math.round((taxableSubtotal * input.taxPercent) / 100);
  const beforeTax = taxableSubtotal + input.cleaningFee;
  const discount = Math.min(input.discountAmount ?? 0, beforeTax + taxes);
  return {
    nights: dates.length,
    accommodation,
    cleaningFee: input.cleaningFee,
    extraGuestFee,
    serviceFee,
    taxes,
    discount,
    total: beforeTax + taxes - discount,
    nightlyRates,
  };
}
