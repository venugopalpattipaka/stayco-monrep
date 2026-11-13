import { create } from "zustand";
import type { SearchFilters } from "@/types/property";

interface GuestBreakdown {
  adults: number;
  children: number;
  infants: number;
}

interface SearchState {
  destination: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  guestBreakdown: GuestBreakdown;
  priceRange: [number, number];
  selectedStayTypes: string[];
  selectedAmenities: string[];

  // Actions
  setDestination: (destination: string) => void;
  setDateRange: (checkIn: string, checkOut: string) => void;
  setGuestBreakdown: (breakdown: Partial<GuestBreakdown>) => void;
  setPriceRange: (range: [number, number]) => void;
  toggleStayType: (type: string) => void;
  toggleAmenity: (amenity: string) => void;
  resetFilters: () => void;
  setFromFilters: (filters: Partial<SearchFilters>, breakdown?: Partial<GuestBreakdown>) => void;
}

const defaultBreakdown: GuestBreakdown = {
  adults: 2,
  children: 0,
  infants: 0,
};

export const useSearchStore = create<SearchState>((set) => ({
  destination: "",
  checkIn: "",
  checkOut: "",
  guests: 2,
  guestBreakdown: defaultBreakdown,
  priceRange: [0, 100000],
  selectedStayTypes: [],
  selectedAmenities: [],

  setDestination: (destination) => set({ destination }),
  setDateRange: (checkIn, checkOut) => set({ checkIn, checkOut }),
  setGuestBreakdown: (partial) =>
    set((state) => {
      const next = { ...state.guestBreakdown, ...partial };
      return {
        guestBreakdown: next,
        guests: Math.max(1, next.adults + next.children),
      };
    }),
  setPriceRange: (priceRange) => set({ priceRange }),
  toggleStayType: (type) =>
    set((state) => ({
      selectedStayTypes: state.selectedStayTypes.includes(type)
        ? state.selectedStayTypes.filter((t) => t !== type)
        : [...state.selectedStayTypes, type],
    })),
  toggleAmenity: (amenity) =>
    set((state) => ({
      selectedAmenities: state.selectedAmenities.includes(amenity)
        ? state.selectedAmenities.filter((a) => a !== amenity)
        : [...state.selectedAmenities, amenity],
    })),
  resetFilters: () =>
    set({
      destination: "",
      checkIn: "",
      checkOut: "",
      guests: 2,
      guestBreakdown: defaultBreakdown,
      priceRange: [0, 100000],
      selectedStayTypes: [],
      selectedAmenities: [],
    }),
  setFromFilters: (filters, breakdown) =>
    set((state) => {
      const nextBreakdown = breakdown
        ? { ...state.guestBreakdown, ...breakdown }
        : state.guestBreakdown;
      return {
        destination: filters.destination ?? state.destination,
        checkIn: filters.checkIn ?? state.checkIn,
        checkOut: filters.checkOut ?? state.checkOut,
        guests: filters.guests ?? state.guests,
        guestBreakdown: nextBreakdown,
        selectedStayTypes: filters.types ? filters.types : state.selectedStayTypes,
      };
    }),
}));
