"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateNotificationRecordId = generateNotificationRecordId;
exports.enqueueBookingNotifications = enqueueBookingNotifications;
exports.processNotificationRecord = processNotificationRecord;
exports.processNotificationOutboxItems = processNotificationOutboxItems;
exports.deliverAllPendingNotifications = deliverAllPendingNotifications;
const node_crypto_1 = require("node:crypto");
const firestore_1 = require("firebase-admin/firestore");
const logger_1 = require("firebase-functions/logger");
const environmentSafety_js_1 = require("../environmentSafety.js");
const emailProvider_js_1 = require("./emailProvider.js");
const whatsappProvider_js_1 = require("./whatsappProvider.js");
const smsProvider_js_1 = require("./smsProvider.js");
function generateNotificationRecordId(channel, bookingId, eventType, role) {
    return (0, node_crypto_1.createHash)("sha256")
        .update(`${channel}:${bookingId}:${eventType}:${role}`)
        .digest("hex");
}
async function enqueueBookingNotifications(db, bookingId, eventId, autoDispatch = true) {
    const bookingSnap = await db.doc(`bookings/${bookingId}`).get();
    if (!bookingSnap.exists) {
        (0, logger_1.warn)("Cannot enqueue notifications: booking not found", { bookingId });
        return [];
    }
    const booking = bookingSnap.data() ?? {};
    // STRICT RULE: Authoritative state check.
    // Must be confirmed AND paid.
    if (booking.status !== "confirmed" || booking.paymentStatus !== "paid") {
        (0, logger_1.info)("Skipping booking confirmation notifications: booking is not confirmed & paid", {
            bookingId,
            status: booking.status,
            paymentStatus: booking.paymentStatus,
        });
        return [];
    }
    let propertyName = "StayCo Property";
    let propertyLocation = "";
    if (booking.propertyId) {
        const propSnap = await db.doc(`properties/${booking.propertyId}`).get();
        if (propSnap.exists) {
            const propData = propSnap.data() ?? {};
            propertyName = propData.name || propData.title || propertyName;
            propertyLocation = propData.location || propData.city || propData.address || "";
        }
    }
    let guestUser = {};
    if (booking.guestId) {
        const guestSnap = await db.doc(`users/${booking.guestId}`).get();
        if (guestSnap.exists)
            guestUser = guestSnap.data() ?? {};
    }
    let hostUser = {};
    if (booking.ownerId) {
        const hostSnap = await db.doc(`users/${booking.ownerId}`).get();
        if (hostSnap.exists)
            hostUser = hostSnap.data() ?? {};
    }
    const guestName = String(booking.guestDetails?.fullName || guestUser.displayName || guestUser.name || "Guest").trim();
    const guestEmail = String(booking.guestDetails?.email || guestUser.email || "").trim();
    const guestPhone = String(booking.guestDetails?.phone || guestUser.phoneNumber || guestUser.phone || "").trim();
    const hostName = String(hostUser.displayName || hostUser.name || "Host").trim();
    const hostEmail = String(hostUser.email || "").trim();
    const hostPhone = String(hostUser.phoneNumber || hostUser.phone || "").trim();
    const context = {
        bookingId,
        bookingReference: String(booking.bookingReference || booking.reference || bookingId),
        propertyName,
        propertyLocation,
        unitName: String(booking.unitName || "Reserved Unit"),
        checkIn: String(booking.checkIn || ""),
        checkOut: String(booking.checkOut || ""),
        guestCount: Number(booking.guestCount ?? booking.guests) || 1,
        totalAmountRupees: Number(booking.totalAmount) || 0,
        paymentStatus: "paid",
        paymentReference: String(booking.razorpayPaymentId || ""),
        bookingDetailsUrl: `${(0, environmentSafety_js_1.emailSite)()}/booking/${encodeURIComponent(bookingId)}`,
        supportEmail: "support@staycationinfra.com",
        supportPhone: "+91 98765 43210",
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
    };
    const tasks = [
        { channel: "email", recipient: guestRecipient },
        { channel: "whatsapp", recipient: guestRecipient },
        { channel: "sms", recipient: guestRecipient },
        { channel: "email", recipient: hostRecipient },
    ];
    const queuedIds = [];
    for (const task of tasks) {
        const recordId = generateNotificationRecordId(task.channel, bookingId, "booking_confirmed", task.recipient.role);
        const docRef = db.doc(`notificationOutbox/${recordId}`);
        await db.runTransaction(async (tx) => {
            const snap = await tx.get(docRef);
            if (snap.exists)
                return; // Idempotent check: already queued
            const record = {
                id: recordId,
                bookingId,
                notificationEventId: eventId,
                eventType: "booking_confirmed",
                channel: task.channel,
                recipient: task.recipient,
                context,
                status: "PENDING",
                attemptCount: 0,
                maxAttempts: 3,
                nextAttemptMs: 0,
                provider: task.channel === "email" ? "brevo" : task.channel === "whatsapp" ? "meta_whatsapp" : "sms_gateway",
                createdAt: firestore_1.FieldValue.serverTimestamp(),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            };
            tx.create(docRef, record);
            queuedIds.push(recordId);
        });
    }
    // Trigger non-blocking background dispatch
    if (autoDispatch && queuedIds.length > 0) {
        void processNotificationOutboxItems(db, queuedIds).catch((err) => {
            (0, logger_1.warn)("Async dispatch warning for queued notification items", { queuedIds, error: String(err) });
        });
    }
    return queuedIds;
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
                result = await (0, emailProvider_js_1.sendBookingEmail)(claimed.recipient, claimed.context);
                break;
            case "whatsapp":
                result = await (0, whatsappProvider_js_1.sendBookingWhatsApp)(claimed.recipient, claimed.context);
                break;
            case "sms":
                result = await (0, smsProvider_js_1.sendBookingSms)(claimed.recipient, claimed.context);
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
        if (result && (result.status === "ACCEPTED" || result.status === "SENT" || result.status === "DELIVERED")) {
            succeeded++;
        }
        else {
            failed++;
        }
    }
    return { processed, succeeded, failed };
}
