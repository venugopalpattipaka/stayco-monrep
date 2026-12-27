// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MIN_PROPERTY_DESCRIPTION_LENGTH,
  PROPERTY_DESCRIPTION_MIN_ERROR,
  countTrimmedDescriptionChars,
  validatePropertyDescription,
} from "../../functions/src/domain/propertyValidation";
import {
  INDIA_EMPTY_COORDS_ERROR,
  INDIA_INVALID_FORMAT_ERROR,
  INDIA_OUTSIDE_BOUNDS_ERROR,
  isWithinIndia,
  validateIndiaCoordinates,
} from "../../functions/src/domain/indiaLocation";
import { ownerPropertySchema } from "@/services/validation";
import { matchesSearchFilters, toProperty } from "@/services/propertyService";
import { hasUnavailableNight } from "@/services/availabilityService";
import { defaultSearchFilters } from "@/utils/searchParams";
import type { OwnerPropertyDraft, AvailabilityDayDocument } from "@/types/firestore";
import type { Property } from "@/types/property";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function makeProperty(overrides: Partial<Property> = {}): Property {
  return {
    id: "prop-test-1",
    slug: "test-farmstay",
    title: "Green Valley Farmstay",
    location: "Hyderabad, Telangana",
    region: "Hyderabad",
    type: "Farmstay",
    pricePerNight: 20000,
    cleaningFee: 0,
    serviceFeePercent: 0,
    taxPercent: 18,
    bedrooms: 3,
    beds: 3,
    bathrooms: 3,
    guests: 6,
    images: ["https://example.com/1.jpg"],
    summary: "A".repeat(60),
    description: "A".repeat(60),
    highlights: [],
    amenities: ["Wi-Fi", "Pool"],
    houseRules: [],
    checkIn: "14:00",
    checkOut: "11:00",
    cancellationPolicy: "Flexible",
    instantBook: true,
    availability: { label: "Open", detail: "Open" },
    host: { name: "Host", role: "Owner", note: "" },
    ...overrides,
  };
}

describe("Issue 1: Property description minimum 50 characters", () => {
  it("validates all edge cases accurately after trimming whitespace", () => {
    expect(MIN_PROPERTY_DESCRIPTION_LENGTH).toBe(50);
    // Invalid cases
    expect(validatePropertyDescription("")).toBe(PROPERTY_DESCRIPTION_MIN_ERROR);
    expect(validatePropertyDescription("A")).toBe(PROPERTY_DESCRIPTION_MIN_ERROR);
    expect(validatePropertyDescription("Ten chars!")).toBe(PROPERTY_DESCRIPTION_MIN_ERROR);
    expect(validatePropertyDescription("a".repeat(49))).toBe(PROPERTY_DESCRIPTION_MIN_ERROR);
    expect(validatePropertyDescription("     \n\t   ")).toBe(PROPERTY_DESCRIPTION_MIN_ERROR);
    expect(validatePropertyDescription(`   ${"a".repeat(49)}   `)).toBe(
      PROPERTY_DESCRIPTION_MIN_ERROR,
    );
    // Valid cases
    expect(validatePropertyDescription("a".repeat(50))).toBeNull();
    expect(validatePropertyDescription("a".repeat(80))).toBeNull();
    expect(validatePropertyDescription(`   ${"a".repeat(50)}   `)).toBeNull();
    expect(
      validatePropertyDescription("Line one with twenty\nLine two with twenty\nLine three!"),
    ).toBeNull();
    // Unicode (Telugu + emoji)
    const unicode50 = "హైదరాబాద్ ప్రకృతి విల్లా ".repeat(3).trim();
    expect(countTrimmedDescriptionChars(unicode50)).toBeGreaterThanOrEqual(50);
    expect(validatePropertyDescription(unicode50)).toBeNull();
    // Very long (> 5000 chars) rejected
    expect(validatePropertyDescription("a".repeat(5001))).toContain("5,000");
  });

  it("enforces 50-char minimum inside ownerPropertySchema", () => {
    const base = {
      category: "Farmstay",
      name: "Oakwood Farmstay",
      address: "123 Orchard Road",
      city: "Hyderabad",
      state: "Telangana",
      postcode: "500001",
      guests: 4,
      bedrooms: 2,
      beds: 2,
      bathrooms: 2,
      basePrice: 20000,
      cleaningFee: 0,
      serviceFee: 0,
      minimumStay: 1,
      bookingMode: "instant" as const,
    };
    expect(ownerPropertySchema.safeParse({ ...base, description: "A" }).success).toBe(false);
    expect(ownerPropertySchema.safeParse({ ...base, description: "a".repeat(49) }).success).toBe(
      false,
    );
    expect(ownerPropertySchema.safeParse({ ...base, description: "a".repeat(50) }).success).toBe(
      true,
    );
  });
});

