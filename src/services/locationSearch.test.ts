import { describe, expect, it } from "vitest";
import { matchesDestination, propertyCoordinates, sortByDistance } from "./locationSearch";
import type { Property } from "@/types/property";

const hanamkondaProperty = {
  title: "Mango County And Events",
  location: "Hanamkonda, Telangana",
  region: "Hanamkonda",
} as Property;

describe("location-aware search", () => {
  it("treats Warangal and Hanamkonda as neighboring destinations", () => {
    expect(matchesDestination(hanamkondaProperty, "Warangal")).toBe(true);
    expect(matchesDestination(hanamkondaProperty, "Warangal, Telangana")).toBe(true);
    expect(propertyCoordinates(hanamkondaProperty)).toEqual({
      latitude: 17.9999,
      longitude: 79.5781,
    });
  });

  it("uses the Telangana Alair coordinate instead of an ambiguous geocoder result", async () => {
    const { geocodeDestination } = await import("./locationSearch");
    await expect(geocodeDestination("Alair")).resolves.toEqual({
      latitude: 17.6446,
      longitude: 79.0767,
    });
  });

  it("sorts nearby properties from shortest distance to longest", () => {
    const properties = [
      { ...hanamkondaProperty, id: "far", latitude: 18.2, longitude: 79.8 },
      { ...hanamkondaProperty, id: "near", latitude: 17.65, longitude: 79.08 },
    ] as Property[];
    expect(sortByDistance(properties, { latitude: 17.64, longitude: 79.07 }).map((item) => item.id)).toEqual([
      "near",
      "far",
    ]);
  });
});
