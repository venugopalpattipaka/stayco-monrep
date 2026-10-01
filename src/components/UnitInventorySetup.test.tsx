// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
const api = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("@/services/operationsService", () => ({ adminOperation: api.call }));
import UnitInventorySetup from "./UnitInventorySetup";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  api.call.mockReset();
});
it("requires an explicit policy and sends only the property ID and policy", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  api.call.mockResolvedValue({ ok: true });
  render(<UnitInventorySetup propertyId="p" />);
  const button = screen.getByRole("button", { name: "Set up and activate units" });
  expect(button).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByLabelText("Setup cancellation policy"), {
    target: { value: "moderate" },
  });
  fireEvent.click(button);
  await screen.findByRole("status");
  expect(api.call).toHaveBeenCalledWith({
    action: "unit_inventory_setup",
    targetId: "p",
    cancellationPolicy: "moderate",
  });
});
it("shows server failures without reporting success", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  api.call.mockRejectedValue(new Error("Resolve existing holds first."));
  render(<UnitInventorySetup propertyId="p" />);
  fireEvent.change(screen.getByLabelText("Setup cancellation policy"), {
    target: { value: "strict" },
  });
  fireEvent.click(screen.getByRole("button"));
  await screen.findByRole("alert");
  expect(screen.queryByRole("status")).toBeNull();
});
