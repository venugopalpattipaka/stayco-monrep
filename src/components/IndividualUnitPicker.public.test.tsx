// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
const api = vi.hoisted(() => ({ list: vi.fn(), booking: vi.fn() }));
vi.mock("@/features/auth/AuthProvider", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/lib/firebase", () => ({ firebaseFunctions: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => api.list }));
vi.mock("@/services/individualBookingService", () => ({ individualCommand: api.booking }));
import IndividualUnitPicker from "./IndividualUnitPicker";
const props = {
  propertyId: "p",
  propertyTitle: "Stay",
  checkIn: "2030-01-01",
  checkOut: "2030-01-02",
  guests: 1,
  bookingEnabled: true,
  previewUnits: [{ name: "Maintenance unit", maxGuests: 4, pricePerNight: 1000 }],
};
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("uses only public eligible units before sign-in, never submitted previews", async () => {
  api.list.mockResolvedValue({
    data: {
      units: [
        {
          id: "u",
          name: "Open unit",
          maxGuests: 2,
          pricePerNight: 1200,
          images: ["https://example.com/open-unit-cover.jpg"],
        },
      ],
    },
  });
  render(
    <MemoryRouter>
      <IndividualUnitPicker {...props} />
    </MemoryRouter>,
  );
  await screen.findByText("Open unit");
  expect(screen.getByRole("img", { name: "Open unit thumbnail" }).getAttribute("src")).toBe(
    "https://example.com/open-unit-cover.jpg",
  );
  expect(screen.queryByText("Maintenance unit")).toBeNull();
  expect(api.booking).not.toHaveBeenCalled();
});
it("does not restore stale previews if the public query fails", async () => {
  api.list.mockRejectedValue(new Error("Offline"));
  render(
    <MemoryRouter>
      <IndividualUnitPicker {...props} />
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.getByText(/temporarily unavailable/)).toBeTruthy());
  expect(screen.queryByRole("checkbox")).toBeNull();
});
