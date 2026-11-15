import { describe, it, expect, vi } from "vitest";
import { submitGuestReview, getPropertyGuestReviews, checkBookingHasReview } from "./reviewService";

const mockSetDoc = vi.fn().mockResolvedValue(undefined);
const mockGetDocs = vi.fn();

vi.mock("@/lib/firebase", () => ({
  firestore: {},
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  doc: vi.fn((_fs, coll, id) => ({ id, path: `${coll}/${id}` })),
  query: vi.fn(),
  where: vi.fn(),
  serverTimestamp: () => "MOCK_TIMESTAMP",
  setDoc: (...args: unknown[]) => mockSetDoc(...args),
  getDocs: (...args: unknown[]) => mockGetDocs(...args),
}));

describe("Review Service", () => {
  it("submits guest review into reviews collection with serialized body", async () => {
    const result = await submitGuestReview("guest_123", {
      bookingId: "b_abc",
      propertyId: "prop_xyz",
      score: 9,
      text: "The villa was peaceful, clean, and spacious.",
      categories: { Cleanliness: 10, Comfort: 9 },
      topics: ["Cleanliness", "Comfort"],
      authorName: "Kavya",
    });

    expect(result.success).toBe(true);
    expect(result.reviewId).toBe("rev_b_abc_guest_123");
    expect(mockSetDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: "reviews/rev_b_abc_guest_123" }),
      expect.objectContaining({
        authorId: "guest_123",
        propertyId: "prop_xyz",
        bookingId: "b_abc",
        status: "pending",
        body: expect.stringContaining("peaceful, clean, and spacious"),
      }),
    );
  });

  it("checks whether a booking already has a review", async () => {
    mockGetDocs.mockResolvedValueOnce({ empty: false });
    const exists = await checkBookingHasReview("b_abc", "guest_123");
    expect(exists).toBe(true);

    mockGetDocs.mockResolvedValueOnce({ empty: true });
    const notExists = await checkBookingHasReview("b_abc", "other_guest");
    expect(notExists).toBe(false);
  });

  it("parses stored review body into GuestReview objects", async () => {
    mockGetDocs.mockResolvedValueOnce({
      forEach: (cb: (doc: unknown) => void) => {
        cb({
          id: "rev_1",
          data: () => ({
            authorId: "guest_1",
            propertyId: "prop_xyz",
            bookingId: "b_1",
            status: "pending",
            body: JSON.stringify({
              text: "Had a great time with family.",
              score: 8.5,
              authorName: "Rohan",
              country: "India",
              categories: { Cleanliness: 9 },
              topics: ["Comfort"],
            }),
          }),
        });
      },
    });

    const reviews = await getPropertyGuestReviews("prop_xyz");
    expect(reviews).toHaveLength(1);
    expect(reviews[0].name).toBe("Rohan");
    expect(reviews[0].score).toBe(8.5);
    expect(reviews[0].text).toBe("Had a great time with family.");
    expect(reviews[0].categories.Cleanliness).toBe(9);
  });
});

