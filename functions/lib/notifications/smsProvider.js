"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendBookingSms = sendBookingSms;
const secrets_js_1 = require("./secrets.js");
const whatsappProvider_js_1 = require("./whatsappProvider.js");
const templates_js_1 = require("./templates.js");
async function sendBookingSms(recipient, context, eventType = "booking_confirmed") {
    const phone = (0, whatsappProvider_js_1.normalizePhoneNumber)(recipient.phone);
    if (!phone) {
        return {
            status: "FAILED",
            provider: "sms",
            errorReason: "Recipient phone number is missing or invalid for SMS delivery.",
            retryable: false,
        };
    }
    let twilioSid = "";
    let twilioToken = "";
    let twilioFrom = "";
    let msg91Key = "";
    try {
        twilioSid = secrets_js_1.twilioAccountSid.value() || process.env.TWILIO_ACCOUNT_SID || "";
        twilioToken = secrets_js_1.twilioAuthToken.value() || process.env.TWILIO_AUTH_TOKEN || "";
        twilioFrom = secrets_js_1.twilioFromNumber.value() || process.env.TWILIO_FROM_NUMBER || "";
    }
    catch {
        twilioSid = process.env.TWILIO_ACCOUNT_SID || "";
        twilioToken = process.env.TWILIO_AUTH_TOKEN || "";
        twilioFrom = process.env.TWILIO_FROM_NUMBER || "";
    }
    try {
        msg91Key = secrets_js_1.msg91AuthKey.value() || process.env.MSG91_AUTH_KEY || "";
    }
    catch {
        msg91Key = process.env.MSG91_AUTH_KEY || "";
    }
    const isCancelled = eventType === "booking_cancelled";
    const messageText = isCancelled ? (0, templates_js_1.buildCancellationSmsMessage)(context) : (0, templates_js_1.buildBookingSmsMessage)(context);
    // Priority 1: Twilio SMS Gateway
    if (twilioSid && twilioToken && twilioFrom) {
        try {
            const fromNumber = twilioFrom.replace(/^whatsapp:/, "");
            const toNumber = phone.replace(/^whatsapp:/, "");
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
                    provider: "twilio_sms",
                    providerMessageId: result.sid,
                };
            }
            const isRetryable = response.status >= 500 || response.status === 429;
            return {
                status: isRetryable ? "RETRY_PENDING" : "FAILED",
                provider: "twilio_sms",
                errorReason: result?.message || `Twilio SMS HTTP ${response.status}`,
                retryable: isRetryable,
            };
        }
        catch (err) {
            return {
                status: "RETRY_PENDING",
                provider: "twilio_sms",
                errorReason: err instanceof Error ? err.message : "Twilio SMS request timed out",
                retryable: true,
            };
        }
    }
    // Priority 2: MSG91 SMS (Common in India / DLT compliant)
    if (msg91Key) {
        try {
            const response = await fetch("https://api.msg91.com/api/v5/flow/", {
                method: "POST",
                signal: AbortSignal.timeout(15000),
                headers: {
                    authkey: msg91Key,
                    "Content-Type": "application/json",
                    Accept: "application/json",
                },
                body: JSON.stringify({
                    flow_id: process.env.MSG91_FLOW_ID || "stayco_booking_confirmation",
                    sender: process.env.MSG91_SENDER_ID || "STAYCO",
                    mobiles: phone.replace(/^\+/, ""),
                    booking_id: context.bookingReference,
                    property_name: context.propertyName,
                    check_in: context.checkIn,
                    check_out: context.checkOut,
                    booking_url: context.bookingDetailsUrl,
                }),
            });
            const result = (await response.json().catch(() => null));
            if (response.ok && result?.type === "success") {
                return {
                    status: "ACCEPTED",
                    provider: "msg91_sms",
                    providerMessageId: result.message || `msg91-${Date.now()}`,
                };
            }
            return {
                status: "FAILED",
                provider: "msg91_sms",
                errorReason: result?.message || `MSG91 SMS HTTP ${response.status}`,
                retryable: response.status >= 500,
            };
        }
        catch (err) {
            return {
                status: "RETRY_PENDING",
                provider: "msg91_sms",
                errorReason: err instanceof Error ? err.message : "MSG91 SMS request timed out",
                retryable: true,
            };
        }
    }
    // Fallback: No credentials configured
    return {
        status: "FAILED",
        provider: "sms_gateway",
        errorReason: "SMS provider credentials not configured. Please set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN or MSG91_AUTH_KEY in Firebase secrets.",
        retryable: false,
    };
}
