// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { properties } from "@/data/properties";
import { PropertyCard } from "./PropertyCard";

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({ user: null, isConfigured: false }),
}));

afterEach(cleanup);

it("gives repeated property-card actions contextual accessible names", () => {
  const property = properties[0];
  render(
    <MemoryRouter>
      <PropertyCard property={property} />
    </MemoryRouter>,
  );

  expect(screen.getByRole("link", { name: `Show more about ${property.title}` })).toHaveAttribute(
    "href",
    `/properties/${property.slug}`,
  );
  expect(
    screen.getByRole("link", { name: `See availability for ${property.title}` }),
  ).toHaveAttribute("href", `/properties/${property.slug}`);
});