describe("Issue 2: Farmstay ₹20,000 search price & category filtering", () => {
  it("matches Farmstays at ₹14,999, ₹15,000, ₹15,001, and ₹20,000 accurately without ₹15k cap", () => {
    const farm14999 = makeProperty({ id: "f1", pricePerNight: 14999 });
    const farm15000 = makeProperty({ id: "f2", pricePerNight: 15000 });
    const farm15001 = makeProperty({ id: "f3", pricePerNight: 15001 });
    const farm20000 = makeProperty({ id: "f4", pricePerNight: 20000 });

    const above15k = { ...defaultSearchFilters, types: ["Farmstay"], minPrice: 15000, maxPrice: null };
    expect(matchesSearchFilters(farm14999, above15k)).toBe(false);
    expect(matchesSearchFilters(farm15000, above15k)).toBe(true);
    expect(matchesSearchFilters(farm15001, above15k)).toBe(true);
    expect(matchesSearchFilters(farm20000, above15k)).toBe(true);

    const range15kTo25k = {
      ...defaultSearchFilters,
      types: ["Farmstay"],
      minPrice: 15000,
      maxPrice: 25000,
    };
    expect(matchesSearchFilters(farm20000, range15kTo25k)).toBe(true);

    const rangeExcluding20k = {
      ...defaultSearchFilters,
      types: ["Farmstay"],
      minPrice: 5000,
      maxPrice: 15000,
    };
    expect(matchesSearchFilters(farm20000, rangeExcluding20k)).toBe(false);
    expect(matchesSearchFilters(farm15000, rangeExcluding20k)).toBe(true);
  });

  it("matches case-insensitive Farmstay categories, multi-unit ₹20,000 rates, and weekend dynamic prices", () => {
    const lowercaseCat = makeProperty({
      type: "farmstay" as Property["type"],
      pricePerNight: 20000,
    });
    expect(
      matchesSearchFilters(lowercaseCat, {
        ...defaultSearchFilters,
        types: ["Farmstay"],
        minPrice: 15000,
      }),
    ).toBe(true);

    // Multi-unit farmstay where basePrice is 12,000 but luxury unit is 20,000
    const multiUnitFarm = makeProperty({
      pricePerNight: 12000,
      units: [
        { name: "Standard Cottage", quantity: 1, maxGuests: 2, bedrooms: 1, bathrooms: 1, pricePerNight: 12000 },
        { name: "Grand Pool Farmhouse", quantity: 1, maxGuests: 6, bedrooms: 3, bathrooms: 3, pricePerNight: 20000 },
      ],
    });
    expect(
      matchesSearchFilters(multiUnitFarm, {
        ...defaultSearchFilters,
        types: ["Farmstay"],
        minPrice: 18000,
        maxPrice: 22000,
      }),
    ).toBe(true);

    // Weekend dynamic price pushes ₹16,000 base to ₹20,000 on Saturday
    const dynamicFarm = makeProperty({
      pricePerNight: 16000,
      weekendPremium: 25,
      weekendNightlyRate: 20000,
    });
    expect(
      matchesSearchFilters(dynamicFarm, {
        ...defaultSearchFilters,
        types: ["Farmstay"],
        checkIn: "2026-12-26", // Saturday
        checkOut: "2026-12-27",
        minPrice: 19000,
        maxPrice: 21000,
      }),
    ).toBe(true);
  });
});

describe("Issue 3: Cover photo designation preserves gallery ordering", () => {
  it("places isCover photo first in toProperty() while keeping all gallery photos in original order", () => {
    const draft = {
      ownerId: "owner-1",
      status: "published",
      category: "Farmstay",
      name: "Palm Retreat",
      tagline: "",
      description: "A".repeat(60),
      address: "Road 1",
      city: "Hyderabad",
      state: "Telangana",
      postcode: "500001",
      landmark: "",
      googleMapsLink: "",
      latitude: 17.385,
      longitude: 78.4867,
      guests: 4,
      bedrooms: 2,
      beds: 2,
      bathrooms: 2,
      amenities: [],
      houseRules: [],
      checkIn: "14:00",
      checkOut: "11:00",
      cancellationPolicy: "Flexible",
      images: [
        { id: "img-1", name: "gallery1.jpg", url: "https://example.com/g1.jpg", path: "p/g1", isCover: false },
        { id: "img-2", name: "cover.jpg", url: "https://example.com/cover.jpg", path: "p/cover", isCover: true },
        { id: "img-3", name: "gallery2.jpg", url: "https://example.com/g2.jpg", path: "p/g2", isCover: false },
      ],
      basePrice: 20000,
      cleaningFee: 0,
      serviceFee: 0,
      weekendPremium: 0,
      minimumStay: 1,
      bookingMode: "instant",
      freeCancellation: true,
      currentStep: 0,
    } as unknown as OwnerPropertyDraft & Record<string, unknown>;

    const property = toProperty("prop-cover-1", draft);
    expect(property.images).toEqual([
      "https://example.com/cover.jpg",
      "https://example.com/g1.jpg",
      "https://example.com/g2.jpg",
    ]);
  });
});

