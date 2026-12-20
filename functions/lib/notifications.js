"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notify = notify;
exports.confirmationNotificationId = confirmationNotificationId;
exports.notifyIndividualConfirmation = notifyIndividualConfirmation;
const node_crypto_1 = require("node:crypto");
const firestore_1 = require("firebase-admin/firestore");
const logger_1 = require("firebase-functions/logger");
const environmentSafety_js_1 = require("./environmentSafety.js");
const validation_js_1 = require("./domain/validation.js");
const text = (value) => (typeof value === "string" ? value.trim() : "");
function notification(userId, title, body) {
    return {
        userId,
        title,
        body,
        status: "unread",
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    };
}
/** Existing legacy notification behavior, shared with the individual-unit writer. */
async function notify(userId, title, body, db = (0, firestore_1.getFirestore)()) {
    const recipientId = text(userId);
    if (recipientId)
        await db
            .collection("notifications")
            .doc()
            .set(notification(recipientId, title, body));
}
function confirmationNotificationId(bookingId, recipientId, type) {
    return (0, node_crypto_1.createHash)("sha256")
        .update(JSON.stringify([bookingId, "booking_confirmed", recipientId, type]))
        .digest("hex");
}
/** Re-read authoritative state on every retry; never reset existing read status. No email side effects. */
async function notifyIndividualConfirmation(db, bookingId) {
    validation_js_1.documentIdSchema.parse(bookingId);
    const result = await db.runTransaction(async (tx) => {
        const booking = (await tx.get(db.doc(`bookings/${bookingId}`))).data();
        if (!booking ||
            booking.inventoryVersion !== 2 ||
            booking.status !== "confirmed" ||
            booking.paymentStatus !== "paid")
            return [];
        const propertyId = validation_js_1.documentIdSchema.safeParse(booking.propertyId);
        if (!propertyId.success)
            return ["missing_property"];
        const property = (await tx.get(db.doc(`properties/${propertyId.data}`))).data();
        const problems = [];
        const recipients = [];
        for (const type of ["guest", "host"]) {
            const uid = validation_js_1.documentIdSchema.safeParse(type === "guest" ? booking.guestId : property?.ownerId);
            if (!uid.success || (type === "host" && uid.data !== booking.ownerId)) {
                problems.push(`missing_or_mismatched_${type}`);
                continue;
            }
            const profile = await tx.get(db.doc(`users/${uid.data}`));
            if (!profile.exists) {
                problems.push(`missing_${type}_profile`);
                continue;
            }
            recipients.push({ uid: uid.data, type });
        }
        const existing = await Promise.all(recipients.map(({ uid, type }) => tx.get(db.doc(`notifications/${confirmationNotificationId(bookingId, uid, type)}`))));
        const reference = text(booking.bookingReference) || text(booking.reference) || bookingId;
        const propertyName = text(booking.propertyName) || text(property?.name) || text(property?.title) || "Your stay";
        const unitName = text(booking.unitName) || "Reserved unit";
        const checkIn = text(booking.checkIn), checkOut = text(booking.checkOut);
        const details = `${reference}: ${propertyName}, ${unitName}. ${checkIn} to ${checkOut}.`;
        recipients.forEach(({ uid, type }, index) => {
            if (existing[index].exists)
                return;
            const guestSummary = `${text(booking.guestDetails?.fullName) || "Guest"}, ${Number(booking.guestCount ?? booking.guests) || 1} guests`;
            const url = `${(0, environmentSafety_js_1.appSite)(type === "host" ? "host" : "guest")}/booking/${encodeURIComponent(bookingId)}`;
            tx.create(existing[index].ref, {
                ...notification(uid, type === "guest" ? "Booking confirmed" : "New booking confirmed", type === "guest" ? details : `${details} ${guestSummary}.`),
                bookingId,
                bookingReference: reference,
                propertyName,
                unitName,
                checkIn,
                checkOut,
                eventType: "booking_confirmed",
                notificationType: type,
                url,
                ...(type === "host" ? { guestSummary } : {}),
            });
        });
        return problems;
    });
    for (const reason of result)
        (0, logger_1.warn)("Recoverable individual confirmation notification error", { bookingId, reason });
}
