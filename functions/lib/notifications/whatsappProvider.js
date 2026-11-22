"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizePhoneNumber = normalizePhoneNumber;
exports.buildAiSensyTemplateParams = buildAiSensyTemplateParams;
exports.sendBookingWhatsApp = sendBookingWhatsApp;
const secrets_js_1 = require("./secrets.js");
const templates_js_1 = require("./templates.js");
/** Normalize Indian and international mobile numbers into E.164 standard */
function normalizePhoneNumber(rawPhone) {
    if (!rawPhone)
        return null;
    const clean = rawPhone.trim();
    const digits = clean.replace(/\D/g, "");
    if (digits.length === 10) {
        return `+91${digits}`;
    }
    if (digits.length === 11 && digits.startsWith("0")) {
        return `+91${digits.slice(1)}`;
    }
    if (digits.length === 12 && digits.startsWith("91")) {
        return `+${digits}`;
    }
    if (clean.startsWith("+") && digits.length >= 10 && digits.length <= 15) {
        return `+${digits}`;
    }
    return null;
}
/**
 * Formats template parameters according to the exact schema of each AiSensy campaign
 */
function buildAiSensyTemplateParams(campaignName, recipient, context, isCancelled) {
    const isHost = recipient.role === "host";
    const name = recipient.name || (isHost ? "StayCo Host" : "StayCo Guest");
    if (campaignName === "BOOKING_CONFIRMED") {
        // Exactly 6 parameters verified with live AiSensy template
        return [
            name,
            context.bookingReference,
            context.propertyName,
            context.checkIn,
            context.checkOut,
            `₹${context.totalAmountRupees}`,
        ];
    }
    if (campaignName === "HOST_NEW_BOOKING") {
        // Exactly 7 parameters verified with live AiSensy template
        return [
            name,
            context.bookingReference,
            context.propertyName,
            context.unitName,
            context.checkIn,
            context.checkOut,
            `₹${context.totalAmountRupees}`,
        ];
    }
    if (campaignName === "BOOKING_CANCELLED") {
        // Exactly 5 parameters verified with live AiSensy template
        return [
            name,
            context.bookingReference,
            context.propertyName,
            `${context.checkIn} to ${context.checkOut}`,
            `₹${context.refundAmountRupees ?? 0}`,
        ];
    }
    if (campaignName === "HOST_CANCELLATION") {
        // Exactly 6 parameters verified with live AiSensy template
        return [
            name,
            context.bookingReference,
            context.propertyName,
            context.unitName,
            context.checkIn,
            context.checkOut,
        ];
    }
    if (campaignName === "BOOKING_PENDING") {
        return [
            name,
            context.bookingReference,
            context.propertyName,
            context.checkIn,
            context.checkOut,
            `₹${context.totalAmountRupees}`,
        ];
    }
    if (campaignName === "PAYMENT_FAILED") {
        return [
            name,
            context.bookingReference,
            context.propertyName,
            `₹${context.totalAmountRupees}`,
            context.bookingDetailsUrl,
        ];
    }
    // Fallback for custom configured campaigns
    return isCancelled
        ? [
            name,
            context.bookingReference,
            context.propertyName,
            context.checkIn,
            context.checkOut,
            `₹${context.refundAmountRupees ?? 0}`,
        ]
        : [
            name,
            context.bookingReference,
            context.propertyName,
            context.checkIn,
            context.checkOut,
            `₹${context.totalAmountRupees}`,
        ];
}
/**
 * Dispatch WhatsApp notification via AiSensy Campaign API v2
 * Endpoint: POST https://backend.aisensy.com/campaign/t1/api/v2
 */
