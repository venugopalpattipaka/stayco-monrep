"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveNotificationTargetUrl = resolveNotificationTargetUrl;
exports.dispatchMobilePushForNotification = dispatchMobilePushForNotification;
const messaging_1 = require("firebase-admin/messaging");
const logger_1 = require("firebase-functions/logger");
const INVALID_TOKEN_CODES = new Set([
    "messaging/registration-token-not-registered",
    "messaging/invalid-registration-token",
]);
function readText(value) {
    return typeof value === "string" ? value.trim() : "";
}
/**
 * Normalizes a web URL or relative path into an in-app route path starting with '/'.
 * Native Capacitor deep-link handlers only navigate to leading-slash relative routes.
 */
function resolveNotificationTargetUrl(data) {
    const rawUrl = readText(data.url);
    if (rawUrl) {
        if (rawUrl.startsWith("/")) {
            return rawUrl;
        }
        try {
            const parsed = new URL(rawUrl);
            const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
            if (path.startsWith("/")) {
                return path;
            }
        }
        catch {
            // Fall through to structured fallbacks
        }
    }
    const bookingId = readText(data.bookingId);
    if (bookingId) {
        return `/booking/${encodeURIComponent(bookingId)}`;
    }
    const type = readText(data.type) || readText(data.eventType);
    if (type === "trial_reminder" || readText(data.subscriptionId)) {
        return "/host/subscription";
    }
    if (type.startsWith("STAFF_")) {
        return "/host/staff";
    }
    return "/";
}
/**
 * Sends an FCM/APNs push notification to every registered device token under
 * users/{recipientId}/devices/* and prunes invalid/unregistered tokens.
 */
async function dispatchMobilePushForNotification(db, notificationId, data, messaging = (0, messaging_1.getMessaging)()) {
    const recipientId = readText(data.userId) || readText(data.recipientId);
    if (!recipientId) {
        return { attempted: 0, sent: 0, cleaned: 0, skippedReason: "missing_recipient" };
    }
    const title = readText(data.title) || "StayCo";
    const body = readText(data.body) || readText(data.message);
    if (!title && !body) {
        return { attempted: 0, sent: 0, cleaned: 0, skippedReason: "empty_content" };
    }
    const deviceSnap = await db.collection("users").doc(recipientId).collection("devices").get();
    if (deviceSnap.empty) {
        return { attempted: 0, sent: 0, cleaned: 0, skippedReason: "no_registered_devices" };
    }
    const targetUrl = resolveNotificationTargetUrl(data);
    const explicitApp = readText(data.targetApp);
    const inferredTargetApp = explicitApp === "host" ||
        explicitApp === "guest" ||
        explicitApp === "admin" ||
        explicitApp === "support"
        ? explicitApp
        : targetUrl.startsWith("/admin/support") || targetUrl.startsWith("/tickets")
            ? "support"
            : targetUrl.startsWith("/admin")
                ? "admin"
                : targetUrl.startsWith("/host") || targetUrl.startsWith("/invitation")
                    ? "host"
                    : targetUrl.startsWith("/booking") || targetUrl.startsWith("/account")
                        ? "guest"
                        : null;
    const tokenToRefs = new Map();
    for (const docSnap of deviceSnap.docs) {
        const docData = docSnap.data();
        const docAppRole = readText(docData?.appRole);
        if (inferredTargetApp &&
            (docAppRole === "guest" ||
                docAppRole === "host" ||
                docAppRole === "admin" ||
                docAppRole === "support") &&
            docAppRole !== inferredTargetApp) {
            continue;
        }
        const token = readText(docData?.token);
        if (!token)
            continue;
        const refs = tokenToRefs.get(token) ?? [];
        refs.push(docSnap.ref);
        tokenToRefs.set(token, refs);
    }
    const tokens = Array.from(tokenToRefs.keys());
    if (tokens.length === 0) {
        return { attempted: 0, sent: 0, cleaned: 0, skippedReason: "no_valid_tokens" };
    }
    const fcmData = {
        notificationId,
        url: targetUrl,
    };
    const bookingId = readText(data.bookingId);
    const propertyId = readText(data.propertyId);
    const eventType = readText(data.eventType) || readText(data.type);
    if (bookingId)
        fcmData.bookingId = bookingId;
    if (propertyId)
        fcmData.propertyId = propertyId;
    if (eventType)
        fcmData.eventType = eventType;
    const response = await messaging.sendEachForMulticast({
        tokens,
        notification: {
            title,
            body,
        },
        data: fcmData,
        android: {
            priority: "high",
        },
        apns: {
            payload: {
                aps: {
                    sound: "default",
                },
            },
        },
    });
    const staleDeletes = [];
    response.responses.forEach((item, index) => {
        if (item.success)
            return;
        const code = item.error?.code;
        if (code && INVALID_TOKEN_CODES.has(code)) {
            const token = tokens[index];
            for (const ref of tokenToRefs.get(token) ?? []) {
                staleDeletes.push(ref.delete());
            }
        }
        else if (code) {
            (0, logger_1.warn)("Mobile push delivery partial error", {
                notificationId,
                recipientId,
                code,
                message: item.error?.message,
            });
        }
    });
    if (staleDeletes.length > 0) {
        await Promise.allSettled(staleDeletes);
    }
    (0, logger_1.info)("Processed mobile push notification", {
        notificationId,
        recipientId,
        attempted: tokens.length,
        sent: response.successCount,
        cleaned: staleDeletes.length,
    });
    return {
        attempted: tokens.length,
        sent: response.successCount,
        cleaned: staleDeletes.length,
    };
}
