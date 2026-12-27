// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ADDON_TEMPLATES,
  calculateSelectedAddOns,
  canonicalAddOnTitle,
  normalizePropertyAddOns,
  type PropertyAddOn,
} from "../../functions/src/domain/addOns";
import { GuestAddOnsSelector } from "@/components/GuestAddOnsSelector";
import { HostAddOnsEditor } from "@/components/HostAddOnsEditor";
import { MobileBookingPass } from "@/mobile/MobileBookingPass";
import { CheckoutPage } from "@/pages/CheckoutPage";
import { startIndividualBooking } from "@/services/individualBookingService";
import { publicPropertyRepository } from "@/services/propertyService";

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({
    user: { uid: "guest-1", displayName: "Aarav Guest", email: "guest@example.com" },
    isConfigured: true,
  }),
}));

vi.mock("@/services/propertyService", () => ({
  publicPropertyRepository: { getBySlug: vi.fn() },
}));

vi.mock("@/services/individualBookingService", () => ({
  startIndividualBooking: vi.fn(),
  startMultiIndividualBooking: vi.fn(),
  individualCommand: vi.fn(),
}));

vi.mock("@/services/bookingService", () => ({
  startBooking: vi.fn(),
  openRazorpayCheckout: vi.fn(),
  loadRazorpay: vi.fn().mockResolvedValue(undefined),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe("Stay Add-ons domain & UI", () => {
  it("calculates server-authoritative totals across per_stay, per_night, per_guest, and per_guest_per_night", () => {
    const catalog: PropertyAddOn[] = [
      {
        id: "bonfire",
        title: "Bonfire",
        price: 1000,
        pricingType: "per_stay",
        maxQuantity: 2,
        enabled: true,
      },
      {
        id: "bed",
        title: "Extra Bed",
        price: 500,
        pricingType: "per_night",
        maxQuantity: 3,
        enabled: true,
      },
      {
        id: "welcome",
        title: "Welcome Kit",
        price: 200,
        pricingType: "per_guest",
        maxQuantity: 1,
        enabled: true,
      },
      {
        id: "breakfast",
        title: "Breakfast",
        price: 300,
        pricingType: "per_guest_per_night",
        maxQuantity: 1,
        enabled: true,
      },
      { id: "disabled_one", title: "Hidden", price: 999, pricingType: "per_stay", enabled: false },
    ];

    const result = calculateSelectedAddOns(
      catalog,
      [
        { addOnId: "bonfire", quantity: 1 },
        { addOnId: "bed", quantity: 2 }, // 500 * 2 * 2 nights = 2000
        { addOnId: "welcome", quantity: 1 }, // 200 * 1 * 3 guests = 600
        { addOnId: "breakfast", quantity: 1 }, // 300 * 1 * 3 guests * 2 nights = 1800
        { addOnId: "disabled_one", quantity: 1 },
        { addOnId: "tampered_unknown", quantity: 5 },
      ],
      { nights: 2, guests: 3 },
    );

    expect(result.lines).toHaveLength(4);
    expect(result.addOnsTotal).toBe(1000 + 2000 + 600 + 1800);
  });

  it("lets guests toggle and step add-ons inside GuestAddOnsSelector", () => {
    const onChange = vi.fn();
    render(
      <GuestAddOnsSelector
        addOns={[ADDON_TEMPLATES[0], ADDON_TEMPLATES[3]]}
        selected={[]}
        nights={2}
        guests={2}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add Bonfire Setup" }));
    expect(onChange).toHaveBeenCalledWith([{ addOnId: "bonfire", quantity: 1 }]);
  });

  it("lets hosts toggle quick templates and add custom add-ons inside HostAddOnsEditor", () => {
    const onChange = vi.fn();
    render(<HostAddOnsEditor addOns={[]} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /Bonfire Setup/i }));
    expect(onChange).toHaveBeenCalledWith([
      expect.objectContaining({ id: "bonfire", price: 1000 }),
    ]);

    fireEvent.change(screen.getByLabelText("Custom add-on name"), {
      target: { value: "Private Chef" },
    });
    fireEvent.change(screen.getByLabelText("Custom add-on price"), { target: { value: "2500" } });
    fireEvent.click(screen.getByRole("button", { name: "Add extra" }));
    expect(onChange).toHaveBeenLastCalledWith([
      expect.objectContaining({ id: "private_chef", title: "Private Chef", price: 2500 }),
    ]);
  });

  it("includes selected add-ons in CheckoutPage total and forwards selectedAddOns to booking", async () => {
    vi.mocked(publicPropertyRepository.getBySlug).mockResolvedValue({
      id: "prop-1",
      slug: "prop-1",
      title: "Mango Grove Farmstay",
      location: "Alibaug",
      region: "Alibaug",
      type: "Farmstay",
      pricePerNight: 5000,
      cleaningFee: 0,
      taxPercent: 0,
      bedrooms: 2,
      beds: 2,
      bathrooms: 2,
      guests: 4,
      images: [],
      summary: "Summary",
      description: "Desc",
      highlights: [],
      amenities: [],
      houseRules: [],
      checkIn: "14:00",
      checkOut: "11:00",
      cancellationPolicy: "Flexible",
      instantBook: false,
      addOns: [ADDON_TEMPLATES[0]],
      availability: { label: "Open", detail: "Open" },
      host: { name: "Host", role: "Owner", note: "" },
    });
    vi.mocked(startIndividualBooking).mockResolvedValue({
      mode: "request",
      bookingId: "bk-addon-1",
    });

    render(
      <MemoryRouter
        initialEntries={[
          "/checkout/prop-1?checkIn=2030-01-10&checkOut=2030-01-12&unitId=u1&unitTypeId=t1",
        ]}
      >
        <Routes>
          <Route path="/checkout/:propertyId" element={<CheckoutPage />} />
          <Route path="/booking/:id" element={<p>Booked with add-ons</p>} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText("Bonfire Setup");
    expect(screen.getByText(/GST \(5%\)/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add Bonfire Setup" }));
    expect(screen.getByText(/Add-ons & extras/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "9876543210" } });
    fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));
    fireEvent.change(screen.getByLabelText("Mobile verification OTP"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify OTP" }));
    fireEvent.click(screen.getByLabelText(/I accept StayCo/));
    fireEvent.click(screen.getByRole("button", { name: "Continue to secure payment" }));

    await screen.findByText("Booked with add-ons");
    expect(startIndividualBooking).toHaveBeenCalledWith(
      expect.objectContaining({
        selectedAddOns: [{ addOnId: "bonfire", quantity: 1 }],
      }),
      expect.any(Function),
    );
  });

  it("matches server quote math (zero commission + untaxed cleaning fee) for single-stay checkout", async () => {
    vi.mocked(publicPropertyRepository.getBySlug).mockResolvedValue({
      id: "prop-single",
      slug: "prop-single",
      title: "Hilltop Cottage",
      location: "Coorg",
      region: "Coorg",
      type: "Cottage",
      pricePerNight: 10000,
      cleaningFee: 1000,
      includedGuests: 2,
      extraGuestFee: 0,
      serviceFeePercent: 8,
      taxPercent: 10,
      bedrooms: 1,
      beds: 1,
      bathrooms: 1,
      guests: 2,
      images: [],
      summary: "Summary",
      description: "Desc",
      highlights: [],
      amenities: [],
      houseRules: [],
      checkIn: "14:00",
      checkOut: "11:00",
      cancellationPolicy: "Flexible",
      instantBook: true,
      addOns: [],
      availability: { label: "Open", detail: "Open" },
      host: { name: "Host", role: "Owner", note: "" },
    });

    // 1 night @ 10000 with zero commission = 10000 accommodation;
    // Indian GST slab (> 7500/unit/night) = 18% on 10000 (NOT on 1000 cleaningFee) = 1800;
    // Total = 10000 + 1800 + 1000 = 12800 (₹12,800)
    render(
      <MemoryRouter
        initialEntries={["/checkout/prop-single?checkIn=2030-01-10&checkOut=2030-01-11&guests=2"]}
      >
        <Routes>
          <Route path="/checkout/:propertyId" element={<CheckoutPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect((await screen.findAllByText("₹12,800")).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("GST (18%)")).toBeTruthy();
    expect(screen.getByText("₹10,000")).toBeTruthy();
    expect(screen.getByText("₹1,800")).toBeTruthy();
    expect(screen.getAllByText("₹1,000").length).toBeGreaterThanOrEqual(1);
  });

  it("renders Pay Now banner on MobileBookingPass for accepted request bookings", () => {
    const onPayNow = vi.fn();
    render(
      <MemoryRouter>
        <MobileBookingPass
          bookingId="bk-pay-1"
          status="owner_accepted"
          paymentStatusLabel="Payment pending"
          propertyName="Courtyard Villa"
          checkInDateLabel="Tue, Jan 10"
          checkOutDateLabel="Wed, Jan 11"
          checkInTime="2:00 PM"
          checkOutTime="11:00 AM"
          nights={1}
          guestSummary="2 adults"
          unitRows={[{ name: "Villa", unitId: "u1", quantity: 1 }]}
          quoteRows={[["Villa x 1 x 1 night", 12000]]}
          totalBeforeDiscount={12000}
          discountAmount={0}
          totalAmount={12000}
          cancellationDescription="Flexible"
          cancellationCosts={[]}
          isInvoiceAvailable={false}
          hasReviewed={false}
          canPayNow
          onPayNow={onPayNow}
          onOpenChat={vi.fn()}
          onShare={vi.fn()}
          onOpenCancel={vi.fn()}
          onOpenReview={vi.fn()}
        />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Pay ₹12,000" }));
    expect(onPayNow).toHaveBeenCalledTimes(1);
  });

  it("canonicalizes Bonfire & Campfire Setup and BBQ & Barbeque Grill Setup titles everywhere", () => {
    expect(canonicalAddOnTitle("Bonfire & Campfire Setup", "bonfire")).toBe("Bonfire Setup");
    expect(canonicalAddOnTitle("BBQ & Barbeque Grill Setup", "bbq_kit")).toBe(
      "Barbeque Grill Setup",
    );

    const normalized = normalizePropertyAddOns([
      {
        id: "bonfire",
        title: "Bonfire & Campfire Setup",
        description: "Wood fire",
        price: 1200,
        pricingType: "per_stay",
        maxQuantity: 1,
        enabled: true,
      },
      {
        id: "bbq_kit",
        title: "BBQ & Barbeque Grill Setup",
        description: "Grill kit",
        price: 1500,
        pricingType: "per_stay",
        maxQuantity: 1,
        enabled: true,
      },
    ]);
    expect(normalized.map((item) => item.title)).toEqual(["Bonfire Setup", "Barbeque Grill Setup"]);
  });

  it("enforces maxQuantity=1 for Bonfire Setup and Barbeque Grill Setup even on legacy data, while honoring host-assigned maxQuantity for Extra Mattress & Bedding", () => {
    const legacyCatalog: PropertyAddOn[] = [
      {
        id: "bonfire",
        title: "Bonfire Setup",
        price: 1000,
        pricingType: "per_stay",
        maxQuantity: 2,
        enabled: true,
      },
      {
        id: "bbq_kit",
        title: "Barbeque Grill Setup",
        price: 1500,
        pricingType: "per_stay",
        maxQuantity: 2,
        enabled: true,
      },
      {
        id: "extra_mattress",
        title: "Extra Mattress & Bedding",
        price: 750,
        pricingType: "per_night",
        maxQuantity: 4,
        enabled: true,
      },
    ];

    const normalized = normalizePropertyAddOns(legacyCatalog);
    expect(normalized.find((a) => a.id === "bonfire")?.maxQuantity).toBe(1);
    expect(normalized.find((a) => a.id === "bbq_kit")?.maxQuantity).toBe(1);
    expect(normalized.find((a) => a.id === "extra_mattress")?.maxQuantity).toBe(4);

    // Server/quote clamping: bonfire & bbq clamped to 1, extra mattress honors host max (4)
    const quote = calculateSelectedAddOns(
      legacyCatalog,
      [
        { addOnId: "bonfire", quantity: 2 },
        { addOnId: "bbq_kit", quantity: 2 },
        { addOnId: "extra_mattress", quantity: 5 },
      ],
      { nights: 1, guests: 2 },
    );
    expect(quote.lines.find((l) => l.id === "bonfire")?.quantity).toBe(1);
    expect(quote.lines.find((l) => l.id === "bbq_kit")?.quantity).toBe(1);
    expect(quote.lines.find((l) => l.id === "extra_mattress")?.quantity).toBe(4);

    // Guest UI: Bonfire & BBQ show 1-time Added toggle (no Increase button), Extra Mattress allows stepping up to host max (4)
    const onChange = vi.fn();
    render(
      <GuestAddOnsSelector
        addOns={legacyCatalog}
        selected={[
          { addOnId: "bonfire", quantity: 1 },
          { addOnId: "bbq_kit", quantity: 1 },
          { addOnId: "extra_mattress", quantity: 3 },
        ]}
        nights={1}
        guests={2}
        onChange={onChange}
      />,
    );
    expect(screen.queryByRole("button", { name: "Increase Bonfire Setup" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Increase Barbeque Grill Setup" })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove Bonfire Setup" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove Barbeque Grill Setup" })).toBeTruthy();
    const increaseMattress = screen.getByRole("button", {
      name: "Increase Extra Mattress & Bedding",
    }) as HTMLButtonElement;
    expect(increaseMattress.disabled).toBe(false);
    fireEvent.click(increaseMattress);
    expect(onChange).toHaveBeenCalledWith(
      expect.arrayContaining([{ addOnId: "extra_mattress", quantity: 4 }]),
    );

    // Host UI: Bonfire shows fixed 1, Extra Mattress allows editing maxQuantity
    cleanup();
    const onHostChange = vi.fn();
    render(<HostAddOnsEditor addOns={normalized} onChange={onHostChange} />);
    expect(screen.getAllByText("Max: 1 (fixed)")).toHaveLength(2);
    const mattressMaxInput = screen.getByLabelText("Add-on max quantity 3");
    fireEvent.change(mattressMaxInput, { target: { value: "8" } });
    expect(onHostChange).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ id: "extra_mattress", maxQuantity: 8 }),
      ]),
    );
  });
});
