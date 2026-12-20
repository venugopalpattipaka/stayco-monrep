"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendTestEmailNotification = exports.sendTestWhatsAppNotification = exports.deliverNotificationOutboxJob = exports.deliverNotificationTask = exports.sendMobilePushOnNotificationCreate = void 0;
const scheduler_1 = require("firebase-functions/scheduler");
const firestore_1 = require("firebase-functions/firestore");
const https_1 = require("firebase-functions/https");
const tasks_1 = require("firebase-functions/v2/tasks");
const firestore_2 = require("firebase-admin/firestore");
const logger_1 = require("firebase-functions/logger");
const secrets_js_1 = require("./secrets.js");
const notificationService_js_1 = require("./notificationService.js");
const pushProvider_js_1 = require("./pushProvider.js");
const whatsappProvider_js_1 = require("./whatsappProvider.js");
const emailProvider_js_1 = require("./emailProvider.js");
const environmentSafety_js_1 = require("../environmentSafety.js");
const region = "asia-south1";
__exportStar(require("./types.js"), exports);
__exportStar(require("./secrets.js"), exports);
__exportStar(require("./templates.js"), exports);
__exportStar(require("./emailProvider.js"), exports);
__exportStar(require("./whatsappProvider.js"), exports);
__exportStar(require("./smsProvider.js"), exports);
__exportStar(require("./pushProvider.js"), exports);
__exportStar(require("./notificationService.js"), exports);
/** Dispatches FCM/APNs push notifications whenever an in-app notification document is created */
exports.sendMobilePushOnNotificationCreate = (0, firestore_1.onDocumentCreated)({
    document: "notifications/{notificationId}",
    region,
}, async (event) => {
    const snapshot = event.data;
    if (!snapshot)
        return;
    try {
        await (0, pushProvider_js_1.dispatchMobilePushForNotification)((0, firestore_2.getFirestore)(), snapshot.id, snapshot.data());
    }
    catch (error) {
        (0, logger_1.warn)("Unhandled mobile push trigger error", {
            notificationId: snapshot.id,
            error: error instanceof Error ? error.message : String(error),
        });
    }
});
/** Cloud Tasks worker processing enqueued notification outbox IDs with backoff and concurrency limits */
exports.deliverNotificationTask = (0, tasks_1.onTaskDispatched)({
    region,
    secrets: secrets_js_1.allNotificationSecrets,
    retryConfig: {
        maxAttempts: 5,
        minBackoffSeconds: 15,
        maxBackoffSeconds: 300,
    },
    rateLimits: {
        maxConcurrentDispatches: 10,
        maxDispatchesPerSecond: 20,
    },
}, async (req) => {
    const rawIds = Array.isArray(req.data?.recordIds)
        ? req.data.recordIds
        : [];
    const recordIds = rawIds
        .map((id) => String(id ?? "").trim())
        .filter((id) => id.length > 0 && id.length <= 160);
    if (recordIds.length === 0)
        return;
    await (0, notificationService_js_1.processNotificationOutboxItems)((0, firestore_2.getFirestore)(), recordIds);
});
/** Scheduled worker to process pending notification outbox items and retries */
exports.deliverNotificationOutboxJob = (0, scheduler_1.onSchedule)({
    schedule: "every 5 minutes",
    region,
    secrets: secrets_js_1.allNotificationSecrets,
    timeoutSeconds: 300,
    maxInstances: 1,
}, async () => {
    const db = (0, firestore_2.getFirestore)();
    const health = db.doc("systemJobHealth/deliverNotificationOutboxJob");
    await health.set({ lastStartedAt: new Date().toISOString(), status: "running" }, { merge: true });
    try {
        const summary = await (0, notificationService_js_1.deliverAllPendingNotifications)(db);
        if (summary.failed > 0) {
            (0, logger_1.warn)("Notification outbox job recorded failed dispatches", {
                alertType: "notification_outbox_failures",
                processedCount: summary.processed,
                succeededCount: summary.succeeded,
                failedCount: summary.failed,
            });
        }
        await health.set({
            lastCompletedAt: new Date().toISOString(),
            status: "completed",
            processedCount: summary.processed,
            succeededCount: summary.succeeded,
            failedCount: summary.failed,
        }, { merge: true });
    }
    catch (err) {
        await health
            .set({ status: "failed", lastError: err instanceof Error ? err.message : String(err) }, { merge: true })
            .catch(() => undefined);
        throw err;
    }
});
/** Callable test function to send a test WhatsApp message via live AiSensy */
exports.sendTestWhatsAppNotification = (0, https_1.onCall)({
    region,
    secrets: secrets_js_1.allNotificationSecrets,
}, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Authentication is required.");
    }
    const callerRole = String(request.auth.token?.role || "");
    if (!["super_admin", "operations_admin"].includes(callerRole)) {
        throw new https_1.HttpsError("permission-denied", "Admin access is required to send test notifications.");
    }
    const phone = String(request.data?.phone || "").trim();
    if (!phone) {
        throw new https_1.HttpsError("invalid-argument", "Phone number is required");
    }
    const eventType = String(request.data?.eventType || "booking_confirmed");
    const role = (request.data?.role === "host" ? "host" : "guest");
    const recipient = {
        role,
        name: String(request.data?.name || (role === "host" ? "StayCo Host" : "StayCo Guest")),
        phone,
    };
    const context = {
        bookingId: String(request.data?.bookingId || "test_b_001"),
        bookingReference: String(request.data?.bookingReference || "STAY-TEST-001"),
        propertyName: String(request.data?.propertyName || "Vruksha Vihaar Nature Stay"),
        unitName: String(request.data?.unitName || "1 BHK Cottage"),
        checkIn: String(request.data?.checkIn || "2026-12-01"),
        checkOut: String(request.data?.checkOut || "2026-12-03"),
        guestCount: Number(request.data?.guestCount || 2),
        totalAmountRupees: Number(request.data?.totalAmountRupees || 5000),
        refundAmountRupees: Number(request.data?.refundAmountRupees || 0),
        paymentStatus: eventType === "booking_confirmed"
            ? "paid"
            : eventType === "payment_failed"
                ? "failed"
                : "pending",
        bookingDetailsUrl: (() => {
            const testBookingId = String(request.data?.bookingId || "test_b_001");
            try {
                return `${(0, environmentSafety_js_1.appSite)(role === "host" ? "host" : "guest")}/booking/${encodeURIComponent(testBookingId)}`;
            }
            catch {
                return `https://${role === "host" ? "host.stayco.app" : "stayco.app"}/booking/${encodeURIComponent(testBookingId)}`;
            }
        })(),
        supportEmail: "support@staycationinfra.com",
    };
    return await (0, whatsappProvider_js_1.sendBookingWhatsApp)(recipient, context, eventType);
});
/** Callable test function to send a test Booking Confirmation Email via Brevo */
exports.sendTestEmailNotification = (0, https_1.onCall)({
    region,
    secrets: secrets_js_1.allNotificationSecrets,
}, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Authentication is required.");
    }
    const callerRole = String(request.auth.token?.role || "");
    if (!["super_admin", "operations_admin"].includes(callerRole)) {
        throw new https_1.HttpsError("permission-denied", "Admin access is required to send test notifications.");
    }
    const email = String(request.data?.email || "").trim();
    if (!email) {
        throw new https_1.HttpsError("invalid-argument", "Email address is required");
    }
    const eventType = String(request.data?.eventType || "booking_confirmed");
    const role = (request.data?.role === "host" ? "host" : "guest");
    const recipient = {
        role,
        name: String(request.data?.name || (role === "host" ? "StayCo Host" : "StayCo Guest")),
        email,
    };
    const bookingId = String(request.data?.bookingId || "test_b_001");
    const context = {
        bookingId,
        bookingReference: String(request.data?.bookingReference || "STAY-TEST-001"),
        propertyName: String(request.data?.propertyName || "Vruksha Vihaar Nature Stay"),
        propertyPhone: String(request.data?.propertyPhone || "+91 98765 43210"),
        propertyEmail: String(request.data?.propertyEmail || "support@staycationinfra.com"),
        guestName: String(request.data?.guestName || "Test Guest"),
        unitName: String(request.data?.unitName || "1 BHK Cottage"),
        checkIn: String(request.data?.checkIn || "2026-12-01"),
        checkOut: String(request.data?.checkOut || "2026-12-03"),
        guestCount: Number(request.data?.guestCount || 2),
        totalAmountRupees: Number(request.data?.totalAmountRupees || 5000),
        refundAmountRupees: Number(request.data?.refundAmountRupees || 0),
        paymentStatus: eventType === "booking_confirmed"
            ? "paid"
            : eventType === "payment_failed"
                ? "failed"
                : "pending",
        bookingDetailsUrl: (() => {
            try {
                return `${(0, environmentSafety_js_1.appSite)(role === "host" ? "host" : "guest")}/booking/${encodeURIComponent(bookingId)}`;
            }
            catch {
                return `https://${role === "host" ? "host.stayco.app" : "stayco.app"}/booking/${encodeURIComponent(bookingId)}`;
            }
        })(),
        supportEmail: "support@staycationinfra.com",
        supportPhone: "+91 98765 43210",
    };
    return await (0, emailProvider_js_1.sendBookingEmail)(recipient, context, eventType);
});
