import { firestore } from "@/lib/firebase";
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import type { GuestReview } from "@/components/GuestReviews";

export interface ReviewSubmissionPayload {
  bookingId: string;
  propertyId: string;
  score: number; // 1 to 10
  text: string;
  categories?: Partial<Record<string, number>>;
  topics?: string[];
  authorName?: string;
  country?: string;
}

export interface StoredReviewDoc {
  authorId: string;
  propertyId: string;
  bookingId: string;
  status: "pending" | "approved";
  body: string;
  createdAt?: unknown;
}

export async function submitGuestReview(
  userId: string,
  payload: ReviewSubmissionPayload,
): Promise<{ success: boolean; reviewId: string }> {
  if (!firestore) throw new Error("Firestore is not initialized.");
  if (!userId) throw new Error("User must be authenticated to submit a review.");
  if (!payload.bookingId || !payload.propertyId) {
    throw new Error("Booking ID and Property ID are required.");
  }
  if (!payload.text || payload.text.trim().length === 0) {
    throw new Error("Review text cannot be empty.");
  }

  const reviewId = `rev_${payload.bookingId}_${userId}`;
  const serializedBody = JSON.stringify({
    text: payload.text.trim(),
    score: Math.max(1, Math.min(10, payload.score || 10)),
    categories: payload.categories || {},
    topics: payload.topics || ["Comfort", "Cleanliness"],
    authorName: payload.authorName || "Guest",
    country: payload.country || "India",
  });

  const reviewDoc = {
    authorId: userId,
    propertyId: payload.propertyId,
    bookingId: payload.bookingId,
    status: "pending" as const,
    body: serializedBody,
    createdAt: serverTimestamp(),
  };

  await setDoc(doc(firestore, "reviews", reviewId), reviewDoc);
  return { success: true, reviewId };
}

export async function checkBookingHasReview(
  bookingId: string,
  userId: string,
): Promise<boolean> {
  if (!firestore || !bookingId || !userId) return false;
  try {
    const reviewId = `rev_${bookingId}_${userId}`;
    const snap = await getDocs(
      query(
        collection(firestore, "reviews"),
        where("bookingId", "==", bookingId),
        where("authorId", "==", userId),
      ),
    );
    return !snap.empty;
  } catch {
    return false;
  }
}

export async function getPropertyGuestReviews(
  propertyId: string,
): Promise<GuestReview[]> {
  if (!firestore || !propertyId) return [];
  try {
    const q = query(
      collection(firestore, "reviews"),
      where("propertyId", "==", propertyId),
      where("status", "==", "approved"),
    );
    const snap = await getDocs(q);
    const reviews: GuestReview[] = [];

    snap.forEach((d) => {
      const data = d.data() as StoredReviewDoc;
      let text = data.body;
      let score = 9.0;
      let name = "Verified Guest";
      let country = "India";
      let categories: Partial<Record<string, number>> = {};
      let topics: string[] = ["Comfort", "Location"];

      try {
        if (data.body && data.body.startsWith("{")) {
          const parsed = JSON.parse(data.body);
          if (parsed.text) text = parsed.text;
          if (typeof parsed.score === "number") score = parsed.score;
          if (parsed.authorName) name = parsed.authorName;
          if (parsed.country) country = parsed.country;
          if (parsed.categories) categories = parsed.categories;
          if (Array.isArray(parsed.topics)) topics = parsed.topics;
        }
      } catch {
        // Fall back to plain body text
      }

      reviews.push({
        id: d.id,
        name,
        country,
        text,
        score,
        categories,
        topics,
      });
    });

    return reviews;
  } catch {
    return [];
  }
}

