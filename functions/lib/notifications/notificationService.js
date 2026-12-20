"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateNotificationRecordId = generateNotificationRecordId;
exports.enqueueBookingNotifications = enqueueBookingNotifications;
exports.enqueueBookingCancellationNotifications = enqueueBookingCancellationNotifications;
exports.enqueueBookingPendingNotifications = enqueueBookingPendingNotifications;
exports.enqueuePaymentFailedNotifications = enqueuePaymentFailedNotifications;
exports.processNotificationRecord = processNotificationRecord;
exports.shouldUseCloudTasksDispatch = shouldUseCloudTasksDispatch;
exports.dispatchOutboxItemsViaTaskOrInline = dispatchOutboxItemsViaTaskOrInline;
exports.processNotificationOutboxItems = processNotificationOutboxItems;
exports.deliverAllPendingNotifications = deliverAllPendingNotifications;
const node_crypto_1 = require("node:crypto");
const auth_1 = require("firebase-admin/auth");
const functions_1 = require("firebase-admin/functions");
const firestore_1 = require("firebase-admin/firestore");
const logger_1 = require("firebase-functions/logger");
const environmentSafety_js_1 = require("../environmentSafety.js");
const emailProvider_js_1 = require("./emailProvider.js");
const whatsappProvider_js_1 = require("./whatsappProvider.js");
const smsProvider_js_1 = require("./smsProvider.js");
function generateNotificationRecordId(channel, bookingId, eventType, role) {
    return (0, node_crypto_1.createHash)("sha256").update(`${channel}:${bookingId}:${eventType}:${role}`).digest("hex");
}
async function enqueueBookingNotifications(db, bookingId, eventId, autoDispatch = true, eventType = "booking_confirmed") {
    const bookingSnap = await db.doc(`bookings/${bookingId}`).get();
    if (!bookingSnap.exists) {
        (0, logger_1.warn)("Cannot enqueue notifications: booking not found", { bookingId });
        return [];
    }
    const booking = bookingSnap.data() ?? {};
    // STRICT RULE: Authoritative state check.
    if (eventType === "booking_confirmed") {
        if (booking.status !== "confirmed" || booking.paymentStatus !== "paid") {
            (0, logger_1.info)("Skipping booking confirmation notifications: booking is not confirmed & paid", {
                bookingId,
                status: booking.status,
                paymentStatus: booking.paymentStatus,
            });
            return [];
        }
    }
    else if (eventType === "booking_cancelled") {
        const isCancelled = [
            "cancelled",
            "refund_pending",
            "cancelled_by_guest",
            "cancelled_by_owner",
        ].includes(booking.status);
        if (!isCancelled) {
            (0, logger_1.info)("Skipping booking cancellation notifications: booking is not in a cancelled state", {
                bookingId,
                status: booking.status,
            });
            return [];
        }
    }
    else if (eventType === "booking_pending") {
        // Pending messages are intentionally disabled to avoid sending confusing/slow notifications
        return [];
    }
    else if (eventType === "payment_failed") {
        const isFailed = ["payment_failed", "failed", "expired"].includes(booking.status) ||
            booking.paymentStatus === "failed";
        if (!isFailed) {
            (0, logger_1.info)("Skipping payment failed notifications: booking is not in a failed state", {
                bookingId,
                status: booking.status,
                paymentStatus: booking.paymentStatus,
            });
            return [];
        }
    }
    let propertyName = "StayCo Property";
    let propertyLocation = "";
    let propertyContactEmail = "";
    let propertyContactPhone = "";
    let propertyOwnerId = "";
    if (booking.propertyId) {
        const propSnap = await db.doc(`properties/${booking.propertyId}`).get();
        if (propSnap.exists) {
            const propData = propSnap.data() ?? {};
            const propHost = propData.host && typeof propData.host === "object"
                ? propData.host
                : undefined;
            propertyName = propData.name || propData.title || propertyName;
            propertyLocation = propData.location || propData.city || propData.address || "";
            propertyContactEmail = String(propData.contactEmail || propData.email || propData.hostEmail || propHost?.email || "").trim();
            propertyContactPhone = String(propData.contactPhone ||
                propData.phone ||
                propData.hostPhone ||
                propHost?.phone ||
                propData.mobile ||
                "").trim();
            propertyOwnerId = String(propData.ownerId || propData.userId || "").trim();
        }
    }
    let guestUser = {};
    let guestAuthUser = null;
    if (booking.guestId) {
        const guestSnap = await db.doc(`users/${booking.guestId}`).get();
        if (guestSnap.exists)
            guestUser = guestSnap.data() ?? {};
        try {
            const authUser = await (0, auth_1.getAuth)().getUser(String(booking.guestId));
            guestAuthUser = {
                email: authUser.email,
                phoneNumber: authUser.phoneNumber,
                displayName: authUser.displayName,
            };
        }
        catch {
            // Ignored
        }
    }
    const effectiveOwnerId = booking.ownerId || propertyOwnerId;
    let hostUser = {};
    let hostAuthUser = null;
    if (effectiveOwnerId) {
        const hostSnap = await db.doc(`users/${effectiveOwnerId}`).get();
        if (hostSnap.exists)
            hostUser = hostSnap.data() ?? {};
        try {
            const authUser = await (0, auth_1.getAuth)().getUser(String(effectiveOwnerId));
            hostAuthUser = {
                email: authUser.email,
                phoneNumber: authUser.phoneNumber,
                displayName: authUser.displayName,
            };
        }
        catch {
            // Ignored
        }
    }
    const guestName = String(booking.guestDetails?.fullName ||
        guestUser.displayName ||
        guestAuthUser?.displayName ||
        guestUser.name ||
        "Guest").trim();
    const guestEmail = String(booking.guestDetails?.email || guestUser.email || guestAuthUser?.email || "").trim();
    const guestPhone = String(booking.guestDetails?.phone ||
        guestUser.alternateMobileNumber ||
        guestUser.mobileNumber ||
        guestAuthUser?.phoneNumber ||
        guestUser.phoneNumber ||
        guestUser.phone ||
        "").trim();
    const hostName = String(hostUser.displayName || hostAuthUser?.displayName || hostUser.name || "Host").trim();
    const hostEmail = String(hostUser.email ||
        hostAuthUser?.email ||
        propertyContactEmail ||
        booking.ownerEmail ||
        process.env.SUPER_ADMIN_EMAIL ||
        "").trim();
    const hostPhone = String(hostUser.alternateMobileNumber ||
        hostUser.mobileNumber ||
        hostAuthUser?.phoneNumber ||
        hostUser.phoneNumber ||
        hostUser.phone ||
        hostUser.contactPhone ||
        propertyContactPhone ||
        booking.ownerPhone ||
        "").trim();
    const supportEmail = "support@staycationinfra.com";
    const supportPhone = "+91 98765 43210";
    const resolvedPropertyPhone = hostPhone || supportPhone;
    const resolvedPropertyEmail = propertyContactEmail ||
        String(hostUser.email || hostAuthUser?.email || booking.ownerEmail || "").trim() ||
        supportEmail;
    const guestBookingUrl = (() => {
        try {
            return `${(0, environmentSafety_js_1.appSite)("guest")}/booking/${encodeURIComponent(bookingId)}`;
        }
        catch {
            try {
                return `${(0, environmentSafety_js_1.emailSite)()}/booking/${encodeURIComponent(bookingId)}`;
            }
            catch {
                return `https://stayco.app/booking/${encodeURIComponent(bookingId)}`;
            }
        }
    })();
    const hostBookingUrl = (() => {
        try {
            return `${(0, environmentSafety_js_1.appSite)("host")}/booking/${encodeURIComponent(bookingId)}`;
        }
        catch {
            try {
                return `${(0, environmentSafety_js_1.emailSite)()}/booking/${encodeURIComponent(bookingId)}`;
            }
            catch {
                return `https://host.stayco.app/booking/${encodeURIComponent(bookingId)}`;
            }
        }
    })();
    const context = {
        bookingId,
        bookingReference: String(booking.bookingReference || booking.reference || bookingId),
        propertyName,
        propertyLocation,
        propertyPhone: resolvedPropertyPhone,
        propertyEmail: resolvedPropertyEmail,
        guestName,
        guestPhone,
        guestEmail,
        unitName: String(booking.unitName || "Reserved Unit"),
        checkIn: String(booking.checkIn || ""),
        checkOut: String(booking.checkOut || ""),
        guestCount: Number(booking.guestCount ?? booking.guests) || 1,
        totalAmountRupees: Number(booking.totalAmount) || 0,
        refundAmountRupees: Number(booking.refundAmount) || 0,
        paymentStatus: String(booking.paymentStatus || ""),
        paymentReference: String(booking.razorpayPaymentId || ""),
        bookingDetailsUrl: guestBookingUrl,
        hostBookingDetailsUrl: hostBookingUrl,
        supportEmail,
        supportPhone,
    };
    const guestRecipient = {
        uid: booking.guestId ? String(booking.guestId) : undefined,
        role: "guest",
        name: guestName,
        email: guestEmail,
        phone: guestPhone,
        whatsappOptIn: Boolean(guestPhone),
    };
    const hostRecipient = {
        uid: booking.ownerId ? String(booking.ownerId) : undefined,
        role: "host",
        name: hostName,
        email: hostEmail,
        phone: hostPhone,
        whatsappOptIn: Boolean(hostPhone),
    };
    const tasks = eventType === "booking_cancelled"
        ? [
            { channel: "email", recipient: guestRecipient },
            { channel: "whatsapp", recipient: guestRecipient },
            { channel: "email", recipient: hostRecipient },
            { channel: "whatsapp", recipient: hostRecipient },
        ]
        : eventType === "payment_failed"
            ? [
                { channel: "email", recipient: guestRecipient },
                { channel: "whatsapp", recipient: guestRecipient },
            ]
            : [
                { channel: "email", recipient: guestRecipient },
                { channel: "whatsapp", recipient: guestRecipient },
                { channel: "sms", recipient: guestRecipient },
                { channel: "email", recipient: hostRecipient },
                { channel: "whatsapp", recipient: hostRecipient },
            ];
    const queuedIds = [];
    for (const task of tasks) {
        const roleContext = {
            ...context,
            bookingDetailsUrl: task.recipient.role === "host" ? hostBookingUrl : guestBookingUrl,
        };
        const recordId = generateNotificationRecordId(task.channel, bookingId, eventType, task.recipient.role);
        const docRef = db.doc(`notificationOutbox/${recordId}`);
        await db.runTransaction(async (tx) => {
            const snap = await tx.get(docRef);
            if (snap.exists) {
                const existing = snap.data();
                if (existing.status !== "FAILED")
                    return; // Succeeded or in-progress, skip
                // If previously failed (e.g. before credentials were bound), reset to PENDING for retry
                tx.update(docRef, {
                    status: "PENDING",
                    attemptCount: 0,
                    errorReason: null,
                    context: roleContext,
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
                queuedIds.push(recordId);
                return;
            }
            const record = {
                id: recordId,
                bookingId,
                notificationEventId: eventId,
                eventType,
                channel: task.channel,
                recipient: task.recipient,
                context: roleContext,
                status: "PENDING",
                attemptCount: 0,
                maxAttempts: 3,
                nextAttemptMs: 0,
                provider: task.channel === "email"
                    ? "brevo"
                    : task.channel === "whatsapp"
                        ? "aisensy"
                        : "sms_gateway",
                createdAt: firestore_1.FieldValue.serverTimestamp(),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            };
            tx.create(docRef, record);
            queuedIds.push(recordId);
        });
    }
    // Trigger non-blocking background dispatch (Cloud Tasks in deployed GCP, inline fallback in tests/emulator)
    if (autoDispatch && queuedIds.length > 0) {
        void dispatchOutboxItemsViaTaskOrInline(db, queuedIds).catch((err) => {
            (0, logger_1.warn)("Async dispatch warning for queued notification items", {
                queuedIds,
                error: String(err),
            });
        });
    }
    return queuedIds;
}
async function enqueueBookingCancellationNotifications(db, bookingId, eventId, autoDispatch = true) {
    return enqueueBookingNotifications(db, bookingId, eventId, autoDispatch, "booking_cancelled");
}
async function enqueueBookingPendingNotifications(_db, _bookingId, _eventId, _autoDispatch = true) {
    // Pending notifications disabled as requested to avoid sending confusing/slow notifications
    return [];
}
async function enqueuePaymentFailedNotifications(db, bookingId, eventId, autoDispatch = true) {
    return enqueueBookingNotifications(db, bookingId, eventId, autoDispatch, "payment_failed");
}
async function processNotificationRecord(db, recordId) {
    const docRef = db.doc(`notificationOutbox/${recordId}`);
    // Transactionally claim item
    const claimed = await db.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists)
            return null;
        const current = snap.data();
        const isPending = current.status === "PENDING";
        const isRetryReady = current.status === "RETRY_PENDING" && current.nextAttemptMs <= Date.now();
        if (!isPending && !isRetryReady)
            return null;
        tx.update(docRef, {
            status: "PROCESSING",
            attemptCount: current.attemptCount + 1,
            lastAttemptAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        return current;
    });
    if (!claimed)
        return null;
    let result;
    try {
        switch (claimed.channel) {
            case "email":
                result = await (0, emailProvider_js_1.sendBookingEmail)(claimed.recipient, claimed.context, claimed.eventType);
                break;
            case "whatsapp":
                result = await (0, whatsappProvider_js_1.sendBookingWhatsApp)(claimed.recipient, claimed.context, claimed.eventType);
                break;
            case "sms":
                result = await (0, smsProvider_js_1.sendBookingSms)(claimed.recipient, claimed.context, claimed.eventType);
                break;
            default:
                result = {
                    status: "FAILED",
                    provider: "unknown",
                    errorReason: `Unsupported channel: ${String(claimed.channel)}`,
                    retryable: false,
                };
        }
    }
    catch (err) {
        result = {
            status: "RETRY_PENDING",
            provider: claimed.provider,
            errorReason: err instanceof Error ? err.message : "Unhandled notification error",
            retryable: true,
        };
    }
    const newAttemptCount = claimed.attemptCount + 1;
    const isFinalAttempt = newAttemptCount >= claimed.maxAttempts;
    if (result.status === "ACCEPTED" || result.status === "SENT" || result.status === "DELIVERED") {
        await docRef.update({
            status: result.status,
            provider: result.provider,
            providerMessageId: result.providerMessageId || null,
            errorReason: null,
            deliveredAt: result.status === "DELIVERED" ? firestore_1.FieldValue.serverTimestamp() : null,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    else if (result.status === "RETRY_PENDING" && !isFinalAttempt && result.retryable !== false) {
        const delayMs = 60000 * Math.pow(2, newAttemptCount);
        await docRef.update({
            status: "RETRY_PENDING",
            nextAttemptMs: Date.now() + delayMs,
            provider: result.provider,
            errorReason: result.errorReason || "Temporary error awaiting retry",
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    else {
        await docRef.update({
            status: "FAILED",
            provider: result.provider,
            errorReason: result.errorReason || "Dispatch failed",
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    return result;
}
function shouldUseCloudTasksDispatch() {
    if (process.env.USE_CLOUD_TASKS === "false")
        return false;
    if (process.env.USE_CLOUD_TASKS === "true")
        return true;
    return Boolean(process.env.K_SERVICE) && process.env.FUNCTIONS_EMULATOR !== "true";
}
async function dispatchOutboxItemsViaTaskOrInline(db, queuedIds) {
    if (queuedIds.length === 0)
        return "inline";
    if (shouldUseCloudTasksDispatch()) {
        try {
            const queue = (0, functions_1.getFunctions)().taskQueue("locations/asia-south1/functions/deliverNotificationTask");
            await queue.enqueue({ recordIds: queuedIds });
            (0, logger_1.info)("Enqueued notification outbox batch to Cloud Tasks", { count: queuedIds.length });
            return "cloud_tasks";
        }
        catch (err) {
            (0, logger_1.warn)("Cloud Tasks enqueue failed; falling back to inline outbox processing", {
                queuedIds,
                error: err instanceof Error ? err.message : String(err),
            });
        }
    }
    await processNotificationOutboxItems(db, queuedIds);
    return "inline";
}
// In `enqueueBookingNotifications`: trigger durable Cloud Tasks dispatch or inline fallback
async function processNotificationOutboxItems(db, recordIds) {
    for (const id of recordIds) {
        try {
            await processNotificationRecord(db, id);
        }
        catch (err) {
            (0, logger_1.warn)("Error processing notification outbox item", { id, error: String(err) });
        }
    }
}
async function deliverAllPendingNotifications(db, limit = 50) {
    const now = Date.now();
    const pendingSnap = await db
        .collection("notificationOutbox")
        .where("status", "==", "PENDING")
        .limit(limit)
        .get();
    const retrySnap = await db
        .collection("notificationOutbox")
        .where("status", "==", "RETRY_PENDING")
        .limit(limit)
        .get();
    const allDocs = [...pendingSnap.docs, ...retrySnap.docs];
    let processed = 0;
    let succeeded = 0;
    let failed = 0;
    for (const doc of allDocs) {
        const data = doc.data();
        if (data.status === "RETRY_PENDING" && data.nextAttemptMs > now) {
            continue;
        }
        processed++;
        const result = await processNotificationRecord(db, doc.id);
        if (result &&
            (result.status === "ACCEPTED" || result.status === "SENT" || result.status === "DELIVERED")) {
            succeeded++;
        }
        else {
            failed++;
        }
    }
    return { processed, succeeded, failed };
}
