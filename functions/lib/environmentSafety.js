"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.projectId = projectId;
exports.emailDeliveryBlocked = emailDeliveryBlocked;
exports.assertEmailDeliveryAllowed = assertEmailDeliveryAllowed;
exports.emailSite = emailSite;
exports.appSite = appSite;
exports.configuredAppOrigins = configuredAppOrigins;
exports.allowedAppOrigins = allowedAppOrigins;
exports.isAllowedAppOrigin = isAllowedAppOrigin;
exports.isUnitInventoryEnabled = isUnitInventoryEnabled;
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
        hasApiKey ||
        Boolean(process.env.BREVO_API_KEY)) {
        return false;
    }
    return !projectId() || projectId() === "stayo-staging" || projectId().startsWith("demo-");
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
function isLocalDevEnvironment() {
    const id = projectId();
    return (process.env.FUNCTIONS_EMULATOR === "true" ||
        id.startsWith("demo-") ||
        process.env.NODE_ENV === "test");
}
function normalizeConfiguredOrigin(rawValue, envName) {
    const trimmed = rawValue?.trim().replace(/\/$/, "");
    if (!trimmed)
        return null;
    let parsed;
    try {
        parsed = new URL(trimmed);
    }
    catch {
        throw new Error(`${envName} must be a valid origin URL.`);
    }
    const isLocalHost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    const allowHttp = isLocalDevEnvironment() && isLocalHost && parsed.protocol === "http:";
    if ((parsed.protocol !== "https:" && !allowHttp) || parsed.origin !== trimmed) {
        throw new Error(`${envName} must be a strict HTTPS origin.`);
    }
    return parsed.origin;
}
/**
 * Resolves the configured origin for each StayCo web application.
 * Falls back to `emailSite()` when dedicated subdomain URLs are not yet configured,
 * preserving full backward compatibility in single-domain staging or local setups.
 */
function appSite(app) {
    const envMap = {
        guest: "GUEST_APP_URL",
        host: "HOST_APP_URL",
        admin: "ADMIN_APP_URL",
        support: "SUPPORT_APP_URL",
    };
    const explicit = normalizeConfiguredOrigin(process.env[envMap[app]], envMap[app]);
    if (explicit)
        return explicit;
    const guestFallback = normalizeConfiguredOrigin(process.env.GUEST_APP_URL, "GUEST_APP_URL");
    if (app === "support") {
        const adminExplicit = normalizeConfiguredOrigin(process.env.ADMIN_APP_URL, "ADMIN_APP_URL");
        if (adminExplicit)
            return adminExplicit;
    }
    if (guestFallback)
        return guestFallback;
    return emailSite();
}
function configuredAppOrigins() {
    return {
        guest: appSite("guest"),
        host: appSite("host"),
        admin: appSite("admin"),
        support: appSite("support"),
    };
}
function allowedAppOrigins() {
    const origins = configuredAppOrigins();
    const set = new Set(Object.values(origins));
    if (origins.guest === "https://stayco.app") {
        set.add("https://www.stayco.app");
    }
    if (isLocalDevEnvironment()) {
        for (const port of ["8443", "8444", "8445", "8446", "8447", "4173", "5173", "5000"]) {
            set.add(`http://localhost:${port}`);
            set.add(`http://127.0.0.1:${port}`);
        }
    }
    return set;
}
function isAllowedAppOrigin(origin) {
    if (!origin || typeof origin !== "string")
        return false;
    try {
        const parsed = new URL(origin);
        return parsed.origin === origin.replace(/\/$/, "") && allowedAppOrigins().has(parsed.origin);
    }
    catch {
        return false;
    }
}
/**
 * Controls whether individual-unit inventory setup and booking activation can run.
 * Defaults to enabled in staging/emulator environments and respects explicit env gating
 * (`ENABLE_UNIT_INVENTORY=true|false`) so production cutover is configuration-driven.
 */
function isUnitInventoryEnabled() {
    if (process.env.ENABLE_UNIT_INVENTORY === "false") {
        return false;
    }
    if (process.env.ENABLE_UNIT_INVENTORY === "true") {
        return true;
    }
    const id = projectId();
    return (id === "stayo-staging" || id.startsWith("demo-") || process.env.FUNCTIONS_EMULATOR === "true");
}
