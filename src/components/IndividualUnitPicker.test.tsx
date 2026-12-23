// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes, useLocation, useSearchParams } from "react-router-dom";
const api = vi.hoisted(() => ({ call: vi.fn() }));
const auth = vi.hoisted(() => ({ user: { uid: "guest" } as { uid: string } | null }));
vi.mock("@/features/auth/AuthProvider", () => ({ useAuth: () => auth }));
vi.mock("@/services/individualBookingService", () => ({ individualCommand: api.call }));
import IndividualUnitPicker, { clearAvailabilityCacheForTesting } from "./IndividualUnitPicker";
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  clearAvailabilityCacheForTesting();
  auth.user = { uid: "guest" };
});
const props = {
  propertyId: "p",
  propertyTitle: "Test stay",
  checkIn: "2030-01-10",
  checkOut: "2030-01-12",
  guests: 4,
};
function CheckoutLocation() {
  return <p>{useLocation().search}</p>;
}
function PropertyRoute({ children }: { children: ReactNode }) {
  const [params] = useSearchParams();
  return params.get("checkout") === "1" ? <CheckoutLocation /> : children;
}
it("resumes the selected unit after login only after checking live availability", async () => {
  api.call.mockResolvedValue({
    units: [
      {
        unitId: "a",
        unitTypeId: "t",
        unitName: "Cottage",
        available: true,
        totalAmount: 2000,
        cancellationPolicy: { name: "Flexible" },
      },
    ],
  });
  render(
    <MemoryRouter initialEntries={["/properties/p?reserveUnit=a"]}>
      <Routes>
        <Route
          path="/properties/p"
          element={
            <PropertyRoute>
              <IndividualUnitPicker {...props} adults={2} children={2} bookingEnabled />
            </PropertyRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
  const location = await screen.findByText(/unitId=a/, {}, { timeout: 4000 });
  expect(location.textContent).toContain("children=2");
  expect(location.textContent).toContain("unitTypeId=t");
  expect(api.call).toHaveBeenCalledWith(
    "list",
    expect.objectContaining({ propertyId: "p", guests: 4 }),
  );
});
it("does not resume a unit that is no longer available", async () => {
  api.call.mockResolvedValue({ units: [] });
  render(
    <MemoryRouter initialEntries={["/properties/p?reserveUnit=a"]}>
      <IndividualUnitPicker {...props} bookingEnabled />
    </MemoryRouter>,
  );
  await screen.findByText(/Your selected unit is no longer available/, {}, { timeout: 4000 });
  expect(screen.queryByRole("link", { name: "Reserve this unit" })).toBeNull();
});
it("shows unit types that can participate in a valid capacity combination", () => {
  render(
    <MemoryRouter>
      <IndividualUnitPicker
        {...props}
        bookingEnabled={false}
        previewUnits={[
          { name: "Small", maxGuests: 2, pricePerNight: 1000 },
          { name: "Family", maxGuests: 6, pricePerNight: 2000 },
        ]}
      />
    </MemoryRouter>,
  );
  expect(screen.getByText("Small")).toBeTruthy();
  expect(screen.getByText("Family")).toBeTruthy();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.getByRole("button", { name: "Reserve this unit" })).toHaveProperty(
    "disabled",
    true,
  );
  expect(api.call).not.toHaveBeenCalled();
});
it("keeps reservation disabled when dates are missing", () => {
  render(
    <MemoryRouter>
      <IndividualUnitPicker
        {...props}
        checkIn=""
        checkOut=""
        bookingEnabled={false}
        previewUnits={[{ name: "Family", quantity: 1, maxGuests: 6, pricePerNight: 2000 }]}
      />
    </MemoryRouter>,
  );

  expect(screen.getByRole("button", { name: "Reserve this unit" })).toHaveProperty(
    "disabled",
    true,
  );
  expect(screen.queryByText("Choose your stay dates")).toBeNull();
});
it("does not redirect an unauthenticated guest before dates are selected", () => {
  auth.user = null;
  render(
    <MemoryRouter initialEntries={["/properties/p"]}>
      <IndividualUnitPicker
        {...props}
        checkIn=""
        checkOut=""
        bookingEnabled
        previewUnits={[{ name: "Family", quantity: 1, maxGuests: 6, pricePerNight: 2000 }]}
      />
    </MemoryRouter>,
  );

  expect(screen.getByRole("button", { name: "Reserve this unit" })).toHaveProperty(
    "disabled",
    true,
  );
  expect(screen.queryByText("Sign in or create an account")).toBeNull();
});
it("updates the selected preview quantity and reservation summary", () => {
  render(
    <MemoryRouter>
      <IndividualUnitPicker
        {...props}
        bookingEnabled={false}
        previewUnits={[{ name: "Family", quantity: 3, maxGuests: 6, pricePerNight: 2000 }]}
      />
    </MemoryRouter>,
  );
  const select = screen.getByRole("combobox", { name: "Quantity of Family" });
  expect(screen.getByText("of 3")).toBeTruthy();
  expect(select).toHaveProperty("value", "0");
  fireEvent.change(select, { target: { value: "2" } });
  expect(select).toHaveProperty("value", "2");
  expect(screen.getByText("Capacity 12 of 4 guests · 2 cottages")).toBeTruthy();
  expect(screen.getAllByText("₹8,000").length).toBeGreaterThan(0);
});
it("keeps multiple preview unit selections independent", () => {
  render(
    <MemoryRouter>
      <IndividualUnitPicker
        {...props}
        bookingEnabled={false}
        previewUnits={[
          { name: "A frame", quantity: 1, maxGuests: 5, pricePerNight: 5000 },
          { name: "Kerala", quantity: 1, maxGuests: 8, pricePerNight: 12000 },
        ]}
      />
    </MemoryRouter>,
  );
  const first = screen.getByRole("combobox", { name: "Quantity of A frame" });
  const second = screen.getByRole("combobox", { name: "Quantity of Kerala" });
  fireEvent.change(first, { target: { value: "1" } });
  fireEvent.change(second, { target: { value: "1" } });
  expect(first).toHaveProperty("value", "1");
  expect(second).toHaveProperty("value", "1");
  expect(screen.getByText("Kerala × 1")).toBeTruthy();
  expect(screen.getByText("A frame × 1")).toBeTruthy();
});
it("only offers units returned as available by the server", async () => {
  api.call.mockResolvedValue({
    units: [
      {
        unitId: "a",
        unitTypeId: "t",
        unitName: "Available cottage",
        available: true,
        totalAmount: 2000,
        cancellationPolicy: { name: "Flexible" },
      },
      { unitId: "b", unitName: "Occupied cottage", available: false },
    ],
  });
  render(
    <MemoryRouter>
      <Routes>
        <Route
          path="/"
          element={
            <PropertyRoute>
              <IndividualUnitPicker {...props} bookingEnabled />
            </PropertyRoute>
          }
        />
        <Route path="/properties/p" element={<CheckoutLocation />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText("Available cottage");
  expect(screen.queryByText("Occupied cottage")).toBeNull();
  fireEvent.change(screen.getByRole("combobox", { name: "Quantity of Available cottage" }), {
    target: { value: "1" },
  });
  expect(screen.getByRole("button", { name: "Reserve this unit" })).toBeTruthy();
  fireEvent.change(screen.getByRole("combobox", { name: "Quantity of Available cottage" }), {
    target: { value: "0" },
  });
  expect(screen.getByRole("button", { name: "Reserve this unit" })).toHaveProperty(
    "disabled",
    true,
  );
});

it("selects only one live unit and updates the reservation to the latest unit", async () => {
  api.call.mockResolvedValue({
    units: ["A", "B"].map((name) => ({
      unitId: name,
      unitTypeId: "t",
      unitName: name,
      available: true,
      totalAmount: 2000,
      cancellationPolicy: { name: "Flexible" },
    })),
  });
  render(
    <MemoryRouter>
      <Routes>
        <Route
          path="/"
          element={
            <PropertyRoute>
              <IndividualUnitPicker {...props} bookingEnabled />
            </PropertyRoute>
          }
        />
        <Route path="/properties/p" element={<CheckoutLocation />} />
      </Routes>
    </MemoryRouter>,
  );
  const first = await screen.findByRole("combobox", { name: "Quantity of A" });
  const second = screen.getByRole("combobox", { name: "Quantity of B" });
  fireEvent.change(first, { target: { value: "1" } });
  expect(first).toHaveProperty("value", "1");
  fireEvent.change(second, { target: { value: "1" } });
  expect(first).toHaveProperty("value", "0");
  expect(second).toHaveProperty("value", "1");
  fireEvent.click(screen.getByRole("button", { name: "Reserve this unit" }));
  expect(screen.getByText(/unitId=B/)).toBeTruthy();
});

it("shows accurate cancellation terms without contradicting strict policies and supports stepper buttons", () => {
  render(
    <MemoryRouter>
      <IndividualUnitPicker
        {...props}
        bookingEnabled={false}
        cancellationPolicy="strict"
        previewUnits={[{ name: "1 BHK Cottage", quantity: 2, maxGuests: 5, pricePerNight: 5000 }]}
      />
    </MemoryRouter>,
  );

  expect(screen.getByText("Strict cancellation")).toBeTruthy();
  expect(screen.queryByText(/Free cancellation available/i)).toBeNull();

  const inc = screen.getByRole("button", { name: "Increase 1 BHK Cottage" });
  const dec = screen.getByRole("button", { name: "Decrease 1 BHK Cottage" });
  fireEvent.click(inc);
  expect(screen.getByRole("combobox", { name: "Quantity of 1 BHK Cottage" })).toHaveProperty(
    "value",
    "1",
  );
  fireEvent.click(dec);
  expect(screen.getByRole("combobox", { name: "Quantity of 1 BHK Cottage" })).toHaveProperty(
    "value",
    "0",
  );
});

it("applies 5% GST per unit up to ₹7,500/night and 18% above ₹7,500/night regardless of stale taxPercent", () => {
  render(
    <MemoryRouter>
      <IndividualUnitPicker
        {...props}
        checkIn="2030-01-10"
        checkOut="2030-01-11"
        bookingEnabled={false}
        taxPercent={8}
        previewUnits={[
          { name: "Standard Cottage", quantity: 2, maxGuests: 3, pricePerNight: 6000 },
          { name: "Luxury Villa", quantity: 1, maxGuests: 4, pricePerNight: 14400 },
        ]}
      />
    </MemoryRouter>,
  );

  // Two ₹6,000 cottages stay in the 5% slab individually -> 12,000 + 600 = ₹12,600 (NOT 18%!)
  fireEvent.click(screen.getByRole("button", { name: "Increase Standard Cottage" }));
  fireEvent.click(screen.getByRole("button", { name: "Increase Standard Cottage" }));
  expect(screen.getByText("Estimated GST (5%)")).toBeTruthy();
  expect(screen.getByText("₹600")).toBeTruthy();
  expect(screen.getAllByText("₹12,600").length).toBeGreaterThanOrEqual(2);

  // Adding a ₹14,400 villa (> ₹7,500/night -> 18% slab = ₹2,592) creates a mixed 5% / 18% quote:
  // Stay subtotal: ₹26,400, GST: 600 + 2,592 = ₹3,192, Total: ₹29,592
  fireEvent.click(screen.getByRole("button", { name: "Increase Luxury Villa" }));
  expect(screen.getByText("Estimated GST (5% / 18%)")).toBeTruthy();
  expect(screen.getByText("₹3,192")).toBeTruthy();
  expect(screen.getAllByText("₹29,592").length).toBeGreaterThanOrEqual(2);
});

it("prices mixed weekday and weekend nights per night so unit card and summary match, and renders mobile reserve bar", () => {
  render(
    <MemoryRouter>
      <IndividualUnitPicker
        {...props}
        checkIn="2027-01-15"
        checkOut="2027-01-17"
        guests={2}
        weekendPremium={20}
        bookingEnabled={false}
        previewUnits={[{ name: "1 BHK Cottage", quantity: 1, maxGuests: 4, pricePerNight: 5000 }]}
      />
    </MemoryRouter>,
  );

  // Fri 15 Jan (weekday ₹5,000) + Sat 16 Jan (weekend ₹6,000) = ₹11,000 (NOT ₹12,000)
  expect(screen.getByText("₹11,000 for 2 nights · Excl. GST")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Increase 1 BHK Cottage" }));

  // Card subtotal, summary Stay subtotal, GST (5% = ₹550), Total (₹11,550), and mobile sticky bar agree
  expect(screen.getAllByText("₹11,000").length).toBeGreaterThanOrEqual(2);
  expect(screen.getByText("Estimated GST (5%)")).toBeTruthy();
  expect(screen.getByText("₹550")).toBeTruthy();
  expect(screen.getAllByText("₹11,550").length).toBeGreaterThanOrEqual(2);
  expect(screen.getByRole("button", { name: "Reserve selected unit" })).toBeTruthy();
});
