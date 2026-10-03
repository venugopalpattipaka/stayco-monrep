import { describe, expect, it } from "vitest";
import { matchesDestination, propertyCoordinates } from "./locationSearch";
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
});
