// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import type { Property } from "@/types/property";

const property: Property = {
  id: "udaipur-courtyard",
  slug: "udaipur-courtyard-villa",
  title: "Courtyard Villa near the Lakes",
  location: "Udaipur, Rajasthan",
  publicLocation: "Udaipur, Rajasthan",
  region: "Udaipur",
  type: "Villa",
  pricePerNight: 18500,
  cleaningFee: 1500,
  bedrooms: 3,
  beds: 4,
  bathrooms: 3,
  guests: 6,
  images: ["https://images.unsplash.com/photo-1596178067639-5c6e68aea6dc"],
  summary: "A private villa with sunlit courtyards for relaxed family weekends.",
  description: "A calm base near Udaipur's lake walks.",
  highlights: [],
  amenities: ["Wi-Fi", "Pool"],
  houseRules: [],
  checkIn: "2:00 pm",
  checkOut: "11:00 am",
  cancellationPolicy: "Flexible",
  instantBook: false,
  availability: { label: "Available", detail: "Choose dates" },
  host: { name: "StayCo host", role: "Local stay host", note: "" },
};

vi.mock("@/data/business", () => ({
  isProduction: true,
  business: {
    name: "StayCo",
    siteUrl: "https://stayco.app",
    supportEmail: "support@example.com",
    social: { instagram: "", facebook: "", linkedin: "" },
  },
}));
vi.mock("@/hooks/useProperties", () => ({
  usePropertyDetail: vi.fn(() => ({ data: property })),
}));

import { Seo } from "./Seo";

afterEach(() => {
  cleanup();
  document.head.querySelectorAll("meta, link[rel=canonical], #stayco-structured-data").forEach((node) =>
    node.remove(),
  );
});

it("emits production homepage metadata and Organization/WebSite JSON-LD", () => {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <Seo />
    </MemoryRouter>,
  );

  expect(document.title).toContain("Private villas, farmstays and stays in India");
  expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
    "content",
    "index,follow",
  );
  expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://stayco.app/",
  );
  expect(document.head.querySelector('meta[property="og:url"]')).toHaveAttribute(
    "content",
    "https://stayco.app/",
  );
  expect(JSON.parse(document.getElementById("stayco-structured-data")!.textContent!)).toMatchObject({
    "@type": "Organization",
    name: "StayCo",
  });
});

it("emits property-specific metadata and safe lodging structured data", () => {
  render(
    <MemoryRouter initialEntries={["/properties/udaipur-courtyard-villa"]}>
      <Seo />
    </MemoryRouter>,
  );

  expect(document.title).toContain("Courtyard Villa near the Lakes in Udaipur, Rajasthan");
  expect(document.head.querySelector('meta[property="og:image"]')).toHaveAttribute(
    "content",
    "https://images.unsplash.com/photo-1596178067639-5c6e68aea6dc",
  );
  expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://stayco.app/properties/udaipur-courtyard-villa",
  );
  expect(JSON.parse(document.getElementById("stayco-structured-data")!.textContent!)).toMatchObject({
    "@type": "LodgingBusiness",
    name: property.title,
  });
});

it("keeps private routes out of production indexing", () => {
  render(
    <MemoryRouter initialEntries={["/checkout/p"]}>
      <Seo />
    </MemoryRouter>,
  );

  expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex,nofollow",
  );
  expect(document.getElementById("stayco-structured-data")).toBeNull();
});
