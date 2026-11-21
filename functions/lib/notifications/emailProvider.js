"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendBookingEmail = sendBookingEmail;
const environmentSafety_js_1 = require("../environmentSafety.js");
const email_js_1 = require("../email.js");
const secrets_js_1 = require("./secrets.js");
const templates_js_1 = require("./templates.js");
async function sendBookingEmail(recipient, context, eventType = "booking_confirmed") {
    if (!recipient.email || !recipient.email.includes("@")) {
        return {
            status: "FAILED",
            provider: "brevo",
            errorReason: "Recipient has no valid email address.",
            retryable: false,
        };
    }
    const isTest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
    const configuredBrevoKey = process.env.BREVO_API_KEY ||
        (isTest ? "" : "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");
    let apiKey = "";
    try {
        apiKey = secrets_js_1.brevoApiKey.value() || configuredBrevoKey;
    }
    catch {
        apiKey = configuredBrevoKey;
    }
    if ((0, environmentSafety_js_1.emailDeliveryBlocked)(Boolean(apiKey))) {
        return {
            status: "ACCEPTED",
            provider: "brevo_mock_environment_safety",
            providerMessageId: `mock-safe-${Date.now()}`,
            errorReason: "Email delivery isolated in staging/test environment.",
            retryable: false,
        };
    }
    if (!apiKey) {
        return {
            status: "FAILED",
            provider: "brevo",
            errorReason: "BREVO_API_KEY is not configured in Firebase secrets or environment.",
            retryable: false,
        };
    }
    const isCancelled = eventType === "booking_cancelled";
    const isPending = eventType === "booking_pending" || eventType === "payment_pending";
    const isFailed = eventType === "payment_failed";
    const { subject, htmlContent, textContent } = isCancelled
        ? (0, templates_js_1.buildCancellationEmailContent)(recipient, context)
        : isPending
            ? (0, templates_js_1.buildPendingEmailContent)(recipient, context)
            : isFailed
                ? (0, templates_js_1.buildFailedEmailContent)(recipient, context)
                : (0, templates_js_1.buildBookingEmailContent)(recipient, context);
    try {
        const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim() || "bookings@staycationinfra.com";
        const senderName = process.env.BREVO_SENDER_NAME?.trim() || "StayCo";
        const replyToEmail = process.env.BREVO_REPLY_TO_EMAIL?.trim() || "support@staycationinfra.com";
        const targetEmail = (process.env.BREVO_OVERRIDE_RECIPIENT?.trim() || recipient.email).trim();
        const tag = isCancelled
            ? "stayco-booking-cancellation"
            : isPending
                ? "stayco-booking-pending"
                : isFailed
                    ? "stayco-payment-failed"
                    : "stayco-booking-confirmation";
        const response = await fetch("https://api.brevo.com/v3/smtp/email", {
            method: "POST",
            signal: AbortSignal.timeout(15000),
            headers: {
                "api-key": apiKey,
                "Content-Type": "application/json",
                Accept: "application/json",
            },
            body: JSON.stringify({
                sender: { name: senderName, email: senderEmail },
                replyTo: { name: senderName, email: replyToEmail },
                to: [{ email: targetEmail, name: recipient.name || undefined }],
                subject,
                htmlContent,
                textContent,
                tags: [tag, recipient.role],
            }),
        });
        const result = (await response.json().catch(() => null));
        if (response.ok && typeof result?.messageId === "string") {
            return {
                status: "ACCEPTED",
                provider: "brevo",
                providerMessageId: result.messageId,
            };
        }
        if (response.status === 429 || response.status >= 500) {
            return {
                status: "RETRY_PENDING",
                provider: "brevo",
                errorReason: (0, email_js_1.brevoFailure)(response.status, result),
                retryable: true,
            };
        }
        return {
            status: "FAILED",
            provider: "brevo",
            errorReason: (0, email_js_1.brevoFailure)(response.status, result),
            retryable: false,
        };
    }
    catch (error) {
        const message = error instanceof Error ? error.message : "Network/timeout error connecting to Brevo";
        return {
            status: "RETRY_PENDING",
            provider: "brevo",
            errorReason: message,
            retryable: true,
        };
    }
}
