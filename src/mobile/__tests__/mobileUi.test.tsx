// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Property } from "@/types/property";

const { isNativeMock, openExternalMock, authMock } = vi.hoisted(() => ({
  isNativeMock: vi.fn(() => false),
  openExternalMock: vi.fn(),
  authMock: {
    user: null as { uid: string; email: string } | null,
    isLoading: false,
    profileComplete: true,
    roles: [] as string[],
    permissions: [] as string[],
    authorizedApps: ["guest"] as string[],
  },
}));

vi.mock("@/platform", async () => {
  const actual = await vi.importActual<typeof import("@/platform")>("@/platform");
  return {
    ...actual,
    isNativePlatform: isNativeMock,
    openExternalUrl: openExternalMock,
  };
});

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => authMock,
}));

vi.mock("@/features/auth/useHostWorkspace", () => ({
  useHostWorkspace: () => false,
}));

vi.mock("@/features/wishlist/WishlistButton", () => ({
  WishlistButton: () => <button type="button" aria-label="Save stay" />,
}));

const sampleProperties: Property[] = [
  {
    id: "prop-1",
    slug: "neem-grove-farmhouse",
    title: "Neem Grove Pool Farmhouse",
    location: "Moinabad, Hyderabad",
    region: "Telangana",
    type: "Farmstay",
    pricePerNight: 12000,
    cleaningFee: 1000,
    bedrooms: 3,
    beds: 4,
    bathrooms: 3,
    guests: 8,
    images: ["https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800"],
    summary: "Private lawn and pool",
    description: "Private farmhouse stay",
    highlights: [],
    amenities: ["Swimming Pool", "Lawn"],
    houseRules: [],
    checkIn: "14:00",
    checkOut: "11:00",
    cancellationPolicy: "Flexible",
    instantBook: true,
    verified: true,
    reviewScore: 4.8,
    availability: { label: "Available", detail: "Next weekend open" },
    host: { name: "Host", role: "Owner", note: "" },
  },
  {
    id: "prop-2",
    slug: "sea-breeze-villa",
    title: "Sea Breeze Villa",
    location: "Assagao, Goa",
    region: "Goa",
    type: "Villa",
    pricePerNight: 18000,
    cleaningFee: 1500,
    bedrooms: 4,
    beds: 4,
    bathrooms: 4,
    guests: 8,
    images: ["https://images.unsplash.com/photo-1596178067639-5c6e68aea6dc?w=800"],
    summary: "Coastal villa",
    description: "Coastal private villa",
    highlights: [],
    amenities: ["WiFi"],
    houseRules: [],
    checkIn: "14:00",
    checkOut: "11:00",
    cancellationPolicy: "Moderate",
    instantBook: false,
    verified: true,
    availability: { label: "Available", detail: "Open" },
    host: { name: "Host 2", role: "Owner", note: "" },
  },
];

vi.mock("@/hooks/useProperties", () => ({
  useFeaturedProperties: () => ({
    data: sampleProperties,
    isLoading: false,
  }),
}));

vi.mock("@/services/stayTypes", () => ({
  useStayTypes: () => ({
    items: [
      { id: "villa", name: "Private villas", type: "Villa", image: "", enabled: true, order: 0 },
      { id: "farmstay", name: "Farmstays", type: "Farmstay", image: "", enabled: true, order: 1 },
    ],
    loading: false,
    error: "",
  }),
}));

vi.mock("@/services/serviceCityService", () => ({
  fallbackServiceCities: [
    { key: "telangana", name: "Telangana", enabled: true, order: 0 },
    { key: "goa", name: "Goa", enabled: true, order: 1 },
  ],
  getEnabledServiceCities: vi.fn().mockResolvedValue([
    { key: "telangana", name: "Telangana", enabled: true, order: 0 },
    { key: "goa", name: "Goa", enabled: true, order: 1 },
  ]),
}));

import { HomePage } from "@/pages/HomePage";
import { PropertyGrid } from "@/features/discovery/components/PropertyGrid";
import { MobileAppShell } from "../MobileAppShell";
import { MobileAccountSheet } from "../MobileAccountSheet";
import { MobilePropertyDetail } from "../MobilePropertyDetail";
import { MobileBookingPass } from "../MobileBookingPass";

