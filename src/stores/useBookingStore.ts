import { create } from "zustand";

export interface SelectedUnitState {
  unitId: string;
  unitTypeId: string;
  name: string;
  quantity: number;
  pricePerNight: number;
  maxGuests: number;
}

interface BookingState {
  // Temporary wizard state
  propertyId: string | null;
  selectedUnits: SelectedUnitState[];
  couponCode: string;
  discountPercent: number | null;
  houseRulesAccepted: boolean;
  specialRequests: string;

  // Actions
  setPropertyId: (id: string | null) => void;
  setSelectedUnits: (units: SelectedUnitState[]) => void;
  updateUnitQuantity: (unitId: string, quantity: number) => void;
  setCoupon: (code: string, discountPercent: number | null) => void;
  setHouseRulesAccepted: (accepted: boolean) => void;
  setSpecialRequests: (requests: string) => void;
  resetBooking: () => void;
}

export const useBookingStore = create<BookingState>((set) => ({
  propertyId: null,
  selectedUnits: [],
  couponCode: "",
  discountPercent: null,
  houseRulesAccepted: false,
  specialRequests: "",

  setPropertyId: (id) => set({ propertyId: id }),
  setSelectedUnits: (units) => set({ selectedUnits: units }),
  updateUnitQuantity: (unitId, quantity) =>
    set((state) => ({
      selectedUnits:
        quantity > 0
          ? state.selectedUnits.map((u) => (u.unitId === unitId ? { ...u, quantity } : u))
          : state.selectedUnits.filter((u) => u.unitId !== unitId),
    })),
  setCoupon: (couponCode, discountPercent) => set({ couponCode, discountPercent }),
  setHouseRulesAccepted: (houseRulesAccepted) => set({ houseRulesAccepted }),
  setSpecialRequests: (specialRequests) => set({ specialRequests }),
  resetBooking: () =>
    set({
      propertyId: null,
      selectedUnits: [],
      couponCode: "",
      discountPercent: null,
      houseRulesAccepted: false,
      specialRequests: "",
    }),
}));