describe("Issue 4: India-specific map pin validation", () => {
  it("handles empty, partial, malformed, and out-of-range coordinates with India-specific messages", () => {
    expect(validateIndiaCoordinates("", "")).toEqual({
      valid: false,
      reason: "empty",
      message: INDIA_EMPTY_COORDS_ERROR,
    });
    expect(validateIndiaCoordinates("17.385", "")).toEqual({
      valid: false,
      reason: "empty",
      message: INDIA_EMPTY_COORDS_ERROR,
    });
    expect(validateIndiaCoordinates("", "78.4867")).toEqual({
      valid: false,
      reason: "empty",
      message: INDIA_EMPTY_COORDS_ERROR,
    });
    expect(validateIndiaCoordinates("abc", "78.4867")).toEqual({
      valid: false,
      reason: "format",
      message: INDIA_INVALID_FORMAT_ERROR,
    });
    expect(validateIndiaCoordinates(95, 78.4867)).toEqual({
      valid: false,
      reason: "format",
      message: INDIA_INVALID_FORMAT_ERROR,
    });
    expect(validateIndiaCoordinates(17.385, 190)).toEqual({
      valid: false,
      reason: "format",
      message: INDIA_INVALID_FORMAT_ERROR,
    });
  });

  it("accepts major Indian cities and islands (Andaman & Nicobar, Lakshadweep)", () => {
    const validIndianPlaces: Array<[string, number, number]> = [
      ["Hyderabad", 17.385, 78.4867],
      ["Vijayawada", 16.5062, 80.648],
      ["Mumbai", 19.076, 72.8777],
      ["Delhi", 28.6139, 77.209],
      ["Bengaluru", 12.9716, 77.5946],
      ["Chennai", 13.0827, 80.2707],
      ["Jaipur", 26.9124, 75.7873],
      ["Panaji (Goa)", 15.4909, 73.8278],
      ["Kochi", 9.9312, 76.2673],
      ["Kolkata", 22.5726, 88.3639],
      ["Port Blair (Andaman)", 11.6234, 92.7265],
      ["Great Nicobar", 7.0, 93.8],
      ["Kavaratti (Lakshadweep)", 10.5667, 72.6417],
    ];
    for (const [label, lat, lng] of validIndianPlaces) {
      expect(isWithinIndia(lat, lng), `${label} should be inside India`).toBe(true);
      expect(validateIndiaCoordinates(lat, lng).valid, `${label} should validate`).toBe(true);
    }
  });

  it("rejects neighboring countries and surrounding oceans", () => {
    const outsideIndia: Array<[string, number, number]> = [
      ["Lahore, Pakistan", 31.5204, 74.3587],
      ["Karachi, Pakistan", 24.8607, 67.0011],
      ["Kathmandu, Nepal", 27.7172, 85.324],
      ["Thimphu, Bhutan", 27.4728, 89.639],
      ["Dhaka, Bangladesh", 23.8103, 90.4125],
      ["Colombo, Sri Lanka", 6.9271, 79.8612],
      ["Lhasa, China", 29.65, 91.1],
      ["Naypyidaw, Myanmar", 19.7633, 96.0785],
      ["Arabian Sea", 15.0, 68.0],
      ["Bay of Bengal", 14.0, 86.0],
      ["Indian Ocean", 5.0, 77.0],
      ["London, UK", 51.5074, -0.1278],
    ];
    for (const [label, lat, lng] of outsideIndia) {
      expect(isWithinIndia(lat, lng), `${label} should be outside India`).toBe(false);
      expect(validateIndiaCoordinates(lat, lng)).toEqual({
        valid: false,
        reason: "outside_india",
        message: INDIA_OUTSIDE_BOUNDS_ERROR,
      });
    }
  });
});

