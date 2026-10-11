// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation } from "react-router-dom";
import { SearchPage } from "./SearchPage";

vi.mock("@/hooks/usePropertySearch", () => ({
  usePropertySearch: () => ({ data: [], error: null, isLoading: false }),
}));
vi.mock("@/components/SearchBar", () => ({ SearchBar: () => null }));
vi.mock("@/features/discovery/components/SearchFiltersPanel", () => ({
  SearchFiltersPanel: () => null,
}));
vi.mock("@/features/discovery/components/PropertyGrid", () => ({
  PropertyGrid: ({ view }: { view: string }) => <div data-testid="results-layout">{view}</div>,
}));
afterEach(cleanup);

function Location() {
  return <output data-testid="url">{useLocation().search}</output>;
}

it("switches from default list to grid and back while retaining search details", () => {
  render(
    <MemoryRouter
      initialEntries={["/search?destination=Goa&guests=3&adults=2&children=1&checkIn=2026-10-15"]}
    >
      <SearchPage />
      <Location />
    </MemoryRouter>,
  );
  expect(screen.getByTestId("results-layout").textContent).toBe("list");
  fireEvent.click(screen.getByRole("button", { name: "Grid" }));
  expect(screen.getByTestId("results-layout").textContent).toBe("grid");
  expect(screen.getByRole("button", { name: "Grid" }).getAttribute("aria-pressed")).toBe("true");
  const params = new URLSearchParams(screen.getByTestId("url").textContent ?? "");
  expect(params.get("view")).toBe("grid");
  expect(params.get("destination")).toBe("Goa");
  expect(params.get("adults")).toBe("2");
  expect(params.get("children")).toBe("1");
  expect(params.get("checkIn")).toBe("2026-10-15");
  fireEvent.click(screen.getByRole("button", { name: "List" }));
  expect(screen.getByTestId("results-layout").textContent).toBe("list");
  expect(screen.getByRole("button", { name: "List" }).getAttribute("aria-pressed")).toBe("true");
});
