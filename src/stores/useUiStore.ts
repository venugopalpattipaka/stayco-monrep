import { create } from "zustand";

export type ResultsLayout = "list" | "grid";

interface UiState {
  // View preferences
  resultsLayout: ResultsLayout;
  setResultsLayout: (layout: ResultsLayout) => void;

  // Global modals and drawers
  filterDrawerOpen: boolean;
  setFilterDrawerOpen: (open: boolean) => void;
  searchMapModalOpen: boolean;
  setSearchMapModalOpen: (open: boolean) => void;
  unitDetailsModalId: string | null;
  setUnitDetailsModalId: (id: string | null) => void;
  photoLightboxIndex: number | null;
  setPhotoLightboxIndex: (index: number | null) => void;

  // Mobile navigation drawer
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;

  // Actions
  closeAllModals: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  resultsLayout: "list",
  setResultsLayout: (layout) => set({ resultsLayout: layout }),

  filterDrawerOpen: false,
  setFilterDrawerOpen: (open) => set({ filterDrawerOpen: open }),
  searchMapModalOpen: false,
  setSearchMapModalOpen: (open) => set({ searchMapModalOpen: open }),
  unitDetailsModalId: null,
  setUnitDetailsModalId: (id) => set({ unitDetailsModalId: id }),
  photoLightboxIndex: null,
  setPhotoLightboxIndex: (index) => set({ photoLightboxIndex: index }),

  mobileNavOpen: false,
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),

  closeAllModals: () =>
    set({
      filterDrawerOpen: false,
      searchMapModalOpen: false,
      unitDetailsModalId: null,
      photoLightboxIndex: null,
      mobileNavOpen: false,
    }),
}));

