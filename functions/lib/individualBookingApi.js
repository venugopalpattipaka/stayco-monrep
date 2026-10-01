"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processIndividualRefunds = exports.individualBooking = void 0;
exports.unitBookingService = unitBookingService;
exports.unitBookingWorker = unitBookingWorker;
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const scheduler_1 = require("firebase-functions/scheduler");
const razorpay_1 = __importDefault(require("razorpay"));
const paymentSecrets_js_1 = require("./paymentSecrets.js");
const zod_1 = require("zod");
const individualBooking_js_1 = require("./individualBooking.js");
const validation_js_1 = require("./domain/validation.js");
function client() {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET)
        throw new https_1.HttpsError("failed-precondition", "Payments are not configured.");
    return new razorpay_1.default({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
}
const gateway = {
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
function unitBookingService(actor) {
    return new individualBooking_js_1.IndividualBookingService((0, firestore_1.getFirestore)(), actor, gateway);
}
function unitBookingWorker() {
    return unitBookingService({ uid: "individual-booking-worker", role: "super_admin" });
}
exports.individualBooking = (0, https_1.onCall)({ region: "asia-south1", secrets: paymentSecrets_js_1.paymentSecrets }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in to book a unit.");
    const user = await (0, auth_1.getAuth)().getUser(request.auth.uid);
    if (user.disabled ||
        !request.auth.token.auth_time ||
        request.auth.token.auth_time * 1000 < Date.parse(user.tokensValidAfterTime ?? "1970-01-01"))
        throw new https_1.HttpsError("permission-denied", "An active session is required.");
    const actor = { uid: user.uid, role: String(user.customClaims?.role ?? "guest") };
    const service = unitBookingService(actor);
    try {
        const command = zod_1.z
            .object({
            action: zod_1.z.enum([
                "list",
                "availability",
                "create",
                "startPayment",
                "cancelPreview",
                "cancel",
            ]),
            input: zod_1.z.unknown(),
        })
            .strict()
            .parse(request.data);
        if (command.action === "availability")
            return await service.availability(command.input);
        if (command.action === "create")
            return await service.create(command.input);
        if (command.action === "list") {
            const input = zod_1.z
                .object({
                propertyId: validation_js_1.documentIdSchema,
                checkIn: zod_1.z.string(),
                checkOut: zod_1.z.string(),
                guests: zod_1.z.number().int().positive(),
            })
                .strict()
                .parse(command.input);
            validation_js_1.dateRangeSchema.parse(input);
            const db = (0, firestore_1.getFirestore)();
            const property = await db.doc(`properties/${input.propertyId}`).get();
            if (property.get("individualUnitBookingEnabled") !== true ||
                property.get("status") !== "published" ||
                property.get("approvalStatus") !== "approved")
                throw new https_1.HttpsError("failed-precondition", "Individual booking is not enabled.");
            const units = await db
                .collection("propertyUnits")
                .where("propertyId", "==", input.propertyId)
                .limit(100)
                .get();
            const candidates = units.docs.filter((unit) => unit.get("status") === "available");
            const quoteUnit = async (unit) => {
                try {
                    const quote = await service.availability({
                        ...input,
                        unitId: unit.id,
                        unitTypeId: unit.get("unitTypeId"),
                    });
                    return quote.available
                        ? { unitId: unit.id, unitTypeId: unit.get("unitTypeId"), ...quote }
                        : null;
                }
                catch (error) {
                    if (!(error instanceof https_1.HttpsError) && !(error instanceof zod_1.z.ZodError))
                        throw error;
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
        const { bookingId } = zod_1.z.object({ bookingId: validation_js_1.documentIdSchema }).strict().parse(command.input);
        if (command.action === "startPayment")
            return {
                ...(await service.startPayment(bookingId)),
                keyId: process.env.RAZORPAY_KEY_ID ?? "",
                mode: "instant",
            };
        return await service.cancel(bookingId, command.action === "cancelPreview");
    }
    catch (error) {
        if (error instanceof https_1.HttpsError)
            throw error;
        if (error instanceof zod_1.z.ZodError)
            throw new https_1.HttpsError("invalid-argument", "Check the unit booking details and property configuration.");
        throw new https_1.HttpsError("internal", "The booking operation could not be completed. Retry with the same request.");
    }
});
exports.processIndividualRefunds = (0, scheduler_1.onSchedule)({ region: "asia-south1", schedule: "every 5 minutes", secrets: paymentSecrets_js_1.paymentSecrets }, async () => {
    const refunds = await (0, firestore_1.getFirestore)()
        .collection("unitRefunds")
        .where("status", "in", ["pending", "submitted"])
        .limit(50)
        .get();
    for (const refund of refunds.docs)
        await unitBookingWorker().processRefund(refund.id);
});
