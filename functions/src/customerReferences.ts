import {
  getFirestore,
  FieldValue,
  Timestamp,
  type DocumentReference,
} from "firebase-admin/firestore";
import { onDocumentWritten } from "firebase-functions/firestore";
import { HttpsError } from "firebase-functions/https";

export function bookingMinute(date: Date) {
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid booking creation time.");
  const india = new Date(date.getTime() + 330 * 60000);
  return india.toISOString().slice(2, 16).replace(/[-T:]/g, "");
}
export function formatReference(prefix: string, sequence: number, width: number) {
  if (!Number.isSafeInteger(sequence) || sequence < 1 || sequence >= 10 ** width)
    throw new HttpsError(
      "resource-exhausted",
      "Reference sequence exhausted; administrator attention required.",
    );
  return prefix + String(sequence).padStart(width, "0");
}
export async function ensureCustomerReference(ref: DocumentReference, kind: "booking" | "guest") {
  return getFirestore().runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    if (!doc.exists) return;
    const field = kind === "booking" ? "bookingReference" : "guestRecordId";
    if (typeof doc.get(field) === "string" && doc.get(field)) return doc.get(field);
    if (kind === "guest" && doc.get("role") !== "guest") return;
    const created = doc.get("createdAt");
    if (kind === "booking" && !(created instanceof Timestamp))
      throw new HttpsError(
        "failed-precondition",
        "Booking creation timestamp is required for reference assignment.",
      );
    const prefix = kind === "booking" ? bookingMinute(created.toDate()) : "GU";
    const counterRef = getFirestore().doc(
      `systemCounters/${kind === "booking" ? `booking_${prefix}` : "guest"}`,
    );
    const counter = await tx.get(counterRef);
    const next = Number(counter.get("next") ?? 0) + 1;
    const reference = formatReference(prefix, next, kind === "booking" ? 3 : 7);
    tx.set(counterRef, { next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    tx.update(ref, { [field]: reference });
    return reference;
  });
}
export const assignBookingReference = onDocumentWritten(
  { document: "bookings/{id}", region: "asia-south1", retry: true },
  async (event) => {
    if (event.data?.after.exists) await ensureCustomerReference(event.data.after.ref, "booking");
  },
);
export const assignGuestRecordId = onDocumentWritten(
  { document: "users/{id}", region: "asia-south1", retry: true },
  async (event) => {
    if (event.data?.after.exists) await ensureCustomerReference(event.data.after.ref, "guest");
  },
);
