import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { HttpsError, onCall } from "firebase-functions/https";
import { z } from "zod";

const codeSchema = z.string().regex(/^\d{6}$/);

function hashCode(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

function indiaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

/** Creates a guest-readable, host-unreadable one-time confirmation code. */
export function createCheckInCode(
  tx: FirebaseFirestore.Transaction,
  bookingId: string,
  guestId: string,
  db: FirebaseFirestore.Firestore = getFirestore(),
) {
  const code = String(randomInt(100000, 1000000));
  tx.set(db.doc(`bookingCheckInCodes/${bookingId}`), {
    bookingId,
    guestId,
    code,
    codeHash: hashCode(code),
    status: "active",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
}

export const checkInBooking = onCall({ region: "asia-south1" }, async (request) => {
  if (!request.auth)
    throw new HttpsError("unauthenticated", "Sign in as the host to check in a guest.");
  const input = z
    .object({ bookingId: z.string().min(1).max(160), code: codeSchema })
    .strict()
    .safeParse(request.data);
  if (!input.success)
    throw new HttpsError("invalid-argument", "Enter the six-digit booking confirmation code.");
  const user = await getAuth().getUser(request.auth.uid);
  const role = String(user.customClaims?.role ?? "guest");
  const administrator = ["super_admin", "operations_admin"].includes(role);
  if (user.disabled || (!administrator && role !== "owner"))
    throw new HttpsError("permission-denied", "Only an authorized host can check in a guest.");

  const db = getFirestore();
  const bookingRef = db.doc(`bookings/${input.data.bookingId}`);
  const codeRef = db.doc(`bookingCheckInCodes/${input.data.bookingId}`);
  return db.runTransaction(async (tx) => {
    const [bookingSnapshot, codeSnapshot] = await Promise.all([
      tx.get(bookingRef),
      tx.get(codeRef),
    ]);
    if (!bookingSnapshot.exists) throw new HttpsError("not-found", "Booking not found.");
    const booking = bookingSnapshot.data() ?? {};
    if (!administrator && booking.ownerId !== request.auth!.uid)
      throw new HttpsError("permission-denied", "You are not the host for this booking.");
    if (booking.status !== "confirmed" || booking.paymentStatus !== "paid")
      throw new HttpsError(
        "failed-precondition",
        "Only a paid, confirmed booking can be checked in.",
      );
    if (booking.checkedIn === true)
      return { bookingId: input.data.bookingId, checkedIn: true, alreadyCheckedIn: true };
    const today = indiaToday();
    if (
      typeof booking.checkIn !== "string" ||
      booking.checkIn > today ||
      (typeof booking.checkOut === "string" && today > booking.checkOut)
    )
      throw new HttpsError(
        "failed-precondition",
        "Check-in is only allowed during the active stay dates.",
      );
    if (!codeSnapshot.exists || codeSnapshot.get("status") !== "active")
      throw new HttpsError(
        "failed-precondition",
        "This booking confirmation code is unavailable or already used.",
      );
    const expected = String(codeSnapshot.get("codeHash") ?? "");
    const received = Buffer.from(hashCode(input.data.code));
    const stored = Buffer.from(expected);
    if (stored.length !== received.length || !timingSafeEqual(stored, received))
      throw new HttpsError("permission-denied", "The booking confirmation code is incorrect.");
    const now = FieldValue.serverTimestamp();
    tx.update(bookingRef, {
      checkedIn: true,
      checkedInAt: now,
      checkedInBy: request.auth!.uid,
      checkInMethod: "guest_confirmation_code",
      updatedAt: now,
    });
    tx.update(codeRef, { status: "used", usedAt: now, usedBy: request.auth!.uid, updatedAt: now });
    tx.set(db.collection("bookingEvents").doc(`${input.data.bookingId}_check_in_verified`), {
      bookingId: input.data.bookingId,
      guestId: booking.guestId,
      ownerId: booking.ownerId,
      propertyId: booking.propertyId,
      toStatus: "checked_in",
      eventType: "check_in_verified",
      actorId: request.auth!.uid,
      createdAt: now,
      updatedAt: now,
    });
    return { bookingId: input.data.bookingId, checkedIn: true, alreadyCheckedIn: false };
  });
});
