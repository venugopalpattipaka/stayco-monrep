"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listActiveStaffUsers = listActiveStaffUsers;
const rolePolicy_js_1 = require("./rolePolicy.js");
const DEFAULT_STAFF_ROLES = Array.from(rolePolicy_js_1.STAFF_ROLES);
/**
 * Queries Firestore `users` for active staff accounts without calling `getAuth().listUsers()`
 * across the entire consumer Guest directory. Scales cleanly with staff size rather than total users.
 */
async function listActiveStaffUsers(db, options) {
    const maxResults = Math.min(Math.max(options?.maxResults ?? 200, 1), 500);
    const targetRoles = options?.roles && options.roles.length > 0 ? Array.from(options.roles) : DEFAULT_STAFF_ROLES;
    const queries = [
        db.collection("users").where("accountCategory", "==", "staff").limit(maxResults).get(),
    ];
    // Firestore 'in' queries support up to 10 comparison values (or 30 in newer runtimes; slice to 10 for safety)
    for (let i = 0; i < targetRoles.length; i += 10) {
        const slice = targetRoles.slice(i, i + 10);
        queries.push(db.collection("users").where("role", "in", slice).limit(maxResults).get());
    }
    const snapshots = await Promise.all(queries);
    const byUid = new Map();
    for (const snap of snapshots) {
        for (const docSnap of snap.docs) {
            if (byUid.has(docSnap.id))
                continue;
            const data = docSnap.data();
            const status = String(data.status ?? "active").toLowerCase();
            if (status === "suspended" || status === "disabled")
                continue;
            const role = typeof data.role === "string" ? data.role.trim() : "";
            const roles = Array.isArray(data.roles)
                ? data.roles.map((r) => String(r ?? "").trim()).filter(Boolean)
                : role
                    ? [role]
                    : [];
            const effectiveRoles = roles.length ? roles : role ? [role] : [];
            const matchesRequested = !options?.roles ||
                options.roles.length === 0 ||
                effectiveRoles.some((r) => targetRoles.includes(r)) ||
                targetRoles.includes(role);
            if (!matchesRequested)
                continue;
            byUid.set(docSnap.id, {
                uid: docSnap.id,
                email: typeof data.email === "string" ? data.email.trim() : "",
                displayName: typeof data.displayName === "string" && data.displayName.trim()
                    ? data.displayName.trim()
                    : typeof data.email === "string"
                        ? data.email.trim()
                        : docSnap.id,
                role,
                roles: effectiveRoles,
                disabled: false,
            });
        }
    }
    return Array.from(byUid.values());
}
