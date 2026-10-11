// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
const api = vi.hoisted(() => ({ command: vi.fn(), navigate: vi.fn() }));
vi.mock("@/services/individualBookingService", () => ({ individualCommand: api.command }));
vi.mock("@/features/auth/AuthProvider", () => ({ useAuth: () => ({ user: { uid: "guest" } }) }));
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return { ...actual, useNavigate: () => api.navigate };
});
import IndividualUnitPicker from "./IndividualUnitPicker";
import UnitBookingActions from "./UnitBookingActions";
afterEach(() => {
  cleanup();
  api.command.mockReset();
  api.navigate.mockReset();
});
it("links checkout to the exact selected unit and retained dates", async () => {
  api.command.mockResolvedValue({
    units: [
      {
        available: true,
        unitId: "cottage-1",
        unitTypeId: "cottages",
        unitName: "Cottage 1",
        totalAmount: 2160,
        cancellationPolicy: { name: "flexible" },
      },
    ],
  });
  render(
    createElement(
      MemoryRouter,
      null,
      createElement(IndividualUnitPicker, {
        bookingEnabled: true,
        propertyId: "p",
        propertyTitle: "Resort",
        checkIn: "2030-01-10",
        checkOut: "2030-01-12",
        guests: 2,
      }),
    ),
  );
  const select = await screen.findByLabelText("Quantity of Cottage 1");
  fireEvent.change(select, { target: { value: "1" } });
  const reserve = await screen.findByRole("button", { name: "Reserve this unit" });
  fireEvent.click(reserve);
  await waitFor(() => expect(api.navigate).toHaveBeenCalledTimes(1));
  const target = new URL(api.navigate.mock.calls[0][0], "https://example.test");
  expect(target.searchParams.get("unitId")).toBe("cottage-1");
  expect(target.searchParams.get("checkIn")).toBe("2030-01-10");
  expect(target.searchParams.get("checkOut")).toBe("2030-01-12");
});
it("shows a cancellation preview before sending a destructive cancellation", async () => {
  api.command.mockResolvedValue({ refundAmount: 216000, status: "confirmed" });
  render(createElement(UnitBookingActions, { bookingId: "booking", status: "confirmed" }));
  fireEvent.click(screen.getByRole("button", { name: "Review cancellation" }));
  await screen.findByRole("button", { name: "Confirm cancellation" });
  expect(api.command).toHaveBeenCalledTimes(1);
  expect(api.command).toHaveBeenLastCalledWith("cancelPreview", { bookingId: "booking" });
  fireEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));
  await waitFor(() =>
    expect(api.command).toHaveBeenLastCalledWith("cancel", { bookingId: "booking" }),
  );
});
it("does not offer cancellation on a completed refund", () => {
  render(createElement(UnitBookingActions, { bookingId: "booking", status: "refunded" }));
  expect(screen.queryByRole("button")).toBeNull();
});
