"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.projectId = projectId;
exports.emailDeliveryBlocked = emailDeliveryBlocked;
exports.assertEmailDeliveryAllowed = assertEmailDeliveryAllowed;
exports.emailSite = emailSite;
const https_1 = require("firebase-functions/https");
function projectId() {
    if (process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT) {
        return process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || "";
    }
    try {
        const config = JSON.parse(process.env.FIREBASE_CONFIG || "{}");
        return config &&
            typeof config === "object" &&
            "projectId" in config &&
            typeof config.projectId === "string"
            ? config.projectId
            : "";
    }
    catch {
        return "";
    }
}
function emailDeliveryBlocked(hasApiKey = false) {
    if (process.env.EMAIL_DELIVERY_DISABLED === "true") {
        return true;
    }
    if (process.env.ALLOW_LIVE_EMAIL_DELIVERY === "true" ||
        process.env.ALLOW_STAGING_EMAIL === "true" ||
        (hasApiKey && process.env.EMAIL_DELIVERY_DISABLED !== "true") ||
        (Boolean(process.env.BREVO_API_KEY) && process.env.EMAIL_DELIVERY_DISABLED !== "true")) {
        return false;
    }
    return (!projectId() ||
        projectId() === "stayo-staging" ||
        projectId().startsWith("demo-"));
}
function assertEmailDeliveryAllowed() {
    if (emailDeliveryBlocked())
        throw new https_1.HttpsError("failed-precondition", "Email delivery is disabled in this environment.");
}
function emailSite() {
    const id = projectId();
    const configured = process.env.APP_BASE_URL?.trim().replace(/\/$/, "");
    if (id === "stayo-staging" && configured !== "https://stayo-staging.web.app") {
        throw new Error("Staging APP_BASE_URL must match the staging Hosting origin.");
    }
    if (configured) {
        const url = new URL(configured);
        if (url.protocol !== "https:" || url.origin !== configured)
            throw new Error("APP_BASE_URL must be an HTTPS origin.");
        return configured;
    }
    if (!id)
        throw new Error("Firebase project is not configured.");
    return `https://${id}.web.app`;
}
