// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const api = vi.hoisted(() => ({ owner: vi.fn(), admin: vi.fn() }));
vi.mock("@/lib/firebase", () => ({ firebaseFunctions: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => api.owner }));
vi.mock("@/services/operationsService", () => ({ adminOperation: api.admin }));
import UnitBookingControl from "./UnitBookingControl";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  api.owner.mockReset();
  api.admin.mockReset();
});
it("pauses exactly the selected host unit", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  api.owner.mockResolvedValue({ data: { ok: true } });
  render(<UnitBookingControl propertyId="p" unitId="kerala" enabled />);
  fireEvent.click(screen.getByRole("button", { name: "Disable unit booking" }));
  expect(api.owner).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Pause new bookings" }));
  await screen.findByRole("button", { name: "Enable unit booking" });
  expect(api.owner).toHaveBeenCalledWith({ propertyId: "p", unitId: "kerala", enabled: false });
  expect(api.admin).not.toHaveBeenCalled();
});
it("uses the admin action for the exact unit", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  api.admin.mockResolvedValue({ ok: true });
  render(<UnitBookingControl propertyId="p" unitId="a-frame" enabled={false} admin />);
  fireEvent.click(screen.getByRole("button", { name: "Enable unit booking" }));
  fireEvent.click(screen.getByRole("button", { name: "Resume bookings" }));
  await waitFor(() =>
    expect(api.admin).toHaveBeenCalledWith({
      action: "unit_booking_toggle",
      targetId: "p",
      unitId: "a-frame",
      enabled: true,
    }),
  );
});
it("keeps the original state on server rejection", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  api.owner.mockRejectedValue(new Error("Property booking is disabled."));
  render(<UnitBookingControl propertyId="p" unitId="u" enabled={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Enable unit booking" }));
  fireEvent.click(screen.getByRole("button", { name: "Resume bookings" }));
  await screen.findByRole("alert");
  expect(screen.getByRole("button", { name: "Enable unit booking" })).toHaveProperty(
    "disabled",
    false,
  );
});
it("cancels the custom confirmation without changing inventory", () => {
  render(<UnitBookingControl propertyId="p" enabled />);
  fireEvent.click(screen.getByRole("button", { name: "Disable unit booking" }));
  expect(screen.getByRole("dialog")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Keep as is" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(api.owner).not.toHaveBeenCalled();
});
