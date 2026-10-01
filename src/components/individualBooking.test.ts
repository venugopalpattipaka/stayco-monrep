// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
const api = vi.hoisted(() => ({ command: vi.fn() }));
vi.mock("@/services/individualBookingService", () => ({ individualCommand: api.command }));
vi.mock("@/features/auth/AuthProvider", () => ({ useAuth: () => ({ user: { uid: "guest" } }) }));
import IndividualUnitPicker from "./IndividualUnitPicker";
import UnitBookingActions from "./UnitBookingActions";
afterEach(() => {
  cleanup();
  api.command.mockReset();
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
  const link = await screen.findByRole("link", { name: "Reserve this unit" });
  const target = new URL(link.getAttribute("href") ?? "", "https://example.test");
  expect(target.searchParams.get("unitId")).toBe("cottage-1");
  expect(target.searchParams.get("checkIn")).toBe("2030-01-10");
  expect(target.searchParams.has("quantity")).toBe(false);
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
