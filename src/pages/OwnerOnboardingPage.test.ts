// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
const api = vi.hoisted(() => ({ save: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({ user: { uid: "guest" }, roles: [], isConfigured: true }),
}));
vi.mock("@/services/ownerService", () => ({
  applyForOwner: api.save,
  updateOwnerApplication: api.save,
  listOwnerApplications: async () => [
    {
      id: "draft",
      status: "pending",
      propertyProfile: {
        name: "Test stay",
        description:
          "Peaceful private farmstay with shaded gardens, veranda seating, and modern family amenities.",
        basePrice: "900",
        latitude: 17.98,
        longitude: 79.6,
      },
    },
  ],
}));
import { OwnerOnboardingPage } from "./OwnerOnboardingPage";
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("merges capacity and pricing, retains mode drafts, and saves totals from individual units", async () => {
  const { container } = render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/host/onboarding?application=draft"] },
      createElement(OwnerOnboardingPage),
    ),
  );
  await screen.findByDisplayValue("Test stay");
  const descriptionSection = screen.getByLabelText("Description *").closest("section");
  expect(descriptionSection?.textContent).not.toContain("Capacity");
  expect(screen.getAllByLabelText("Base price per night (INR) *")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: /Yes, add separate units/ }));
  expect(screen.queryByLabelText("Base price per night (INR) *")).toBeNull();
  expect(screen.queryByRole("heading", { name: "Capacity" })).toBeNull();
  fireEvent.change(screen.getByLabelText("Unit 1 name *"), { target: { value: "Cottage A" } });
  fireEvent.change(screen.getByLabelText("Bedrooms"), { target: { value: "2" } });
  fireEvent.change(screen.getByLabelText(/Price per night/), { target: { value: "1200" } });
  fireEvent.click(screen.getByRole("button", { name: /Add unit/ }));
  fireEvent.change(screen.getByLabelText("Unit 2 name *"), { target: { value: "Cottage B" } });
  fireEvent.change(screen.getAllByLabelText(/Price per night/)[1], { target: { value: "1500" } });
  expect(screen.getAllByLabelText("Weekend premium")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: /No, one property booking/ }));
  expect(screen.getByLabelText("Base price per night (INR) *")).toHaveProperty("value", "900");
  fireEvent.click(screen.getByRole("button", { name: /Yes, add separate units/ }));
  expect(screen.getByLabelText("Unit 1 name *")).toHaveProperty("value", "Cottage A");
  fireEvent.submit(container.querySelector("form")!);
  await waitFor(() =>
    expect(api.save).toHaveBeenCalledWith(
      "draft",
      expect.any(String),
      expect.objectContaining({ latitude: 17.98, longitude: 79.6 }),
    ),
  );
  await waitFor(() =>
    expect(api.save).toHaveBeenCalledWith(
      "draft",
      expect.any(String),
      expect.objectContaining({
        bedrooms: 3,
        bathrooms: 2,
        guests: 8,
        basePrice: "1200",
        units: expect.arrayContaining([
          expect.objectContaining({ name: "Cottage A", bedrooms: 2 }),
        ]),
      }),
    ),
  );
});
