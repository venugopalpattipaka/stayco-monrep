"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assignGuestRecordId = exports.assignBookingReference = void 0;
exports.bookingMinute = bookingMinute;
exports.formatReference = formatReference;
exports.ensureCustomerReference = ensureCustomerReference;
const firestore_1 = require("firebase-admin/firestore");
const firestore_2 = require("firebase-functions/firestore");
const https_1 = require("firebase-functions/https");
function bookingMinute(date) {
    if (!Number.isFinite(date.getTime()))
        throw new Error("Invalid booking creation time.");
    const india = new Date(date.getTime() + 330 * 60000);
    return india.toISOString().slice(2, 16).replace(/[-T:]/g, "");
}
function formatReference(prefix, sequence, width) {
    if (!Number.isSafeInteger(sequence) || sequence < 1 || sequence >= 10 ** width)
        throw new https_1.HttpsError("resource-exhausted", "Reference sequence exhausted; administrator attention required.");
    return prefix + String(sequence).padStart(width, "0");
}
async function ensureCustomerReference(ref, kind) {
    return (0, firestore_1.getFirestore)().runTransaction(async (tx) => {
        const doc = await tx.get(ref);
        if (!doc.exists)
            return;
        const field = kind === "booking" ? "bookingReference" : "guestRecordId";
        if (typeof doc.get(field) === "string" && doc.get(field))
            return doc.get(field);
        if (kind === "guest" && doc.get("role") !== "guest")
            return;
        const created = doc.get("createdAt");
        if (kind === "booking" && !(created instanceof firestore_1.Timestamp))
            throw new https_1.HttpsError("failed-precondition", "Booking creation timestamp is required for reference assignment.");
        const prefix = kind === "booking" ? bookingMinute(created.toDate()) : "GU";
        const counterRef = (0, firestore_1.getFirestore)().doc(`systemCounters/${kind === "booking" ? `booking_${prefix}` : "guest"}`);
        const counter = await tx.get(counterRef);
        const next = Number(counter.get("next") ?? 0) + 1;
        const reference = formatReference(prefix, next, kind === "booking" ? 3 : 7);
        tx.set(counterRef, { next, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        tx.update(ref, { [field]: reference });
        return reference;
    });
}
exports.assignBookingReference = (0, firestore_2.onDocumentWritten)({ document: "bookings/{id}", region: "asia-south1", retry: true }, async (event) => {
    if (event.data?.after.exists)
        await ensureCustomerReference(event.data.after.ref, "booking");
});
exports.assignGuestRecordId = (0, firestore_2.onDocumentWritten)({ document: "users/{id}", region: "asia-south1", retry: true }, async (event) => {
    if (event.data?.after.exists)
        await ensureCustomerReference(event.data.after.ref, "guest");
});
