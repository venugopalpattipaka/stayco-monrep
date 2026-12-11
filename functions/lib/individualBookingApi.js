"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processIndividualRefunds = exports.individualBooking = void 0;
exports.unitBookingService = unitBookingService;
exports.unitBookingWorker = unitBookingWorker;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const logger_1 = require("firebase-functions/logger");
const scheduler_1 = require("firebase-functions/scheduler");
const razorpay_1 = __importDefault(require("razorpay"));
const paymentSecrets_js_1 = require("./paymentSecrets.js");
const secrets_js_1 = require("./notifications/secrets.js");
const zod_1 = require("zod");
const individualBooking_js_1 = require("./individualBooking.js");
const validation_js_1 = require("./domain/validation.js");
function client() {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret)
        throw new https_1.HttpsError("failed-precondition", "Payments are not configured.");
    return new razorpay_1.default({
        key_id: keyId,
        key_secret: keySecret,
    });
}
const gateway = {
    async createOrder(bookingId, amount) {
        try {
            const order = await client().orders.create({
                amount,
                currency: "INR",
                receipt: bookingId,
                notes: { bookingId },
            });
            return { id: order.id, amount: Number(order.amount), currency: order.currency };
        }
        catch (err) {
            const rzpErr = err;
            const statusCode = Number(rzpErr?.statusCode ?? 0);
            const description = rzpErr?.error?.description ||
                rzpErr?.message ||
                "Payment gateway could not create an order.";
            (0, logger_1.warn)("individualBooking.createOrder.failed", {
                bookingId,
                amount,
                statusCode,
                code: rzpErr?.error?.code,
                description,
            });
            if (statusCode === 401 || statusCode === 403) {
                throw new https_1.HttpsError("failed-precondition", `Razorpay authentication failed: ${description}`);
            }
            if (statusCode >= 400 && statusCode < 500) {
                throw new https_1.HttpsError("invalid-argument", `Razorpay rejected order: ${description}`);
            }
            throw err;
        }
    },
    async findOrderByReceipt(bookingId) {
        const response = await client().orders.all({ receipt: bookingId, count: 10 });
        const items = Array.isArray(response?.items)
            ? response.items
            : [];
        const match = items.find((item) => item?.receipt === bookingId && typeof item?.id === "string");
        return match
            ? {
                id: String(match.id),
                amount: Number(match.amount),
                currency: String(match.currency || "INR"),
            }
            : null;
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
const propertyAvailabilityCache = new Map();
const availabilityListCache = new Map();
const availabilitySearchCache = new Map();
async function getCachedProperty(propertyId) {
    const cached = propertyAvailabilityCache.get(propertyId);
    if (cached && cached.expiresAt > Date.now())
        return cached.data;
    let snapshot = await (0, firestore_1.getFirestore)().doc(`properties/${propertyId}`).get();
    let resolvedId = propertyId;
    if (!snapshot.exists) {
        const slugQuery = await (0, firestore_1.getFirestore)()
            .collection("properties")
            .where("slug", "==", propertyId)
            .limit(1)
            .get();
        if (!slugQuery.empty) {
            snapshot = slugQuery.docs[0];
            resolvedId = snapshot.id;
        }
    }
    const data = snapshot.exists
        ? { ...snapshot.data(), _resolvedId: resolvedId }
        : {};
    propertyAvailabilityCache.set(propertyId, { data, expiresAt: Date.now() + 30000 });
    return data;
}
exports.individualBooking = (0, https_1.onCall)({
    region: "asia-south1",
    secrets: [...paymentSecrets_js_1.paymentSecrets, ...secrets_js_1.allNotificationSecrets],
    minInstances: 1,
    memory: "512MiB",
    timeoutSeconds: 30,
}, async (request) => {
    let command;
    try {
        command = zod_1.z
            .object({
            action: zod_1.z.enum([
                "list",
                "search",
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
        if (!request.auth && !["list", "search"].includes(command.action))
            throw new https_1.HttpsError("unauthenticated", "Sign in to book a unit.");
        const tokenClaims = request.auth?.token;
        const tokenRole = tokenClaims?.role ?? tokenClaims?.customClaims?.role;
        const actor = request.auth
            ? { uid: request.auth.uid, role: String(tokenRole ?? "guest") }
            : { uid: "public-availability", role: "guest" };
        const service = unitBookingService(actor);
        if (command.action === "search") {
            const input = zod_1.z
                .object({
                propertyIds: zod_1.z.array(validation_js_1.documentIdSchema).min(1).max(30),
                checkIn: zod_1.z.string(),
                checkOut: zod_1.z.string(),
                guests: zod_1.z.number().int().positive(),
            })
                .strict()
                .parse(command.input);
            validation_js_1.dateRangeSchema.parse(input);
            const propertyIds = [...new Set(input.propertyIds)];
            const searchCacheKey = [
                propertyIds.slice().sort().join(","),
                input.checkIn,
                input.checkOut,
                input.guests,
            ].join(":");
            const cachedSearch = availabilitySearchCache.get(searchCacheKey);
            if (cachedSearch && cachedSearch.expiresAt > Date.now())
                return cachedSearch.data;
            const eligibleProperties = new Set((await Promise.all(propertyIds.map(async (propertyId) => {
                const property = await getCachedProperty(propertyId);
                return (property.individualUnitBookingEnabled === true ||
                    property.inventoryVersion === 2) &&
                    property.status === "published" &&
                    property.approvalStatus === "approved"
                    ? String(property._resolvedId || propertyId)
                    : null;
            }))).filter((id) => Boolean(id)));
            if (!eligibleProperties.size) {
                const data = { propertyIds: [] };
                availabilitySearchCache.set(searchCacheKey, { data, expiresAt: Date.now() + 5000 });
                return data;
            }
            const units = await (0, firestore_1.getFirestore)()
                .collection("propertyUnits")
                .where("propertyId", "in", [...eligibleProperties])
                .limit(500)
                .get();
            const candidates = units.docs.filter((unit) => unit.get("status") === "available");
            const selections = candidates.map((unit) => ({
                propertyId: String(unit.get("propertyId")),
                checkIn: input.checkIn,
                checkOut: input.checkOut,
                guests: input.guests,
                unitId: unit.id,
                unitTypeId: String(unit.get("unitTypeId")),
            }));
            const flags = await service.availabilityFlags(selections);
            const availablePropertyIds = new Set();
            flags.forEach((available, index) => {
                if (available)
                    availablePropertyIds.add(selections[index].propertyId);
            });
            const data = { propertyIds: [...availablePropertyIds] };
            availabilitySearchCache.set(searchCacheKey, { data, expiresAt: Date.now() + 5000 });
            return data;
        }
        if (command.action === "availability")
            return await service.availability(command.input);
        if (command.action === "create") {
            const startedAt = Date.now();
            try {
                const result = await service.create(command.input);
                (0, logger_1.info)("individualBooking.hold", { durationMs: Date.now() - startedAt, success: true });
                let paymentStart = null;
                if (result.mode === "instant") {
                    try {
                        paymentStart = await service.startPayment(result.bookingId);
                    }
                    catch (err) {
                        (0, logger_1.info)("individualBooking.create.startPaymentDeferred", {
                            bookingId: result.bookingId,
                            error: err instanceof Error ? err.message : String(err),
                        });
                    }
                }
                return {
                    ...result,
                    ...(paymentStart
                        ? {
                            ...paymentStart,
                            keyId: (process.env.RAZORPAY_KEY_ID ?? "").trim(),
                        }
                        : {}),
                };
            }
            catch (error) {
                (0, logger_1.info)("individualBooking.hold", {
                    durationMs: Date.now() - startedAt,
                    success: false,
                    errorCode: error instanceof https_1.HttpsError ? error.code : "internal",
                });
                throw error;
            }
        }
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
            const cacheKey = [input.propertyId, input.checkIn, input.checkOut, input.guests].join(":");
            const cached = availabilityListCache.get(cacheKey);
            if (cached && cached.expiresAt > Date.now())
                return cached.data;
            const db = (0, firestore_1.getFirestore)();
            const property = await getCachedProperty(input.propertyId);
            const resolvedPropertyId = String(property._resolvedId || input.propertyId);
            if ((property.individualUnitBookingEnabled !== true && property.inventoryVersion !== 2) ||
                property.status !== "published" ||
                property.approvalStatus !== "approved")
                throw new https_1.HttpsError("failed-precondition", "Individual booking is not enabled.");
            const units = await db
                .collection("propertyUnits")
                .where("propertyId", "==", resolvedPropertyId)
                .limit(100)
                .get();
            const candidates = units.docs.filter((unit) => unit.get("status") === "available");
            const startedAt = Date.now();
            const selections = candidates.map((unit) => ({
                ...input,
                propertyId: resolvedPropertyId,
                unitId: unit.id,
                unitTypeId: String(unit.get("unitTypeId")),
            }));
            const { flags, documents } = await service.availabilityResolution(selections);
            const eligible = selections.filter((_, index) => flags[index]);
            const result = await service.availabilityBatch(eligible, documents);
            (0, logger_1.info)("individualBooking.availability", {
                durationMs: Date.now() - startedAt,
                candidateUnits: candidates.length,
                returnedUnits: result.length,
                catalogueQueries: 2,
                availabilityBatches: Math.ceil(candidates.length / 8),
            });
            const response = {
                units: result
                    .map((item, index) => {
                    if (!item || !item.available)
                        return null;
                    return {
                        ...item,
                        unitId: item.unitId || eligible[index].unitId,
                        unitTypeId: item.unitTypeId || eligible[index].unitTypeId,
                        propertyId: item.propertyId || eligible[index].propertyId,
                    };
                })
                    .filter((unit) => Boolean(unit)),
            };
            // This cache is only for fast display. The create operation still
            // performs the authoritative transactional hold and revalidation.
            availabilityListCache.set(cacheKey, {
                data: response,
                expiresAt: Date.now() + 30000,
            });
            return response;
        }
        const { bookingId } = zod_1.z.object({ bookingId: validation_js_1.documentIdSchema }).strict().parse(command.input);
        if (command.action === "startPayment")
            return {
                ...(await service.startPayment(bookingId)),
                keyId: (process.env.RAZORPAY_KEY_ID ?? "").trim(),
                mode: "instant",
            };
        return await service.cancel(bookingId, command.action === "cancelPreview");
    }
    catch (error) {
        if (error instanceof https_1.HttpsError)
            throw error;
        if (error instanceof zod_1.z.ZodError) {
            (0, logger_1.info)("individualBooking.validationError", {
                issues: error.issues,
            });
            const details = error.issues
                .map((i) => `${i.path.join(".") || "field"}: ${i.message}`)
                .join("; ");
            throw new https_1.HttpsError("invalid-argument", `Check the unit booking details and property configuration: ${details}`);
        }
        throw new https_1.HttpsError("internal", "The booking operation could not be completed. Retry with the same request.");
    }
});
exports.processIndividualRefunds = (0, scheduler_1.onSchedule)({ region: "asia-south1", schedule: "every 5 minutes", secrets: paymentSecrets_js_1.paymentSecrets }, async () => {
    const db = (0, firestore_1.getFirestore)();
    const health = db.doc("systemJobHealth/processIndividualRefunds");
    await health.set({ lastStartedAt: new Date().toISOString(), status: "running" }, { merge: true });
    try {
        const refunds = await db
            .collection("unitRefunds")
            .where("status", "in", ["pending", "submitted"])
            .limit(50)
            .get();
        if (refunds.size >= 40) {
            (0, logger_1.warn)("High pending unitRefunds backlog detected", {
                alertType: "unit_refunds_high_backlog",
                pendingCount: refunds.size,
            });
        }
        for (const refund of refunds.docs)
            await unitBookingWorker().processRefund(refund.id);
        await health.set({
            lastCompletedAt: new Date().toISOString(),
            status: "completed",
            processedCount: refunds.size,
        }, { merge: true });
    }
    catch (err) {
        await health
            .set({ status: "failed", lastError: err instanceof Error ? err.message : String(err) }, { merge: true })
            .catch(() => undefined);
        throw err;
    }
});
