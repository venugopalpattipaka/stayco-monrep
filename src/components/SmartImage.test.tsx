// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SmartImage } from "./SmartImage";
import { DEFAULT_STAY_FALLBACK_IMAGE, getOptimizedMediaUrl } from "@/utils/mediaUrl";

afterEach(cleanup);

describe("SmartImage and media URL optimization", () => {
  it("optimizes Unsplash URLs for requested card width and preserves custom R2 URLs untouched", () => {
    expect(
      getOptimizedMediaUrl(
        "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=85",
        640,
        75,
      ),
    ).toBe(
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=640&q=75",
    );

    const r2Url = "https://media-staging.stayco.app/property-images/o1/p1/hero.webp";
    expect(getOptimizedMediaUrl(r2Url, 640)).toBe(r2Url);
  });

  it("falls back to fallbackSrc when a property image fails to load, then shows clean unavailable placeholder if fallback also fails", () => {
    render(
      <SmartImage
        src="https://media-staging.stayco.app/broken-mango-county.jpg"
        fallbackSrc={DEFAULT_STAY_FALLBACK_IMAGE}
        alt="Mango County And Events"
      />,
    );

    const img = screen.getByAltText("Mango County And Events") as HTMLImageElement;
    expect(img.src).toContain("broken-mango-county.jpg");

    fireEvent.error(img);
    expect(img.src).toBe(DEFAULT_STAY_FALLBACK_IMAGE);

    fireEvent.error(img);
    expect(screen.getByText("Photo unavailable")).toBeTruthy();
  });
});
