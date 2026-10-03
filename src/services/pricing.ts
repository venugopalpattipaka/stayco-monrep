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

function includeServiceFee(
  rates: Record<string, number>,
  commissionableAmount: number,
  serviceFee: number,
) {
  const entries = Object.entries(rates);
  let allocated = 0;
  return Object.fromEntries(
    entries.map(([date, rate], index) => {
      const included =
        index === entries.length - 1
          ? serviceFee - allocated
          : Math.round((rate / commissionableAmount) * serviceFee);
      allocated += included;
      return [date, rate + included];
    }),
  );
}

export function calculateQuote(input: PricingInput): Quote {
  const dates = indiaDateRange(input.checkIn, input.checkOut);
  const baseNightlyRates = Object.fromEntries(
    dates.map((date) => [
      date,
      input.dateRates?.[date] ??
        (isWeekendIndia(date) && input.weekendNightlyRate
          ? input.weekendNightlyRate
          : input.baseNightlyRate),
    ]),
  );
  const baseAccommodation = Object.values(baseNightlyRates).reduce(
    (total, rate) => total + rate,
    0,
  );
  const extraGuestFee =
    Math.max(0, input.guests - input.includedGuests) *
    input.extraGuestFee *
    stayNights(input.checkIn, input.checkOut);
  const serviceFee = Math.round(
    ((baseAccommodation + extraGuestFee) * input.serviceFeePercent) / 100,
  );
  const nightlyRates = includeServiceFee(baseNightlyRates, baseAccommodation, serviceFee);
  const accommodation = Object.values(nightlyRates).reduce((total, rate) => total + rate, 0);
  const taxableSubtotal = accommodation + extraGuestFee;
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
