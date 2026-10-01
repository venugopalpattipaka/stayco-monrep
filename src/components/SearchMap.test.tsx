// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import type { Property } from "@/types/property";
import SearchMap from "./SearchMap";

afterEach(cleanup);
const properties = [
  {
    id: "one",
    slug: "first-stay",
    title: "First stay",
    location: "Goa",
    images: [],
    pricePerNight: 1000,
  },
  {
    id: "two",
    slug: "second-stay",
    title: "Second stay",
    location: "Hyderabad",
    images: [],
    pricePerNight: 2000,
  },
].map((item) => ({
  ...item,
  region: "India",
  type: "Villa" as const,
  cleaningFee: 0,
  bedrooms: 1,
  beds: 1,
  bathrooms: 1,
  guests: 2,
  summary: "",
  description: "",
  highlights: [],
  amenities: [],
  houseRules: [],
  checkIn: "14:00",
  checkOut: "11:00",
  cancellationPolicy: "",
  instantBook: false,
  availability: { label: "", detail: "" },
  host: { name: "", role: "", note: "" },
})) satisfies Property[];

describe("Search map", () => {
  it("selects an area and preserves booking search parameters", () => {
    render(
      <MemoryRouter>
        <SearchMap
          properties={properties}
          destination="India"
          search="?checkIn=2026-10-01&guests=2"
          loading={false}
          error={null}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.getByTitle("Area map: Goa").getAttribute("src")).toContain("q=Goa");
    fireEvent.click(screen.getByRole("button", { name: /Second stay/ }));
    expect(screen.getByTitle("Area map: Hyderabad").getAttribute("src")).toContain("q=Hyderabad");
    expect(screen.getAllByRole("link", { name: "See availability" })[1].getAttribute("href")).toBe(
      "/properties/second-stay?checkIn=2026-10-01&guests=2",
    );
  });

  it("handles empty results and closes without navigation", () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <SearchMap
          properties={[]}
          destination=""
          search=""
          loading={false}
          error={null}
          onClose={onClose}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText(/No matching stays/)).toBeTruthy();
    expect(screen.queryByTitle(/Area map/)).toBeNull();
    expect(screen.getByRole("link", { name: "StayCo home" }).getAttribute("href")).toBe("/");
    fireEvent.click(screen.getByRole("button", { name: /Back to search/ }));
    expect(onClose).toHaveBeenCalledOnce();
    onClose.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
