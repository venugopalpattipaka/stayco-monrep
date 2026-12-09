import type { PropertyAddOn } from "../../functions/src/domain/addOns";

export const propertyTypes = ["Villa", "Farmstay", "Cottage", "Heritage home"] as const;

export type PropertyType = (typeof propertyTypes)[number];
export type SortOption = "recommended" | "price-low" | "price-high";
export type ViewMode = "grid" | "list";

export type AvailabilitySummary = {
  label: string;
  detail: string;
};

export type Host = {
  name: string;
  role: string;
  note: string;
};

export type PropertyUnitPreview = {
  name: string;
  quantity?: number;
  maxGuests: number;
  bedrooms?: number;
  bathrooms?: number;
  pricePerNight: number;
  images?: string[];
};

export type Property = {
  id: string;
  slug: string;
  title: string;
  location: string;
  latitude?: number;
  longitude?: number;
  distanceKm?: number;
  publicLocation?: string;
  transportDetails?: string;
  googleMapsLink?: string;
  region: string;
  type: PropertyType;
  pricePerNight: number;
  cleaningFee: number;
  minimumStay?: number;
  includedGuests?: number;
  extraGuestFee?: number;
  weekendNightlyRate?: number;
  weekendPremium?: number;
  serviceFeePercent?: number;
  taxPercent?: number;
  bedrooms: number;
  beds: number;
  bathrooms: number;
  guests: number;
  images: string[];
  summary: string;
  description: string;
  highlights: string[];
  amenities: string[];
  houseRules: string[];
  checkIn: string;
  checkOut: string;
  cancellationPolicy: string;
  instantBook: boolean;
  individualUnitBookingEnabled?: boolean;
  inventoryVersion?: number;
  units?: PropertyUnitPreview[];
  addOns?: PropertyAddOn[];
  verified?: boolean;
  starRating?: number;
  reviewScore?: number;
  availability: AvailabilitySummary;
  host: Host;
};

export type SearchFilters = {
  destination: string;
  checkIn: string;
  checkOut: string;
  guests: number | null;
  types: string[];
  minPrice: number | null;
  maxPrice: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  starRatings: number[];
  reviewScores: number[];
  amenities: string[];
  instantBook: boolean;
  sort: SortOption;
  view: ViewMode;
};
