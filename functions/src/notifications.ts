import { createHash } from "node:crypto";
import { FieldValue, getFirestore, type Firestore } from "firebase-admin/firestore";
import { warn } from "firebase-functions/logger";
import { appSite } from "./environmentSafety.js";
import { documentIdSchema } from "./domain/validation.js";

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
function notification(userId: string, title: string, body: string) {
  return {
    userId,
    title,
    body,
    status: "unread",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
}

/** Existing legacy notification behavior, shared with the individual-unit writer. */
export async function notify(
  userId: unknown,
  title: string,
  body: string,
  db: Firestore = getFirestore(),
) {
  const recipientId = text(userId);
  if (recipientId)
    await db
      .collection("notifications")
      .doc()
      .set(notification(recipientId, title, body));
}

export function confirmationNotificationId(
  bookingId: string,
  recipientId: string,
  type: "guest" | "host",
) {
  return createHash("sha256")
    .update(JSON.stringify([bookingId, "booking_confirmed", recipientId, type]))
    .digest("hex");
}

/** Re-read authoritative state on every retry; never reset existing read status. No email side effects. */
export async function notifyIndividualConfirmation(db: Firestore, bookingId: string) {
  documentIdSchema.parse(bookingId);
  const result = await db.runTransaction(async (tx) => {
    const booking = (await tx.get(db.doc(`bookings/${bookingId}`))).data();
    if (
      !booking ||
      booking.inventoryVersion !== 2 ||
      booking.status !== "confirmed" ||
      booking.paymentStatus !== "paid"
    )
      return [];
    const propertyId = documentIdSchema.safeParse(booking.propertyId);
    if (!propertyId.success) return ["missing_property"];
    const property = (await tx.get(db.doc(`properties/${propertyId.data}`))).data();
    const problems: string[] = [];
    const recipients: { uid: string; type: "guest" | "host" }[] = [];
    for (const type of ["guest", "host"] as const) {
      const uid = documentIdSchema.safeParse(
        type === "guest" ? booking.guestId : property?.ownerId,
      );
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
    const existing = await Promise.all(
      recipients.map(({ uid, type }) =>
        tx.get(db.doc(`notifications/${confirmationNotificationId(bookingId, uid, type)}`)),
      ),
    );
    const reference = text(booking.bookingReference) || text(booking.reference) || bookingId;
    const propertyName =
      text(booking.propertyName) || text(property?.name) || text(property?.title) || "Your stay";
    const unitName = text(booking.unitName) || "Reserved unit";
    const checkIn = text(booking.checkIn),
      checkOut = text(booking.checkOut);
    const details = `${reference}: ${propertyName}, ${unitName}. ${checkIn} to ${checkOut}.`;
    recipients.forEach(({ uid, type }, index) => {
      if (existing[index].exists) return;
      const guestSummary = `${text(booking.guestDetails?.fullName) || "Guest"}, ${Number(booking.guestCount ?? booking.guests) || 1} guests`;
      const url = `${appSite(type === "host" ? "host" : "guest")}/booking/${encodeURIComponent(bookingId)}`;
      tx.create(existing[index].ref, {
        ...notification(
          uid,
          type === "guest" ? "Booking confirmed" : "New booking confirmed",
          type === "guest" ? details : `${details} ${guestSummary}.`,
        ),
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
    warn("Recoverable individual confirmation notification error", { bookingId, reason });
}