function renderWithProviders(ui: React.ReactElement, initialRoute = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Native Mobile UI vs Web Isolation", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    isNativeMock.mockReturnValue(false);
  });

  it("preserves the original web HomePage unchanged when not on native mobile", () => {
    isNativeMock.mockReturnValue(false);
    renderWithProviders(<HomePage />);

    expect(screen.getByText(/Find room to/i)).toBeTruthy();
    expect(screen.queryByText(/Search stays, villas, farmhouses/i)).toBeNull();
  });

  it("renders dedicated app-style MobileHomePage and category filtering on native mobile", async () => {
    isNativeMock.mockReturnValue(true);
    renderWithProviders(
      <MobileAppShell>
        <HomePage />
      </MobileAppShell>,
    );

    expect(await screen.findByText(/Search stays, villas, farmhouses/i)).toBeTruthy();
    expect(screen.getByText("Neem Grove Pool Farmhouse")).toBeTruthy();
    expect(screen.getByText("Sea Breeze Villa")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Mobile bottom navigation" })).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Farmstays" }));
    expect(screen.getByText("Neem Grove Pool Farmhouse")).toBeTruthy();
    expect(screen.queryByText("Sea Breeze Villa")).toBeNull();
  });

  it("renders MobilePropertyCard inside PropertyGrid on native mobile without changing web grid", () => {
    isNativeMock.mockReturnValue(true);
    renderWithProviders(
      <PropertyGrid
        properties={sampleProperties}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        view="list"
      />,
    );

    expect(screen.getAllByText("View details").length).toBe(2);
  });

  it("renders compact tabbed MobilePropertyDetail with 1-tap quick dates and reserve bar", () => {
    isNativeMock.mockReturnValue(true);
    const onQuickDates = vi.fn();
    const onReserve = vi.fn();

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <MobilePropertyDetail
            property={sampleProperties[0]}
            galleryImages={sampleProperties[0].images}
            exactCoordinates={null}
            hasUnits={false}
            maxPropertyGuests={8}
            checkIn=""
            checkOut=""
            guests={2}
            adults={2}
            children={0}
            infants={0}
            propertySearch=""
            estimate={null}
            dateError={null}
            datesBlocked={false}
            liveReviews={[]}
            recommended={[sampleProperties[1]]}
            today="2026-12-08"
            onOpenDatesModal={vi.fn()}
            onQuickDates={onQuickDates}
            onOpenMap={vi.fn()}
            onOpenPhotos={vi.fn()}
            onOpenAmenities={vi.fn()}
            onShare={vi.fn()}
            onReserve={onReserve}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole("tab", { name: "Overview" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Amenities (2)" })).toBeTruthy();
    expect(screen.queryByText("Where you will stay")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Tonight (1N)" }));
    expect(onQuickDates).toHaveBeenCalledWith("2026-12-08", "2026-12-09");

    fireEvent.click(screen.getByRole("tab", { name: "Amenities (2)" }));
    expect(screen.getByText("What this place offers")).toBeTruthy();

    rerender(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <MobilePropertyDetail
            property={sampleProperties[0]}
            galleryImages={sampleProperties[0].images}
            exactCoordinates={null}
            hasUnits={false}
            maxPropertyGuests={8}
            checkIn="2026-12-08"
            checkOut="2026-12-09"
            guests={2}
            adults={2}
            children={0}
            infants={0}
            propertySearch=""
            estimate={{
              nights: 1,
              accommodation: 12000,
              cleaningFee: 1000,
              extraGuestFee: 0,
              serviceFee: 960,
              taxes: 0,
              discount: 0,
              total: 13960,
              nightlyRates: { "2026-12-08": 12000 },
            }}
            dateError={null}
            datesBlocked={false}
            liveReviews={[]}
            recommended={[sampleProperties[1]]}
            today="2026-12-08"
            onOpenDatesModal={vi.fn()}
            onQuickDates={onQuickDates}
            onOpenMap={vi.fn()}
            onOpenPhotos={vi.fn()}
            onOpenAmenities={vi.fn()}
            onShare={vi.fn()}
            onReserve={onReserve}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /I'll Reserve/i }));
    expect(onReserve).toHaveBeenCalledTimes(1);
  });

  it("renders tabbed MobileBookingPass without long scrolling", () => {
    isNativeMock.mockReturnValue(true);
    renderWithProviders(
      <MobileBookingPass
        bookingId="bk-1"
        bookingReference="STAY-101"
        status="confirmed"
        paymentStatusLabel="Paid"
        checkInCode="4821"
        propertyName="Neem Grove Pool Farmhouse"
        location="Moinabad, Hyderabad"
        checkInDateLabel="Tue, Dec 8"
        checkOutDateLabel="Wed, Dec 9"
        checkInTime="2:00 PM"
        checkOutTime="11:00 AM"
        nights={1}
        guestSummary="2 adults"
        unitRows={[{ name: "Garden Villa", unitId: "u-1", quantity: 1 }]}
        quoteRows={[["Garden Villa x 1 x 1 night", 12000]]}
        totalBeforeDiscount={12000}
        discountAmount={0}
        totalAmount={12000}
        cancellationDescription="Free cancellation up to 48 hours."
        cancellationCosts={[{ label: "Refundable", amount: 12000 }]}
        isInvoiceAvailable
        hasReviewed={false}
        onOpenChat={vi.fn()}
        onShare={vi.fn()}
        onOpenCancel={vi.fn()}
        onOpenReview={vi.fn()}
      />,
    );

    expect(screen.getByText("4821")).toBeTruthy();
    expect(screen.queryByText("View GST Tax Invoice")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "Price & Invoice" }));
    expect(screen.getByText("View GST Tax Invoice")).toBeTruthy();
  });

  it("renders external StayCo Host portal trigger instead of dead /host links on Guest mobile sheet", () => {
    isNativeMock.mockReturnValue(true);
    openExternalMock.mockClear();
    authMock.user = null;
    authMock.roles = [];
    authMock.permissions = [];
    authMock.authorizedApps = ["guest"];

    renderWithProviders(<MobileAccountSheet open onClose={vi.fn()} />);

    expect(screen.queryByText("Host Dashboard")).toBeNull();
    expect(screen.getByText("List your Farmhouse or Villa")).toBeTruthy();

    cleanup();
    authMock.user = { uid: "sup-1", email: "support@stayco.app" };
    authMock.roles = ["support_agent"];
    authMock.permissions = ["support.manage"];
    authMock.authorizedApps = ["support"];

    renderWithProviders(<MobileAccountSheet open onClose={vi.fn()} />);
    expect(screen.getByText("Support Desk")).toBeTruthy();
    expect(screen.queryByText("Admin Console")).toBeNull();
  });
});
