"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_STAFF_PERMISSIONS = exports.CUSTOM_STAFF_ROLE_PATTERN = exports.STAFF_ROLES = void 0;
exports.isStaffRoleName = isStaffRoleName;
exports.isKnownRole = isKnownRole;
exports.normalizeRoleSet = normalizeRoleSet;
exports.resolvePrimaryRole = resolvePrimaryRole;
exports.resolveVerifiedRoleSet = resolveVerifiedRoleSet;
exports.effectiveStaffPermissions = effectiveStaffPermissions;
exports.authorizedAppsForRoles = authorizedAppsForRoles;
exports.primaryAppForUser = primaryAppForUser;
exports.defaultPathForApp = defaultPathForApp;
exports.sanitizeRelativePath = sanitizeRelativePath;
exports.appForRequestedPath = appForRequestedPath;
exports.resolveDestinationForUser = resolveDestinationForUser;
exports.STAFF_ROLES = [
    "super_admin",
    "operations_admin",
    "property_reviewer",
    "finance_admin",
    "support_agent",
    "content_manager",
    "analyst",
];
exports.CUSTOM_STAFF_ROLE_PATTERN = /^custom_[a-z0-9_]{3,40}$/;
const SUPPORT_ONLY_PERMISSIONS = new Set(["guests.read", "bookings.read", "support.manage"]);
exports.DEFAULT_STAFF_PERMISSIONS = {
    super_admin: [
        "properties.read",
        "properties.review",
        "properties.approve",
        "properties.publish",
        "properties.suspend",
        "owners.read",
        "owners.verify",
        "owners.suspend",
        "guests.read",
        "guests.suspend",
        "bookings.read",
        "bookings.manage",
        "bookings.cancel",
        "payments.read",
        "refunds.initiate",
        "refunds.approve",
        "payouts.manage",
        "support.manage",
        "content.manage",
        "reports.export",
        "staff.manage",
        "roles.manage",
        "settings.manage",
        "audit.read",
        "system.emergency_control",
    ],
    operations_admin: [
        "properties.read",
        "properties.review",
        "properties.approve",
        "properties.publish",
        "properties.suspend",
        "owners.read",
        "owners.verify",
        "owners.suspend",
        "guests.read",
        "guests.suspend",
        "bookings.read",
        "bookings.manage",
        "bookings.cancel",
        "support.manage",
        "audit.read",
    ],
    property_reviewer: ["properties.read", "properties.review", "properties.approve", "owners.read"],
    finance_admin: [
        "payments.read",
        "refunds.initiate",
        "refunds.approve",
        "payouts.manage",
        "reports.export",
        "audit.read",
    ],
    support_agent: ["guests.read", "bookings.read", "support.manage"],
    content_manager: ["content.manage"],
    analyst: ["reports.export"],
};
function isStaffRoleName(role) {
    if (typeof role !== "string")
        return false;
    return exports.STAFF_ROLES.includes(role) || exports.CUSTOM_STAFF_ROLE_PATTERN.test(role);
}
function isKnownRole(role) {
    return role === "guest" || role === "owner" || role === "supervisor" || isStaffRoleName(role);
}
function normalizeRoleSet(rawRoles, options = {}) {
    const valid = new Set();
    for (const r of rawRoles) {
        if (isKnownRole(r))
            valid.add(r);
    }
    if (options.hasActiveSupervisor) {
        valid.add("supervisor");
    }
    if (options.includeGuest || valid.size === 0) {
        valid.add("guest");
    }
    // Order deterministically: staff first, then owner, supervisor, guest
    const ordered = [];
    for (const r of valid) {
        if (isStaffRoleName(r))
            ordered.push(r);
    }
    if (valid.has("owner"))
        ordered.push("owner");
    if (valid.has("supervisor"))
        ordered.push("supervisor");
    if (valid.has("guest"))
        ordered.push("guest");
    return ordered;
}
function resolvePrimaryRole(roles) {
    return (roles.find((r) => isStaffRoleName(r)) ??
        roles.find((r) => r === "owner") ??
        roles.find((r) => r === "supervisor") ??
        roles.find((r) => r === "guest") ??
        "guest");
}
/**
 * Resolves the authoritative role set from verified Firebase Auth custom claims
 * and safe Firestore fallbacks without leaking `guest` into staff-only accounts.
 */
