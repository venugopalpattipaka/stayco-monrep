"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendBookingEmail = sendBookingEmail;
const environmentSafety_js_1 = require("../environmentSafety.js");
const email_js_1 = require("../email.js");
const secrets_js_1 = require("./secrets.js");
const templates_js_1 = require("./templates.js");
async function sendBookingEmail(recipient, context) {
    if (!recipient.email || !recipient.email.includes("@")) {
        return {
            status: "FAILED",
            provider: "brevo",
            errorReason: "Recipient has no valid email address.",
            retryable: false,
        };
    }
    if ((0, environmentSafety_js_1.emailDeliveryBlocked)()) {
        return {
            status: "ACCEPTED",
            provider: "brevo_mock_environment_safety",
            providerMessageId: `mock-safe-${Date.now()}`,
            errorReason: "Email delivery isolated in staging/test environment.",
            retryable: false,
        };
    }
    let apiKey = "";
    try {
        apiKey = secrets_js_1.brevoApiKey.value() || process.env.BREVO_API_KEY || "";
    }
    catch {
        apiKey = process.env.BREVO_API_KEY || "";
    }
    if (!apiKey) {
        return {
            status: "FAILED",
            provider: "brevo",
            errorReason: "BREVO_API_KEY is not configured in Firebase secrets or environment.",
            retryable: false,
        };
    }
    const { subject, htmlContent, textContent } = (0, templates_js_1.buildBookingEmailContent)(recipient, context);
    try {
        const response = await fetch("https://api.brevo.com/v3/smtp/email", {
            method: "POST",
            signal: AbortSignal.timeout(15000),
            headers: {
                "api-key": apiKey,
                "Content-Type": "application/json",
                Accept: "application/json",
            },
            body: JSON.stringify({
                sender: { name: "StayCo", email: "bookings@staycationinfra.com" },
                replyTo: { name: "StayCo", email: "support@staycationinfra.com" },
                to: [{ email: recipient.email.trim(), name: recipient.name || undefined }],
                subject,
                htmlContent,
                textContent,
                tags: ["stayco-booking-confirmation", recipient.role],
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
