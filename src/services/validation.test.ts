import { describe, expect, it } from "vitest";
import {
  ownerApplicationSchema,
  ownerPropertySchema,
  signUpSchema,
  wishlistSchema,
} from "@/services/validation";

describe("authentication and Firestore validation", () => {
  it("requires a valid sign-up identity", () => {
    expect(
      signUpSchema.safeParse({
        displayName: "A",
        email: "not-an-email",
        password: "short",
      }).success,
    ).toBe(false);
  });
  it("requires stable wishlist identifiers", () => {
    expect(
      wishlistSchema.safeParse({
        propertyId: "property-1",
        propertySlug: "sample-stay",
      }).success,
    ).toBe(true);
  });
  it("rejects incomplete owner applications", () => {
    expect(ownerApplicationSchema.safeParse({ message: "Too short" }).success).toBe(false);
  });
  it("requires core property information before submission", () => {
    expect(
      ownerPropertySchema.safeParse({
        category: "Villa",
        name: "A",
        description: "short",
        address: "x",
        city: "x",
        state: "x",
        postcode: "x",
        guests: 0,
        bedrooms: 0,
        beds: 0,
        bathrooms: 0,
        basePrice: 0,
        cleaningFee: 0,
        serviceFee: 0,
        minimumStay: 0,
        bookingMode: "request",
      }).success,
    ).toBe(false);
  });
});