function resolveVerifiedRoleSet(params) {
    const { customClaims, profileRole, profileRoles, hasActiveSupervisor = false, forceStaffRole = null, } = params;
    if (forceStaffRole && isStaffRoleName(forceStaffRole)) {
        const roles = normalizeRoleSet([forceStaffRole], {
            hasActiveSupervisor,
            includeGuest: false,
        });
        return { role: resolvePrimaryRole(roles), roles };
    }
    const claimedRoles = [];
    if (Array.isArray(customClaims?.roles)) {
        claimedRoles.push(...customClaims.roles);
    }
    if (customClaims?.role) {
        claimedRoles.push(customClaims.role);
    }
    // Only non-staff customer roles (guest/owner) may fall back to server-protected Firestore profile fields
    // if custom claims are missing during legacy migration; staff privileges strictly require custom claims.
    const hasStaffClaim = claimedRoles.some((r) => isStaffRoleName(r));
    if (!hasStaffClaim) {
        if (profileRole === "owner" || profileRole === "guest") {
            claimedRoles.push(profileRole);
        }
        if (Array.isArray(profileRoles)) {
            for (const r of profileRoles) {
                if (r === "owner" || r === "guest")
                    claimedRoles.push(r);
            }
        }
    }
    const roles = normalizeRoleSet(claimedRoles, {
        hasActiveSupervisor,
        includeGuest: !hasStaffClaim || claimedRoles.includes("guest"),
    });
    return { role: resolvePrimaryRole(roles), roles };
}
function effectiveStaffPermissions(roles, configuredPermissions) {
    const staffRole = roles.find((r) => isStaffRoleName(r));
    if (!staffRole)
        return [];
    if (staffRole === "super_admin") {
        return [...exports.DEFAULT_STAFF_PERMISSIONS.super_admin];
    }
    if (Array.isArray(configuredPermissions)) {
        return configuredPermissions.filter((p) => typeof p === "string");
    }
    if (exports.STAFF_ROLES.includes(staffRole)) {
        return [...exports.DEFAULT_STAFF_PERMISSIONS[staffRole]];
    }
    return [];
}
function authorizedAppsForRoles(roles, staffPermissions = []) {
    const apps = new Set();
    const staffRole = roles.find((r) => isStaffRoleName(r));
    if (staffRole) {
        const perms = staffPermissions.length
            ? staffPermissions
            : effectiveStaffPermissions(roles, null);
        const hasSupport = staffRole === "super_admin" ||
            staffRole === "operations_admin" ||
            staffRole === "support_agent" ||
            perms.includes("support.manage");
        const hasAdmin = staffRole === "super_admin" ||
            perms.some((perm) => !SUPPORT_ONLY_PERMISSIONS.has(perm)) ||
            (!hasSupport && perms.length > 0);
        if (hasAdmin)
            apps.add("admin");
        if (hasSupport)
            apps.add("support");
    }
    if (roles.includes("owner") || roles.includes("supervisor")) {
        apps.add("host");
    }
    if (roles.includes("guest") ||
        roles.includes("owner") ||
        roles.includes("supervisor") ||
        apps.size === 0) {
        apps.add("guest");
    }
    return ["admin", "support", "host", "guest"].filter((app) => apps.has(app));
}
function primaryAppForUser(authorizedApps) {
    if (authorizedApps.includes("admin"))
        return "admin";
    if (authorizedApps.includes("support"))
        return "support";
    if (authorizedApps.includes("host"))
        return "host";
    return "guest";
}
function defaultPathForApp(app) {
    switch (app) {
        case "admin":
            return "/admin";
        case "support":
            return "/admin/support";
        case "host":
            return "/host/dashboard";
        case "guest":
        default:
            return "/search";
    }
}
function sanitizeRelativePath(requested) {
    if (!requested ||
        typeof requested !== "string" ||
        !requested.startsWith("/") ||
        requested.startsWith("//") ||
        /[\\\u0000-\u001f]/.test(requested)) {
        return "";
    }
    try {
        const origin = "https://redirect.invalid";
        const parsed = new URL(requested, origin);
        if (parsed.origin !== origin)
            return "";
        return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    catch {
        return "";
    }
}
function appForRequestedPath(path) {
    if (!path)
        return null;
    if (path === "/admin/support" ||
        path.startsWith("/admin/support/") ||
        path.startsWith("/support")) {
        return "support";
    }
    if (path === "/admin" || path.startsWith("/admin/") || path.startsWith("/admin?")) {
        return "admin";
    }
    if ((path.startsWith("/host/") &&
        !path.startsWith("/host/onboarding") &&
        !path.startsWith("/host/pricing")) ||
        path.startsWith("/host?") ||
        path.startsWith("/supervisor/")) {
        return "host";
    }
    return null;
}
function resolveDestinationForUser(params) {
    const safePath = sanitizeRelativePath(params.requestedPath);
    const pathApp = appForRequestedPath(safePath);
    let targetApp = params.primaryApp;
    if (params.requestedApp && params.authorizedApps.includes(params.requestedApp)) {
        targetApp = params.requestedApp;
    }
    else if (pathApp && params.authorizedApps.includes(pathApp)) {
        targetApp = pathApp;
    }
    let finalPath = defaultPathForApp(targetApp);
    if (safePath) {
        const isPathMatchingApp = (targetApp === "admin" && (pathApp === "admin" || pathApp === "support")) ||
            (targetApp === "support" && pathApp === "support") ||
            (targetApp === "host" &&
                (pathApp === "host" ||
                    safePath.startsWith("/account/") ||
                    safePath.startsWith("/booking/") ||
                    safePath.startsWith("/booking-invoice"))) ||
            (targetApp === "guest" &&
                (pathApp === null ||
                    safePath.startsWith("/host/onboarding") ||
                    safePath.startsWith("/host/pricing")));
        if (isPathMatchingApp) {
            finalPath = safePath;
        }
    }
    const origin = params.appOrigins[targetApp];
    return {
        app: targetApp,
        origin,
        path: finalPath,
        url: `${origin}${finalPath}`,
    };
}
