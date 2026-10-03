// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
const api = vi.hoisted(() => ({ call: vi.fn() }));
const auth = vi.hoisted(() => ({ user: { uid: "guest" } as { uid: string } | null }));
vi.mock("@/features/auth/AuthProvider", () => ({ useAuth: () => auth }));
vi.mock("@/services/individualBookingService", () => ({ individualCommand: api.call }));
import IndividualUnitPicker from "./IndividualUnitPicker";
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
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
          element={<IndividualUnitPicker {...props} adults={2} children={2} bookingEnabled />}
        />
        <Route path="/checkout/p" element={<CheckoutLocation />} />
      </Routes>
    </MemoryRouter>,
  );
  const location = await screen.findByText(/unitId=a/);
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
  await screen.findByText(/Your selected unit is no longer available/);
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
  fireEvent.click(screen.getByRole("button", { name: "Reserve this unit" }));
  expect(screen.getByRole("alert").textContent).toContain("Reservations are not open");
  expect(api.call).not.toHaveBeenCalled();
});
it("shows a date prompt instead of opening checkout when dates are missing", () => {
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

  fireEvent.click(screen.getByRole("button", { name: "Reserve this unit" }));

  expect(screen.getByRole("alert").textContent).toBe(
    "please select check-in and check-out dates to see the availability",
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

  fireEvent.click(screen.getByRole("button", { name: "Reserve this unit" }));

  expect(screen.getByRole("alert").textContent).toBe(
    "please select check-in and check-out dates to see the availability",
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
  expect(screen.getAllByText("₹8,640").length).toBeGreaterThan(0);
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
        <Route path="/" element={<IndividualUnitPicker {...props} bookingEnabled />} />
        <Route path="/checkout/p" element={<CheckoutLocation />} />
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
    false,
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
        <Route path="/" element={<IndividualUnitPicker {...props} bookingEnabled />} />
        <Route path="/checkout/p" element={<CheckoutLocation />} />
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
