import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/https";
import { onSchedule } from "firebase-functions/scheduler";
import Razorpay from "razorpay";
import { paymentSecrets } from "./paymentSecrets.js";
import { z } from "zod";
import {
  IndividualBookingService,
  type BookingActor,
  type UnitPaymentGateway,
} from "./individualBooking.js";
import { documentIdSchema, dateRangeSchema } from "./domain/validation.js";

function client() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET)
    throw new HttpsError("failed-precondition", "Payments are not configured.");
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}
const gateway: UnitPaymentGateway = {
  async createOrder(bookingId, amount) {
    const order = await client().orders.create({
      amount,
      currency: "INR",
      receipt: bookingId,
      notes: { bookingId },
    });
    return { id: order.id, amount: Number(order.amount), currency: order.currency };
  },
  async fetchPayment(id) {
    const payment = await client().payments.fetch(id);
    return {
      id: payment.id,
      order_id: payment.order_id,
      status: payment.status,
      amount: Number(payment.amount),
      currency: payment.currency,
    };
  },
  async refund(paymentId, amount, receipt) {
    const refund = await client().payments.refund(paymentId, {
      amount,
      receipt,
      notes: { bookingId: receipt },
    });
    return { id: refund.id, status: refund.status };
  },
  async fetchRefund(paymentId, refundId) {
    const refund = await client().payments.fetchRefund(paymentId, refundId);
    return { id: refund.id, status: refund.status };
  },
};
export function unitBookingService(actor: BookingActor) {
  return new IndividualBookingService(getFirestore(), actor, gateway);
}
export function unitBookingWorker() {
  return unitBookingService({ uid: "individual-booking-worker", role: "super_admin" });
}

export const individualBooking = onCall(
  { region: "asia-south1", secrets: paymentSecrets },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to book a unit.");
    const user = await getAuth().getUser(request.auth.uid);
    if (
      user.disabled ||
      !request.auth.token.auth_time ||
      request.auth.token.auth_time * 1000 < Date.parse(user.tokensValidAfterTime ?? "1970-01-01")
    )
      throw new HttpsError("permission-denied", "An active session is required.");
    const actor = { uid: user.uid, role: String(user.customClaims?.role ?? "guest") };
    const service = unitBookingService(actor);
    try {
      const command = z
        .object({
          action: z.enum([
            "list",
            "availability",
            "create",
            "startPayment",
            "cancelPreview",
            "cancel",
          ]),
          input: z.unknown(),
        })
        .strict()
        .parse(request.data);
      if (command.action === "availability") return await service.availability(command.input);
      if (command.action === "create") return await service.create(command.input);
      if (command.action === "list") {
        const input = z
          .object({
            propertyId: documentIdSchema,
            checkIn: z.string(),
            checkOut: z.string(),
            guests: z.number().int().positive(),
          })
          .strict()
          .parse(command.input);
        dateRangeSchema.parse(input);
        const db = getFirestore();
        const property = await db.doc(`properties/${input.propertyId}`).get();
        if (
          property.get("individualUnitBookingEnabled") !== true ||
          property.get("status") !== "published" ||
          property.get("approvalStatus") !== "approved"
        )
          throw new HttpsError("failed-precondition", "Individual booking is not enabled.");
        const units = await db
          .collection("propertyUnits")
          .where("propertyId", "==", input.propertyId)
          .limit(100)
          .get();
        const candidates = units.docs.filter((unit) => unit.get("status") === "available");
        const quoteUnit = async (unit: (typeof candidates)[number]) => {
          try {
            const quote = await service.availability({
              ...input,
              unitId: unit.id,
              unitTypeId: unit.get("unitTypeId"),
            });
            return quote.available
              ? { unitId: unit.id, unitTypeId: unit.get("unitTypeId"), ...quote }
              : null;
          } catch (error) {
            if (!(error instanceof HttpsError) && !(error instanceof z.ZodError)) throw error;
            return null;
          }
        };
        const result = [];
        // Bound concurrent reads so large properties cannot overwhelm Firestore.
        for (let offset = 0; offset < candidates.length; offset += 5) {
          const batch = await Promise.all(candidates.slice(offset, offset + 5).map(quoteUnit));
          result.push(...batch.filter((unit) => unit !== null));
        }
        return { units: result };
      }
      const { bookingId } = z.object({ bookingId: documentIdSchema }).strict().parse(command.input);
      if (command.action === "startPayment")
        return {
          ...(await service.startPayment(bookingId)),
          keyId: process.env.RAZORPAY_KEY_ID ?? "",
          mode: "instant",
        };
      return await service.cancel(bookingId, command.action === "cancelPreview");
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      if (error instanceof z.ZodError)
        throw new HttpsError(
          "invalid-argument",
          "Check the unit booking details and property configuration.",
        );
      throw new HttpsError(
        "internal",
        "The booking operation could not be completed. Retry with the same request.",
      );
    }
  },
);

export const processIndividualRefunds = onSchedule(
  { region: "asia-south1", schedule: "every 5 minutes", secrets: paymentSecrets },
  async () => {
    const refunds = await getFirestore()
      .collection("unitRefunds")
      .where("status", "in", ["pending", "submitted"])
      .limit(50)
      .get();
    for (const refund of refunds.docs) await unitBookingWorker().processRefund(refund.id);
  },
);