async function sendViaAiSensy(recipient, context, phone, apiKey, eventType = "booking_confirmed") {
    const isCancelled = eventType === "booking_cancelled";
    const isPending = eventType === "booking_pending" || eventType === "payment_pending";
    const isFailed = eventType === "payment_failed";
    const campaignName = isCancelled
        ? (recipient.role === "host"
            ? process.env.AISENSY_HOST_CANCELLATION || process.env.AISENSY_HOST_CANCEL_CAMPAIGN_NAME || "HOST_CANCELLATION"
            : undefined) ||
            process.env.AISENSY_BOOKING_CANCELLED ||
            process.env.AISENSY_CANCEL_CAMPAIGN_NAME ||
            "BOOKING_CANCELLED"
        : isPending
            ? (recipient.role === "host"
                ? process.env.AISENSY_HOST_BOOKING_PENDING || process.env.AISENSY_BOOKING_PENDING || "BOOKING_PENDING"
                : undefined) ||
                process.env.AISENSY_BOOKING_PENDING ||
                "BOOKING_PENDING"
            : isFailed
                ? process.env.AISENSY_PAYMENT_FAILED || "PAYMENT_FAILED"
                : (recipient.role === "host"
                    ? process.env.AISENSY_HOST_NEW_BOOKING || process.env.AISENSY_HOST_CAMPAIGN_NAME || "HOST_NEW_BOOKING"
                    : undefined) ||
                    process.env.AISENSY_BOOKING_CONFIRMED ||
                    process.env.AISENSY_CAMPAIGN_NAME ||
                    "BOOKING_CONFIRMED";
    // AiSensy expects destination phone with country code (e.g. 919876543210)
    const destination = (process.env.AISENSY_TEST_RECIPIENT || phone).replace(/^\+/, "");
    const userName = recipient.name || (recipient.role === "host" ? "StayCo Host" : "StayCo Guest");
    const templateParams = buildAiSensyTemplateParams(campaignName, recipient, context, isCancelled);
    const payload = {
        apiKey,
        campaignName,
        destination,
        userName,
        source: isCancelled ? "StayCo Booking Cancellation" : "StayCo Booking Confirmation",
        templateParams,
        tags: ["stayco", isCancelled ? "booking-cancelled" : "booking-confirmed", recipient.role],
        attributes: {
            bookingId: context.bookingId,
            bookingReference: context.bookingReference,
            propertyName: context.propertyName,
            unitName: context.unitName,
            checkIn: context.checkIn,
            checkOut: context.checkOut,
            totalAmount: String(context.totalAmountRupees),
            refundAmount: String(context.refundAmountRupees ?? 0),
            status: isCancelled ? "cancelled" : "confirmed",
            role: recipient.role,
        },
    };
    try {
        const response = await fetch("https://backend.aisensy.com/campaign/t1/api/v2", {
            method: "POST",
            signal: AbortSignal.timeout(15000),
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
            },
            body: JSON.stringify(payload),
        });
        const result = (await response.json().catch(() => null));
        const isSuccess = response.ok &&
            (result?.success === true || result?.success === "true" || Boolean(result?.submitted_message_id)) &&
            result?.status !== "error";
        if (isSuccess) {
            const messageId = result?.submitted_message_id ||
                result?.messageId ||
                result?.id ||
                result?.data?.messageId ||
                result?.data?.id ||
                `aisensy_${Date.now()}`;
            return {
                status: "ACCEPTED",
                provider: "aisensy",
                providerMessageId: String(messageId),
            };
        }
        // Host WhatsApp Fallback: if HOST_NEW_BOOKING fails or is unapproved in AiSensy, fallback to BOOKING_CONFIRMED
        if (recipient.role === "host" && campaignName === "HOST_NEW_BOOKING") {
            const fallbackCampaign = process.env.AISENSY_BOOKING_CONFIRMED ||
                process.env.AISENSY_CAMPAIGN_NAME ||
                "BOOKING_CONFIRMED";
            const fallbackParams = buildAiSensyTemplateParams(fallbackCampaign, recipient, context, isCancelled);
            try {
                const fallbackRes = await fetch("https://backend.aisensy.com/campaign/t1/api/v2", {
                    method: "POST",
                    signal: AbortSignal.timeout(15000),
                    headers: { "Content-Type": "application/json", Accept: "application/json" },
                    body: JSON.stringify({
                        ...payload,
                        campaignName: fallbackCampaign,
                        templateParams: fallbackParams,
                    }),
                });
                const fbResult = (await fallbackRes.json().catch(() => null));
                if (fallbackRes.ok &&
                    (fbResult?.success === true || fbResult?.success === "true" || Boolean(fbResult?.submitted_message_id)) &&
                    fbResult?.status !== "error") {
                    const fbMessageId = fbResult?.submitted_message_id || fbResult?.messageId || fbResult?.id || `aisensy_${Date.now()}`;
                    return { status: "ACCEPTED", provider: "aisensy", providerMessageId: String(fbMessageId) };
                }
            }
            catch {
                // Fall through to original error report
            }
        }
        const errorMsg = result?.errorMessage || result?.message || result?.error || `AiSensy HTTP ${response.status}`;
        const isRetryable = response.status === 429 || response.status >= 500;
        return {
            status: isRetryable ? "RETRY_PENDING" : "FAILED",
            provider: "aisensy",
            errorReason: `AiSensy API error (${response.status}): ${errorMsg}`,
            retryable: isRetryable,
        };
    }
    catch (err) {
        return {
            status: "RETRY_PENDING",
            provider: "aisensy",
            errorReason: err instanceof Error ? err.message : "AiSensy request timed out",
            retryable: true,
        };
    }
}
async function sendBookingWhatsApp(recipient, context, eventType = "booking_confirmed") {
    const phone = normalizePhoneNumber(recipient.phone);
    if (!phone) {
        return {
            status: "FAILED",
            provider: "whatsapp",
            errorReason: "Recipient phone number is missing or invalid for WhatsApp delivery.",
            retryable: false,
        };
    }
    // Respect opt-out if explicitly set
    if (recipient.whatsappOptIn === false) {
        return {
            status: "FAILED",
            provider: "whatsapp",
            errorReason: "Customer has opted out of WhatsApp notifications.",
            retryable: false,
        };
    }
    let aisensyKey = "";
    let twilioSid = "";
    let twilioToken = "";
    let twilioFrom = "";
    try {
        aisensyKey = secrets_js_1.aisensyApiKey.value() || process.env.AISENSY_API_KEY || "";
    }
    catch {
        aisensyKey = process.env.AISENSY_API_KEY || "";
    }
    twilioSid = process.env.TWILIO_ACCOUNT_SID || "";
    twilioToken = process.env.TWILIO_AUTH_TOKEN || "";
    twilioFrom = process.env.TWILIO_FROM_NUMBER || "";
    // Priority 1: AiSensy WhatsApp API
    if (aisensyKey) {
        return sendViaAiSensy(recipient, context, phone, aisensyKey, eventType);
    }
    // Priority 2: Twilio WhatsApp (Fallback if configured)
    if (twilioSid && twilioToken && twilioFrom) {
        try {
            const isCancelled = eventType === "booking_cancelled";
            const isPending = eventType === "booking_pending" || eventType === "payment_pending";
            const isFailed = eventType === "payment_failed";
            const messageText = isCancelled
                ? (0, templates_js_1.buildCancellationWhatsAppMessage)(recipient, context)
                : isPending
                    ? (0, templates_js_1.buildPendingWhatsAppMessage)(recipient, context)
                    : isFailed
                        ? (0, templates_js_1.buildFailedWhatsAppMessage)(recipient, context)
                        : (0, templates_js_1.buildBookingWhatsAppMessage)(recipient, context);
            const fromNumber = twilioFrom.startsWith("whatsapp:") ? twilioFrom : `whatsapp:${twilioFrom}`;
            const toNumber = `whatsapp:${phone}`;
            const form = new URLSearchParams({
                From: fromNumber,
                To: toNumber,
                Body: messageText,
            });
            const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
                method: "POST",
                signal: AbortSignal.timeout(15000),
                headers: {
                    Authorization: `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64")}`,
                    "Content-Type": "application/x-www-form-urlencoded",
                },
                body: form.toString(),
            });
            const result = (await response.json().catch(() => null));
            if (response.ok && result?.sid) {
                return {
                    status: "ACCEPTED",
                    provider: "twilio_whatsapp",
                    providerMessageId: result.sid,
                };
            }
            return {
                status: response.status >= 500 ? "RETRY_PENDING" : "FAILED",
                provider: "twilio_whatsapp",
                errorReason: result?.message || `Twilio WhatsApp HTTP ${response.status}`,
                retryable: response.status >= 500,
            };
        }
        catch (err) {
            return {
                status: "RETRY_PENDING",
                provider: "twilio_whatsapp",
                errorReason: err instanceof Error ? err.message : "Twilio WhatsApp request timed out",
                retryable: true,
            };
        }
    }
    // Fallback: No credentials configured
    return {
        status: "FAILED",
        provider: "aisensy",
        errorReason: "WhatsApp credentials not configured. Please set AISENSY_API_KEY (and AISENSY_CAMPAIGN_NAME) in Firebase secrets or environment variables.",
        retryable: false,
    };
}