describe("Issue 6: Search availability overlap & adjacent dates", () => {
  const makeDay = (overrides: Partial<AvailabilityDayDocument>): AvailabilityDayDocument =>
    ({
      id: "prop-1_2026-12-30",
      propertyId: "prop-1",
      date: "2026-12-30",
      status: "booked",
      ...overrides,
    }) as AvailabilityDayDocument;

  it("excludes overlapping confirmed, held, and blocked nights while allowing adjacent checkout/check-in dates", () => {
    // Dec 30 booked -> Dec 30-31 is unavailable
    expect(hasUnavailableNight([makeDay({ date: "2026-12-30", status: "booked" })], "2026-12-30", "2026-12-31")).toBe(true);
    // Dec 30 held -> Dec 30-31 is unavailable
    expect(hasUnavailableNight([makeDay({ date: "2026-12-30", status: "held" })], "2026-12-30", "2026-12-31")).toBe(true);
    // Dec 30 blocked -> Dec 30-31 is unavailable
    expect(hasUnavailableNight([makeDay({ date: "2026-12-30", status: "blocked" })], "2026-12-30", "2026-12-31")).toBe(true);
    // Adjacent stay: previous guest occupied Dec 29 (checks out Dec 30), new guest checks in Dec 30 -> ALLOWED
    expect(hasUnavailableNight([makeDay({ date: "2026-12-29", status: "booked" })], "2026-12-30", "2026-12-31")).toBe(false);
    // Adjacent stay: next guest occupies Dec 31, new guest checks out Dec 31 -> ALLOWED
    expect(hasUnavailableNight([makeDay({ date: "2026-12-31", status: "booked" })], "2026-12-30", "2026-12-31")).toBe(false);
    // Multi-unit: 2 units total, only 1 unit booked on Dec 30 -> still available
    expect(
      hasUnavailableNight(
        [makeDay({ id: "prop-1_u1_2026-12-30", unitId: "u1", date: "2026-12-30", status: "booked" })],
        "2026-12-30",
        "2026-12-31",
        2,
      ),
    ).toBe(false);
    // Multi-unit: 2 units total, both units booked on Dec 30 -> unavailable
    expect(
      hasUnavailableNight(
        [
          makeDay({ id: "prop-1_u1_2026-12-30", unitId: "u1", date: "2026-12-30", status: "booked" }),
          makeDay({ id: "prop-1_u2_2026-12-30", unitId: "u2", date: "2026-12-30", status: "held" }),
        ],
        "2026-12-30",
        "2026-12-31",
        2,
      ),
    ).toBe(true);
  });
});

describe("Issue 7: Bathroom filter consistency", () => {
  it("excludes properties with fewer bathrooms than requested and never sums separate units' bathrooms", () => {
    const bath1 = makeProperty({ id: "b1", bathrooms: 1 });
    const bath2 = makeProperty({ id: "b2", bathrooms: 2 });
    const bath3 = makeProperty({ id: "b3", bathrooms: 3 });
    const bath4 = makeProperty({ id: "b4", bathrooms: 4 });

    const filter3Baths = { ...defaultSearchFilters, bathrooms: 3 };
    expect(matchesSearchFilters(bath1, filter3Baths)).toBe(false);
    expect(matchesSearchFilters(bath2, filter3Baths)).toBe(false);
    expect(matchesSearchFilters(bath3, filter3Baths)).toBe(true);
    expect(matchesSearchFilters(bath4, filter3Baths)).toBe(true);

    // Multi-unit property with TWO separate 2-bathroom cottages (property.bathrooms mistakenly summed to 4)
    // Must NOT match 3+ bathroom filter because no individual bookable unit has 3+ bathrooms!
    const twoCottages2BathsEach = makeProperty({
      id: "multi-2bath",
      bathrooms: 4,
      units: [
        { name: "Cottage A", quantity: 1, maxGuests: 4, bedrooms: 2, bathrooms: 2, pricePerNight: 8000 },
        { name: "Cottage B", quantity: 1, maxGuests: 4, bedrooms: 2, bathrooms: 2, pricePerNight: 8000 },
      ],
    });
    expect(matchesSearchFilters(twoCottages2BathsEach, filter3Baths)).toBe(false);

    // Multi-unit property where one unit has 3 bathrooms -> matches 3+ bathrooms
    const mixedUnits = makeProperty({
      id: "multi-mixed",
      bathrooms: 2,
      units: [
        { name: "Studio", quantity: 1, maxGuests: 2, bedrooms: 1, bathrooms: 1, pricePerNight: 5000 },
        { name: "Grand Villa", quantity: 1, maxGuests: 6, bedrooms: 3, bathrooms: 3, pricePerNight: 20000 },
      ],
    });
    expect(
      matchesSearchFilters(mixedUnits, {
        ...defaultSearchFilters,
        types: ["Farmstay"],
        bathrooms: 3,
        minPrice: 15000,
        guests: 4,
      }),
    ).toBe(true);
    // Combined filter where the 3-bath unit costs 20,000 but maxPrice is 10,000 -> no SINGLE unit satisfies both!
    expect(
      matchesSearchFilters(mixedUnits, {
        ...defaultSearchFilters,
        bathrooms: 3,
        maxPrice: 10000,
      }),
    ).toBe(false);
  });
});
