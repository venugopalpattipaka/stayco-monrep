"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminWorkspace = void 0;
exports.reportRange = reportRange;
exports.validTicketTransition = validTicketTransition;
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const zod_1 = require("zod");
const staffDirectory_js_1 = require("./auth/staffDirectory.js");
const commission_js_1 = require("./domain/commission.js");
const id = zod_1.z
    .string()
    .min(1)
    .max(160)
    .refine((s) => !s.includes("/"));
const status = zod_1.z.enum([
    "open",
    "assigned",
    "in_progress",
    "waiting_requester",
    "resolved",
    "closed",
]);
const schema = zod_1.z.discriminatedUnion("action", [
    zod_1.z.object({ action: zod_1.z.literal("bookings"), after: id.optional() }),
    zod_1.z.object({ action: zod_1.z.literal("payments"), after: id.optional() }),
    zod_1.z.object({ action: zod_1.z.literal("refunds") }),
    zod_1.z.object({
        action: zod_1.z.literal("payouts"),
        after: id.optional(),
        pageSize: zod_1.z.number().int().min(10).max(500).optional(),
    }),
    zod_1.z.object({
        action: zod_1.z.literal("payout_settle"),
        id,
        payoutAmount: zod_1.z.number().nonnegative().max(100000000),
        settlementReference: zod_1.z.string().trim().min(2).max(160),
        note: zod_1.z.string().trim().max(2000).optional(),
    }),
    zod_1.z.object({ action: zod_1.z.literal("reconciliation") }),
    zod_1.z.object({ action: zod_1.z.literal("booking"), id }),
    zod_1.z.object({ action: zod_1.z.literal("booking_note"), id, note: zod_1.z.string().trim().min(3).max(2000) }),
    zod_1.z.object({ action: zod_1.z.literal("tickets") }),
    zod_1.z.object({ action: zod_1.z.literal("ticket"), id }),
    zod_1.z.object({
        action: zod_1.z.literal("ticket_create"),
        name: zod_1.z.string().trim().min(2).max(100),
        email: zod_1.z.string().email(),
        subject: zod_1.z.string().trim().min(3).max(160),
        message: zod_1.z.string().trim().min(10).max(4000),
    }),
    zod_1.z.object({
        action: zod_1.z.literal("ticket_update"),
        id,
        expectedVersion: zod_1.z.number().int().nonnegative(),
        status,
        priority: zod_1.z.enum(["low", "normal", "high", "urgent"]),
        assigneeId: zod_1.z.string().max(160),
        note: zod_1.z.string().trim().max(4000),
        publicReply: zod_1.z.string().trim().max(4000),
    }),
    zod_1.z.object({
        action: zod_1.z.literal("reports"),
        period: zod_1.z.enum(["daily", "monthly", "quarterly", "yearly"]),
        date: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }),
    zod_1.z.object({ action: zod_1.z.literal("audit"), after: id.optional() }),
    zod_1.z.object({ action: zod_1.z.literal("health") }),
    zod_1.z.object({
        action: zod_1.z.literal("approvers"),
        collection: zod_1.z.enum(["properties", "ownerApplications"]),
        ids: zod_1.z.array(id).max(50),
    }),
]);
const permissions = {
    operations_admin: [
        "bookings.read",
        "bookings.manage",
        "support.manage",
        "audit.read",
        "properties.review",
        "properties.read",
        "owners.read",
    ],
    support_agent: ["bookings.read", "support.manage"],
    property_reviewer: ["properties.review", "properties.read", "owners.read"],
    finance_admin: ["payments.read", "payouts.manage", "reports.export", "audit.read"],
    analyst: ["reports.export"],
};
function reportRange(period, date) {
    const [year, month, day] = date.split("-").map(Number);
    const parsed = new Date(`${date}T00:00:00Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date)
        throw new Error("Invalid date");
    const startMonth = period === "yearly" ? 0 : period === "quarterly" ? Math.floor((month - 1) / 3) * 3 : month - 1;
    const start = Date.UTC(year, startMonth, period === "daily" ? day : 1) - 19800000;
    const end = period === "daily"
        ? start + 86400000
        : Date.UTC(year, startMonth + (period === "yearly" ? 12 : period === "quarterly" ? 3 : 1), 1) - 19800000;
    return { start, end };
}
function validTicketTransition(before, after) {
    if (before === after)
        return true;
    const allowed = {
        open: ["assigned", "in_progress", "waiting_requester", "resolved"],
        assigned: ["open", "in_progress", "waiting_requester", "resolved"],
        in_progress: ["assigned", "waiting_requester", "resolved"],
        waiting_requester: ["in_progress", "resolved"],
        resolved: ["in_progress", "closed"],
        closed: ["open"],
        escalated: ["assigned", "in_progress", "resolved"],
    };
    return allowed[before]?.includes(after) ?? false;
}
function serial(value) {
    if (value instanceof firestore_1.Timestamp)
        return value.toDate().toISOString();
    if (Array.isArray(value))
        return value.map(serial);
    if (value && typeof value === "object")
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, serial(v)]));
    return value ?? null;
}
exports.adminWorkspace = (0, https_1.onCall)({
    region: "asia-south1",
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    timeoutSeconds: 120,
}, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in as staff.");
    const user = await (0, auth_1.getAuth)().getUser(request.auth.uid);
    if (user.disabled ||
        !Number.isFinite(Number(request.auth.token.auth_time)) ||
        Number(request.auth.token.auth_time) * 1000 <
            Date.parse(user.tokensValidAfterTime ?? "1970-01-01"))
        throw new https_1.HttpsError("permission-denied", "Your staff session is no longer active.");
    const input = schema.safeParse(request.data);
    if (!input.success)
        throw new https_1.HttpsError("invalid-argument", "Check the required fields.");
    const p = input.data;
    const db = (0, firestore_1.getFirestore)();
    const claimedRoles = Array.isArray(user.customClaims?.roles)
        ? user.customClaims.roles.map(String)
        : [];
    const staffRoleList = [
        "super_admin",
        "operations_admin",
        "support_agent",
        "property_reviewer",
        "finance_admin",
        "content_manager",
        "analyst",
    ];
    const role = claimedRoles.find((r) => staffRoleList.includes(r) || /^custom_[a-z0-9_]{3,40}$/.test(r)) ??
        String(user.customClaims?.role ?? "guest");
    if (!staffRoleList.includes(role) && !/^custom_[a-z0-9_]{3,40}$/.test(role))
        throw new https_1.HttpsError("permission-denied", "A staff account is required.");
    const configured = (await db.doc(`roleDefinitions/${role}`).get()).data()?.permissions;
    const can = (permission) => role === "super_admin" ||
        (Array.isArray(configured) ? configured : (permissions[role] ?? [])).includes(permission);
    const required = p.action.startsWith("ticket")
        ? "support.manage"
        : p.action === "reports"
            ? "reports.export"
            : ["payouts", "payout_settle"].includes(p.action)
                ? "payouts.manage"
                : ["payments", "refunds", "reconciliation"].includes(p.action)
                    ? "payments.read"
                    : p.action === "health"
                        ? "system.emergency_control"
                        : p.action === "audit"
                            ? "audit.read"
                            : p.action === "approvers"
                                ? p.collection === "ownerApplications"
                                    ? "owners.read"
                                    : "properties.read"
                                : p.action === "booking_note"
                                    ? "bookings.manage"
                                    : "bookings.read";
    if (!can(required))
        throw new https_1.HttpsError("permission-denied", "Your role does not permit this operation.");
    const actor = {
        actorId: user.uid,
        actorName: user.displayName || user.email || user.uid,
        actorEmail: user.email ?? "",
    };
    const audit = (action, targetType, targetId, summary) => ({
        ...actor,
        action,
        targetType,
        targetId,
        summary,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    async function person(uid) {
        if (typeof uid !== "string" || !uid)
            return { name: "Unknown", email: "" };
        const profile = await db.collection("users").doc(uid).get();
        return (0, auth_1.getAuth)()
            .getUser(uid)
            .then((u) => ({
            name: u.displayName || u.email || uid,
            email: u.email ?? "",
            guestRecordId: profile.get("guestRecordId") ?? null,
        }))
            .catch(() => ({ name: "Former account", email: "" }));
    }
    function cleanBookingRecord(raw) {
        const { requestFingerprint: _rf, cancellationPolicySnapshot: _cps, commissionPercent: _cp, commissionAmount: _ca, hostNetAmount: _hna, ...rest } = raw;
        return serial(rest);
    }
    async function bookingRow(doc) {
        const b = doc.data();
        const property = typeof b.propertyId === "string"
            ? (await db.doc(`properties/${b.propertyId}`).get()).data()
            : null;
        return {
            id: doc.id,
            ...cleanBookingRecord(b),
            reference: b.bookingReference || b.reference || doc.id,
            guests: b.guestCount ?? b.guests ?? 0,
            propertyName: property?.name || property?.title || "Property unavailable",
        };
    }
    async function paymentRow(doc) {
        const value = doc.data() ?? {};
        const booking = typeof value.bookingId === "string"
            ? await db.doc(`bookings/${value.bookingId}`).get()
            : null;
        const bookingData = booking?.data() ?? {};
        const amountRupees = Number(value.amountRupees ?? (Number(value.amount) || 0) / 100) || 0;
        return {
            id: doc.id,
            ...serial(value),
            bookingId: value.bookingId ?? doc.id,
            bookingReference: bookingData.bookingReference ?? bookingData.reference ?? value.bookingId ?? doc.id,
            amountRupees,
            currency: value.currency ?? "INR",
            paymentStatus: value.status ?? bookingData.paymentStatus ?? "unknown",
            bookingStatus: bookingData.status ?? "unknown",
        };
    }
    async function batchGetDocs(paths) {
        const unique = [...new Set(paths.filter(Boolean))];
        const map = new Map();
        if (!unique.length)
            return map;
        for (let i = 0; i < unique.length; i += 100) {
            const chunkRefs = unique.slice(i, i + 100).map((docPath) => db.doc(docPath));
            const snaps = typeof db.getAll === "function"
                ? await db.getAll(...chunkRefs)
                : await Promise.all(chunkRefs.map((ref) => ref.get()));
            snaps.forEach((snap) => map.set(snap.ref.path, snap));
        }
        return map;
    }
    async function batchGetAuthUsers(uids) {
        const unique = [...new Set(uids.filter(Boolean))];
        const map = new Map();
        if (!unique.length)
            return map;
        try {
            const auth = (0, auth_1.getAuth)();
            for (let i = 0; i < unique.length; i += 100) {
                const batch = unique.slice(i, i + 100).map((uid) => ({ uid }));
                const res = await auth.getUsers(batch);
                res.users.forEach((u) => {
                    map.set(u.uid, {
                        displayName: u.displayName || undefined,
                        email: u.email || undefined,
                        phoneNumber: u.phoneNumber || undefined,
                    });
                });
            }
        }
        catch {
            // Offline emulators or tests without Auth credentials fall back to Firestore profiles.
        }
        return map;
    }
    async function enrichFinanceDocs(docs, kind) {
        const bookingPaths = [];
        const settlementPaths = [];
        docs.forEach((doc) => {
            const value = doc.data() ?? {};
            const bId = typeof value.bookingId === "string" && value.bookingId ? value.bookingId : doc.id;
            bookingPaths.push(`bookings/${bId}`);
            settlementPaths.push(`payoutSettlements/${bId}`);
        });
        const [bookingMap, settlementMap] = await Promise.all([
            batchGetDocs(bookingPaths),
            batchGetDocs(settlementPaths),
        ]);
        const defaultCommissionPercent = 0;
        const propertyPaths = [];
        const userIds = [];
        bookingMap.forEach((snap) => {
            if (!snap.exists)
                return;
            const b = snap.data() ?? {};
            if (typeof b.propertyId === "string" && b.propertyId)
                propertyPaths.push(`properties/${b.propertyId}`);
            if (typeof b.ownerId === "string" && b.ownerId)
                userIds.push(b.ownerId);
            if (typeof b.guestId === "string" && b.guestId)
                userIds.push(b.guestId);
        });
        const propertyMap = await batchGetDocs(propertyPaths);
        propertyMap.forEach((snap) => {
            const propOwner = snap.data()?.ownerId;
            if (typeof propOwner === "string" && propOwner)
                userIds.push(propOwner);
        });
        docs.forEach((doc) => {
            const g = doc.data()?.guestId;
            if (typeof g === "string" && g)
                userIds.push(g);
        });
        const [userMap, authMap] = await Promise.all([
            batchGetDocs(userIds.map((uid) => `users/${uid}`)),
            batchGetAuthUsers(userIds),
        ]);
        return docs.map((doc) => {
            const value = doc.data() ?? {};
            const bookingId = typeof value.bookingId === "string" && value.bookingId ? value.bookingId : doc.id;
            const bookingData = bookingMap.get(`bookings/${bookingId}`)?.data() ?? {};
            const propertyId = typeof bookingData.propertyId === "string" && bookingData.propertyId
                ? bookingData.propertyId
                : null;
            const property = propertyId
                ? (propertyMap.get(`properties/${propertyId}`)?.data() ?? null)
                : null;
            const settlement = settlementMap.get(`payoutSettlements/${bookingId}`)?.data() ?? null;
            const ownerId = typeof bookingData.ownerId === "string" && bookingData.ownerId
                ? bookingData.ownerId
                : typeof property?.ownerId === "string" && property.ownerId
                    ? property.ownerId
                    : null;
            const guestId = typeof bookingData.guestId === "string" && bookingData.guestId
                ? bookingData.guestId
                : typeof value.guestId === "string" && value.guestId
                    ? value.guestId
                    : null;
            const ownerProfile = ownerId ? userMap.get(`users/${ownerId}`)?.data() : undefined;
            const ownerAuth = ownerId ? authMap.get(ownerId) : undefined;
            const guestProfile = guestId ? userMap.get(`users/${guestId}`)?.data() : undefined;
            const guestAuth = guestId ? authMap.get(guestId) : undefined;
            const guestDetails = bookingData.guestDetails && typeof bookingData.guestDetails === "object"
                ? bookingData.guestDetails
                : {};
            const ownerName = ownerProfile?.displayName ||
                ownerProfile?.fullName ||
                ownerProfile?.name ||
                property?.ownerName ||
                ownerAuth?.displayName ||
                ownerAuth?.email ||
                (ownerId ? `Host (${ownerId.slice(0, 6)})` : "Host unavailable");
            const ownerEmail = ownerProfile?.email || ownerAuth?.email || null;
            const ownerPhone = ownerProfile?.phone || ownerProfile?.phoneNumber || ownerAuth?.phoneNumber || null;
            const guestName = (typeof guestDetails.fullName === "string" && guestDetails.fullName) ||
                guestProfile?.displayName ||
                guestProfile?.fullName ||
                guestProfile?.name ||
                guestAuth?.displayName ||
                guestAuth?.email ||
                (guestId ? `Guest (${guestId.slice(0, 6)})` : "Guest unavailable");
            const guestEmail = (typeof guestDetails.email === "string" && guestDetails.email) ||
                guestProfile?.email ||
                guestAuth?.email ||
                null;
            const guestPhone = (typeof guestDetails.phone === "string" && guestDetails.phone) ||
                guestProfile?.phone ||
                guestProfile?.phoneNumber ||
                guestAuth?.phoneNumber ||
                null;
            const amountRupees = kind === "refund"
                ? (Number(value.amount) || 0) / 100
                : Number(value.amountRupees ?? (Number(value.amount) || 0) / 100) || 0;
            const { commissionPercent, commissionAmount, hostNetAmount } = (0, commission_js_1.calculateCommissionSplit)(amountRupees, (0, commission_js_1.resolveCommissionPercent)(bookingData.commissionPercent, property?.commissionPercent, defaultCommissionPercent));
            const quoteBreakdown = bookingData.quote &&
                typeof bookingData.quote === "object" &&
                bookingData.quote.breakdown &&
                typeof bookingData.quote.breakdown === "object"
                ? bookingData.quote.breakdown
                : {};
            const unitNamesList = Array.isArray(bookingData.unitSelections)
                ? bookingData.unitSelections
                    .map((u) => u?.unitName)
                    .filter(Boolean)
                : [];
            const unitName = bookingData.unitName ?? (unitNamesList.length ? unitNamesList.join(", ") : null);
            return {
                id: doc.id,
                ...serial(value),
                bookingId,
                bookingReference: bookingData.bookingReference ?? bookingData.reference ?? value.bookingId ?? doc.id,
                amountRupees,
                currency: value.currency ?? "INR",
                paymentStatus: value.status ?? bookingData.paymentStatus ?? "unknown",
                bookingStatus: bookingData.status ?? "unknown",
                propertyId,
                propertyName: property?.name || property?.title || bookingData.propertyName || "Property unavailable",
                propertyCity: [property?.city, property?.state].filter(Boolean).join(", ") || null,
                unitName,
                ownerId,
                ownerName,
                ownerEmail,
                ownerPhone,
                guestId,
                guestName,
                guestEmail,
                guestPhone,
                checkIn: bookingData.checkIn ?? null,
                checkOut: bookingData.checkOut ?? null,
                guests: bookingData.guestCount ?? bookingData.guests ?? null,
                bookingMode: bookingData.bookingMode ?? null,
                commissionPercent,
                commissionAmount,
                hostNetAmount,
                settlementStatus: settlement?.status ?? null,
                quoteBreakdown: {
                    baseSubtotal: Number(quoteBreakdown.baseSubtotal ?? bookingData.baseSubtotal ?? 0) || 0,
                    taxes: Number(quoteBreakdown.taxes ?? bookingData.taxes ?? bookingData.gstOutAmount ?? 0) ||
                        0,
                    serviceFee: Number(quoteBreakdown.serviceFee ?? bookingData.serviceFee ?? 0) || 0,
                    addOnsTotal: Number(bookingData.addOnsTotal ?? quoteBreakdown.addOnsTotal ?? 0) || 0,
                    discountAmount: Number(bookingData.discountAmount ?? quoteBreakdown.discountAmount ?? 0) || 0,
                },
                requiresReconciliation: Boolean(value.requiresReconciliation),
                lastError: typeof value.lastError === "string" ? value.lastError : null,
                verifiedBy: typeof value.verifiedBy === "string" ? value.verifiedBy : null,
            };
        });
    }
    if (p.action === "bookings") {
        let q = db
            .collection("bookings")
            .orderBy("createdAt", "desc")
            .orderBy("__name__", "desc")
            .limit(50);
        if (p.after) {
            const cursor = await db.doc(`bookings/${p.after}`).get();
            if (cursor.exists)
                q = q.startAfter(cursor);
        }
        const rows = await q.get();
        const propertyPaths = rows.docs
            .map((d) => {
            const propId = d.data()?.propertyId;
            return typeof propId === "string" && propId ? `properties/${propId}` : "";
        })
            .filter(Boolean);
        const propertyMap = await batchGetDocs(propertyPaths);
        return {
            rows: rows.docs.map((doc) => {
                const b = doc.data();
                const propSnap = typeof b.propertyId === "string" && b.propertyId
                    ? propertyMap.get(`properties/${b.propertyId}`)
                    : undefined;
                const property = propSnap?.data();
                return {
                    id: doc.id,
                    reference: b.bookingReference || b.reference || doc.id,
                    propertyId: b.propertyId ?? "",
                    propertyName: property?.name || property?.title || "Property unavailable",
                    checkIn: serial(b.checkIn),
                    checkOut: serial(b.checkOut),
                    guests: b.guestCount ?? b.guests ?? 0,
                    status: b.status ?? "unknown",
                    paymentStatus: b.paymentStatus ?? "unknown",
                    checkedIn: Boolean(b.checkedIn),
                    totalAmount: Number(b.totalAmount ?? 0) || 0,
                    createdAt: serial(b.createdAt),
                    updatedAt: serial(b.updatedAt),
                };
            }),
            next: rows.size === 50 ? rows.docs.at(-1).id : null,
        };
    }
    if (p.action === "payments") {
        const snapshot = await db.collection("payments").limit(200).get();
        const rows = await enrichFinanceDocs(snapshot.docs, "payment");
        rows.sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
        return { rows, next: null };
    }
    if (p.action === "refunds") {
        const snapshot = await db.collection("unitRefunds").limit(200).get();
        const rows = await enrichFinanceDocs(snapshot.docs, "refund");
        rows.sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
        return {
            rows,
            counts: rows.reduce((result, row) => {
                const key = String(row.status ?? "unknown");
                result[key] = (result[key] ?? 0) + 1;
                return result;
            }, {}),
        };
    }
    if (p.action === "payouts") {
        const defaultCommissionPercent = 0;
        const pageSize = p.pageSize ?? 200;
        let payoutsQuery = db
            .collection("bookings")
            .orderBy("createdAt", "desc")
            .limit(pageSize + 1);
        if (p.after) {
            const cursor = await db.doc(`bookings/${p.after}`).get();
            if (cursor.exists)
                payoutsQuery = payoutsQuery.startAfter(cursor);
        }
        const rawSnapshot = await payoutsQuery.get();
        const hasMore = rawSnapshot.docs.length > pageSize;
        const pageDocs = hasMore ? rawSnapshot.docs.slice(0, pageSize) : rawSnapshot.docs;
        const nextCursor = hasMore && pageDocs.length > 0 ? pageDocs[pageDocs.length - 1].id : null;
        const snapshot = { docs: pageDocs };
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
        const propPaths = [];
        const settlementPaths = [];
        const userIds = [];
        snapshot.docs.forEach((doc) => {
            const b = doc.data();
            settlementPaths.push(`payoutSettlements/${doc.id}`);
            if (typeof b.propertyId === "string" && b.propertyId)
                propPaths.push(`properties/${b.propertyId}`);
            if (typeof b.ownerId === "string" && b.ownerId)
                userIds.push(b.ownerId);
            if (typeof b.guestId === "string" && b.guestId)
                userIds.push(b.guestId);
        });
        const [propertyMap, settlementMap] = await Promise.all([
            batchGetDocs(propPaths),
            batchGetDocs(settlementPaths),
        ]);
        propertyMap.forEach((snap) => {
            const owner = snap.data()?.ownerId;
            if (typeof owner === "string" && owner)
                userIds.push(owner);
        });
        const [userMap, authMap] = await Promise.all([
            batchGetDocs(userIds.map((uid) => `users/${uid}`)),
            batchGetAuthUsers(userIds),
        ]);
        const rows = snapshot.docs.map((doc) => {
            const booking = doc.data();
            const propertyId = typeof booking.propertyId === "string" && booking.propertyId ? booking.propertyId : null;
            const property = propertyId
                ? (propertyMap.get(`properties/${propertyId}`)?.data() ?? null)
                : null;
            const settlement = settlementMap.get(`payoutSettlements/${doc.id}`)?.data() ?? {};
            const ownerId = typeof booking.ownerId === "string" && booking.ownerId
                ? booking.ownerId
                : typeof property?.ownerId === "string" && property.ownerId
                    ? property.ownerId
                    : null;
            const guestId = typeof booking.guestId === "string" && booking.guestId ? booking.guestId : null;
            const ownerProfile = ownerId ? userMap.get(`users/${ownerId}`)?.data() : undefined;
            const ownerAuth = ownerId ? authMap.get(ownerId) : undefined;
            const guestProfile = guestId ? userMap.get(`users/${guestId}`)?.data() : undefined;
            const guestAuth = guestId ? authMap.get(guestId) : undefined;
            const guestDetails = booking.guestDetails && typeof booking.guestDetails === "object"
                ? booking.guestDetails
                : {};
            const ownerName = ownerProfile?.displayName ||
                ownerProfile?.fullName ||
                ownerProfile?.name ||
                property?.ownerName ||
                ownerAuth?.displayName ||
                ownerAuth?.email ||
                (ownerId ? `Host (${ownerId.slice(0, 6)})` : "Host unavailable");
            const ownerEmail = ownerProfile?.email || ownerAuth?.email || null;
            const ownerPhone = ownerProfile?.phone || ownerProfile?.phoneNumber || ownerAuth?.phoneNumber || null;
            const guestName = (typeof guestDetails.fullName === "string" && guestDetails.fullName) ||
                guestProfile?.displayName ||
                guestProfile?.fullName ||
                guestProfile?.name ||
                guestAuth?.displayName ||
                guestAuth?.email ||
                (guestId ? `Guest (${guestId.slice(0, 6)})` : "Guest unavailable");
            const guestEmail = (typeof guestDetails.email === "string" && guestDetails.email) ||
                guestProfile?.email ||
                guestAuth?.email ||
                null;
            const guestPhone = (typeof guestDetails.phone === "string" && guestDetails.phone) ||
                guestProfile?.phone ||
                guestProfile?.phoneNumber ||
                guestAuth?.phoneNumber ||
                null;
            const unitNamesList = Array.isArray(booking.unitSelections)
                ? booking.unitSelections.map((u) => u?.unitName).filter(Boolean)
                : [];
            const unitName = booking.unitName ?? (unitNamesList.length ? unitNamesList.join(", ") : null);
            const split = (0, commission_js_1.calculateCommissionSplit)(booking.totalAmount, (0, commission_js_1.resolveCommissionPercent)(booking.commissionPercent, property?.commissionPercent, defaultCommissionPercent));
            const gross = split.gross;
            const commissionPercent = split.commissionPercent;
            const commission = split.commissionAmount;
            const quoteBreakdown = booking.quote &&
                typeof booking.quote === "object" &&
                booking.quote.breakdown &&
                typeof booking.quote.breakdown === "object"
                ? booking.quote.breakdown
                : {};
            const gstOut = Number(booking.gstOutAmount ?? quoteBreakdown.taxes ?? booking.taxes ?? 0) || 0;
            const gstIn = Number(booking.gstInAmount ?? 0) || 0;
            const held = ["refund_pending", "refunded", "cancelled", "cancelled_by_owner"].includes(String(booking.status)) || ["refunded", "partially_refunded"].includes(String(booking.paymentStatus));
            const paid = booking.paymentStatus === "paid";
            const checkedOut = typeof booking.checkOut === "string" && booking.checkOut <= today;
            const payoutStatus = held
                ? "held"
                : !paid
                    ? "not_collected"
                    : checkedOut
                        ? "eligible"
                        : "upcoming";
            return {
                id: doc.id,
                reference: booking.bookingReference ?? booking.reference ?? doc.id,
                propertyId,
                propertyName: property?.name ?? property?.title ?? "Property unavailable",
                propertyCity: [property?.city, property?.state].filter(Boolean).join(", ") || null,
                unitName,
                ownerId: ownerId ?? "Not recorded",
                ownerName,
                ownerEmail,
                ownerPhone,
                guestId,
                guestName,
                guestEmail,
                guestPhone,
                guests: booking.guestCount ?? booking.guests ?? null,
                checkIn: booking.checkIn ?? "Not recorded",
                checkOut: booking.checkOut ?? "Not recorded",
                bookingStatus: booking.status ?? "unknown",
                paymentStatus: booking.paymentStatus ?? "unknown",
                gross,
                commissionPercent,
                commission,
                net: Math.max(0, gross - commission),
                gstOut,
                gstIn,
                gstNet: Math.max(0, gstOut - gstIn),
                payoutStatus,
                settlementStatus: settlement.status ?? "unpaid",
                settlementReference: settlement.transferReference ?? "",
                settlementAmount: Number(settlement.amount ?? 0) || 0,
                settledAt: serial(settlement.paidAt ?? null),
                settledByName: settlement.paidByName ?? "",
                settlementNote: settlement.note ?? "",
            };
        });
        rows.sort((a, b) => String(b.checkOut).localeCompare(String(a.checkOut)));
        return {
            rows,
            next: nextCursor,
            defaultCommissionPercent,
            counts: rows.reduce((result, row) => {
                result[row.payoutStatus] = (result[row.payoutStatus] ?? 0) + 1;
                return result;
            }, {}),
            totals: rows.reduce((result, row) => {
                if (row.payoutStatus === "eligible") {
                    result.gross += row.gross;
                    result.commission += row.commission;
                    result.net += row.net;
                    result.gstOut += row.gstOut;
                    result.gstIn += row.gstIn;
                    result.gstNet += row.gstNet;
                }
                return result;
            }, { gross: 0, commission: 0, net: 0, gstOut: 0, gstIn: 0, gstNet: 0 }),
            note: "GST-out is derived from the booking quote. GST-in uses a recorded input-credit amount when present, otherwise zero. GST values are shown for reconciliation and do not trigger a bank transfer.",
        };
    }
    if (p.action === "payout_settle") {
        const bookingRef = db.doc(`bookings/${p.id}`);
        const bookingSnapshot = await bookingRef.get();
        if (!bookingSnapshot.exists)
            throw new https_1.HttpsError("not-found", "Booking not found.");
        const booking = bookingSnapshot.data() ?? {};
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
        const held = ["refund_pending", "refunded", "cancelled", "cancelled_by_owner"].includes(String(booking.status)) || ["refunded", "partially_refunded"].includes(String(booking.paymentStatus));
        const checkedOut = typeof booking.checkOut === "string" && booking.checkOut <= today;
        if (booking.paymentStatus !== "paid" || !checkedOut || held) {
            throw new https_1.HttpsError("failed-precondition", "Only eligible payouts can be settled.");
        }
        const settlementRef = db.doc(`payoutSettlements/${p.id}`);
        const auditRef = db.collection("auditLogs").doc();
        const settlement = {
            bookingId: p.id,
            status: "paid",
            amount: p.payoutAmount,
            transferReference: p.settlementReference,
            note: p.note ?? "",
            paidBy: user.uid,
            paidByName: user.displayName || user.email || user.uid,
            paidAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        };
        const auditEntry = audit("payout_settled", "payout", p.id, {
            amount: p.payoutAmount,
            transferReference: p.settlementReference,
            note: p.note ?? "",
        });
        await db.runTransaction(async (transaction) => {
            transaction.set(settlementRef, settlement, { merge: true });
            transaction.set(auditRef, auditEntry);
        });
        return { ok: true, settlementStatus: "paid" };
    }
    if (p.action === "reconciliation") {
        const payments = await db.collection("payments").limit(500).get();
        const rows = await Promise.all(payments.docs.map(paymentRow));
        const summary = rows.reduce((result, payment) => {
            const status = String(payment.paymentStatus);
            result.counts[status] = (result.counts[status] ?? 0) + 1;
            if (status === "paid")
                result.paidRupees += payment.amountRupees;
            if (!payment.razorpayOrderId || (status === "paid" && !payment.razorpayPaymentId))
                result.exceptions += 1;
            return result;
        }, { counts: {}, paidRupees: 0, exceptions: 0 });
        return {
            ...summary,
            paymentCount: rows.length,
            checkedAt: new Date().toISOString(),
            provider: "Razorpay",
            note: "This view compares recorded StayCo payment state and references. Provider settlement matching still requires the Razorpay settlement export.",
        };
    }
    if (p.action === "booking") {
        const booking = await db.doc(`bookings/${p.id}`).get();
        if (!booking.exists)
            throw new https_1.HttpsError("not-found", "Booking not found.");
        const b = booking.data();
        const events = await db
            .collection("bookingEvents")
            .where("bookingId", "==", p.id)
            .limit(200)
            .get();
        const payment = can("payments.read") ? await db.doc(`payments/${p.id}`).get() : null;
        const notes = await db
            .collection("adminBookingNotes")
            .where("bookingId", "==", p.id)
            .limit(100)
            .get();
        return {
            booking: await bookingRow(booking),
            guest: await person(b.guestId),
            host: await person(b.ownerId),
            payment: serial(payment?.data()),
            canNote: can("bookings.manage"),
            events: events.docs.map((d) => ({ id: d.id, ...serial(d.data()) })),
            notes: notes.docs.map((d) => ({ id: d.id, ...serial(d.data()) })),
        };
    }
    if (p.action === "booking_note") {
        if (!(await db.doc(`bookings/${p.id}`).get()).exists)
            throw new https_1.HttpsError("not-found", "Booking not found.");
        const batch = db.batch();
        batch.set(db.collection("adminBookingNotes").doc(), {
            bookingId: p.id,
            note: p.note,
            ...actor,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
        batch.set(db.collection("auditLogs").doc(), audit("booking_note_added", "booking", p.id, { note: p.note }));
        await batch.commit();
        return { success: true };
    }
    if (p.action === "tickets") {
        const rows = await db
            .collection("supportCases")
            .orderBy("updatedAt", "desc")
            .limit(100)
            .get();
        return { rows: rows.docs.map((d) => ({ id: d.id, ...serial(d.data()) })) };
    }
    if (p.action === "ticket") {
        const item = await db.doc(`supportCases/${p.id}`).get();
        if (!item.exists)
            throw new https_1.HttpsError("not-found", "Ticket not found.");
        const history = await item.ref
            .collection("history")
            .orderBy("createdAt", "desc")
            .limit(100)
            .get();
        const staffMembers = await (0, staffDirectory_js_1.listActiveStaffUsers)(db, {
            roles: ["super_admin", "operations_admin", "support_agent"],
        });
        const assignees = staffMembers.map((staff) => ({
            id: staff.uid,
            name: staff.displayName || staff.email || staff.uid,
        }));
        return {
            ticket: { id: item.id, ...serial(item.data()) },
            assignees,
            history: history.docs.map((d) => ({ id: d.id, ...serial(d.data()) })),
        };
    }
    if (p.action === "ticket_create") {
        const ref = db.collection("supportCases").doc();
        const batch = db.batch();
        batch.set(ref, {
            name: p.name,
            email: p.email,
            subject: p.subject,
            message: p.message,
            category: "other",
            source: "admin",
            status: "open",
            priority: "normal",
            version: 1,
            updatedBy: user.uid,
            publicReply: "Your support ticket has been created. Our team will review your request.",
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        batch.set(db.collection("auditLogs").doc(), audit("support_created", "support", ref.id, { subject: p.subject }));
        await batch.commit();
        return { id: ref.id };
    }
    if (p.action === "ticket_update") {
        if (p.assigneeId) {
            const assignee = await (0, auth_1.getAuth)()
                .getUser(p.assigneeId)
                .catch(() => null);
            if (!assignee ||
                assignee.disabled ||
                !["super_admin", "operations_admin", "support_agent"].includes(String(assignee.customClaims?.role)))
                throw new https_1.HttpsError("invalid-argument", "Assign an active support staff UID.");
        }
        await db.runTransaction(async (tx) => {
            const ref = db.doc(`supportCases/${p.id}`);
            const snap = await tx.get(ref);
            if (!snap.exists)
                throw new https_1.HttpsError("not-found", "Ticket not found.");
            const old = snap.data();
            if ((old.version ?? 0) !== p.expectedVersion)
                throw new https_1.HttpsError("aborted", "This ticket changed. Reload before updating.");
            if (!validTicketTransition(old.status, p.status))
                throw new https_1.HttpsError("failed-precondition", "This status transition is not allowed.");
            if (p.status === "resolved" && old.status !== "resolved" && !p.publicReply)
                throw new https_1.HttpsError("invalid-argument", "Provide a resolution message for the requester.");
            const after = {
                status: p.status,
                priority: p.priority,
                assigneeId: p.assigneeId,
                version: p.expectedVersion + 1,
                updatedBy: user.uid,
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
                ...(p.publicReply ? { publicReply: p.publicReply } : {}),
                ...(p.status === "resolved"
                    ? {
                        resolvedAt: firestore_1.FieldValue.serverTimestamp(),
                        resolution: p.publicReply || old.resolution || "",
                    }
                    : {}),
            };
            tx.update(ref, after);
            tx.set(ref.collection("history").doc(), {
                ...actor,
                beforeStatus: old.status,
                afterStatus: p.status,
                priority: p.priority,
                assigneeId: p.assigneeId,
                note: p.note,
                publicReply: p.publicReply,
                createdAt: firestore_1.FieldValue.serverTimestamp(),
            });
            tx.set(db.collection("auditLogs").doc(), audit("support_updated", "support", p.id, {
                beforeStatus: old.status,
                afterStatus: p.status,
                priority: p.priority,
                assigneeId: p.assigneeId,
                note: p.note,
            }));
        });
        return { success: true };
    }
    if (p.action === "audit") {
        let q = db
            .collection("auditLogs")
            .orderBy("createdAt", "desc")
            .orderBy("__name__", "desc")
            .limit(50);
        if (p.after) {
            const cursor = await db.doc(`auditLogs/${p.after}`).get();
            if (cursor.exists)
                q = q.startAfter(cursor);
        }
        const rows = await q.get();
        return {
            rows: await Promise.all(rows.docs.map(async (d) => ({
                id: d.id,
                ...serial(d.data()),
                actorName: d.data().actorName || (await person(d.data().actorId)).name,
            }))),
            next: rows.size === 50 ? rows.docs.at(-1).id : null,
        };
    }
    if (p.action === "approvers") {
        const rows = await Promise.all(p.ids.map(async (key) => {
            const item = (await db.collection(p.collection).doc(key).get()).data();
            const uid = item?.approvedBy || (item?.status === "approved" ? item.reviewedBy : null);
            return [key, item?.approvedByName || (uid ? (await person(uid)).name : "Not recorded")];
        }));
        return Object.fromEntries(rows);
    }
    if (p.action === "reports") {
        let range;
        try {
            range = reportRange(p.period, p.date);
        }
        catch {
            throw new https_1.HttpsError("invalid-argument", "Choose a valid date.");
        }
        const counts = {};
        let bookingValue = 0, collected = 0, paidCount = 0, bookings = 0;
        for (const source of ["bookings", "payments"]) {
            let cursor;
            do {
                let q = db
                    .collection(source)
                    .where("createdAt", ">=", firestore_1.Timestamp.fromMillis(range.start))
                    .where("createdAt", "<", firestore_1.Timestamp.fromMillis(range.end))
                    .orderBy("createdAt")
                    .orderBy("__name__")
                    .limit(500);
                if (cursor)
                    q = q.startAfter(cursor);
                const page = await q.get();
                for (const row of page.docs) {
                    const data = row.data();
                    if (source === "bookings") {
                        bookings++;
                        counts[data.status] = (counts[data.status] ?? 0) + 1;
                        bookingValue += Number(data.totalAmount) || 0;
                    }
                    else if (data.status === "paid") {
                        paidCount++;
                        collected += Number(data.amountRupees ?? data.amount / 100) || 0;
                    }
                }
                cursor = page.size === 500 ? page.docs.at(-1) : undefined;
            } while (cursor);
        }
        return {
            period: p.period,
            start: new Date(range.start).toISOString(),
            end: new Date(range.end).toISOString(),
            bookings,
            bookingValue,
            collected,
            paidCount,
            counts,
            basis: "Records created in this India-time period, grouped by their current status. Collected payments exclude refunded records. Payout and occupancy ledgers are not configured.",
        };
    }
    const toEpochMs = (raw) => {
        if (!raw)
            return 0;
        if (typeof raw === "number" && Number.isFinite(raw))
            return raw;
        if (typeof raw === "string") {
            const parsed = Date.parse(raw);
            return Number.isFinite(parsed) ? parsed : 0;
        }
        if (typeof raw === "object") {
            const obj = raw;
            if (typeof obj.toMillis === "function")
                return obj.toMillis();
            if (typeof obj._seconds === "number")
                return obj._seconds * 1000;
            if (typeof obj.seconds === "number")
                return obj.seconds * 1000;
        }
        return 0;
    };
    const started = Date.now();
    const configSnap = await db
        .doc("emailConfiguration/workflows")
        .get()
        .catch(() => null);
    const firestoreMs = Date.now() - started;
    const [queues, notificationOutboxCounts, unitRefundsPendingCount, jobsSnap] = await Promise.all([
        Promise.all(["queued", "sending", "failed", "unknown", "accepted"].map(async (s) => [
            s,
            await db
                .collection("emailOutbox")
                .where("status", "==", s)
                .count()
                .get()
                .then((r) => r.data().count)
                .catch(() => 0),
        ])),
        Promise.all(["PENDING", "RETRY_PENDING", "FAILED"].map(async (s) => [
            s,
            await db
                .collection("notificationOutbox")
                .where("status", "==", s)
                .count()
                .get()
                .then((r) => r.data().count)
                .catch(() => 0),
        ])),
        db
            .collection("unitRefunds")
            .where("status", "in", ["pending", "submitted"])
            .count()
            .get()
            .then((res) => res.data().count)
            .catch(() => 0),
        db
            .collection("systemJobHealth")
            .get()
            .catch(() => null),
    ]);
    const config = configSnap?.data();
    const jobDocs = jobsSnap?.docs ?? [];
    return {
        checkedAt: new Date().toISOString(),
        firestoreMs,
        auth: "Current staff account verified",
        automaticEmails: config?.enabled === true,
        emailQueue: Object.fromEntries(queues),
        notificationOutbox: Object.fromEntries(notificationOutboxCounts),
        unitRefundsPending: unitRefundsPendingCount,
        jobs: jobDocs.map((d) => {
            const job = d.data();
            const age = Date.now() - toEpochMs(job.lastStartedAt);
            const overdue = age > (d.id === "scheduleStayEmails" ? 90 : 20) * 60000;
            return {
                name: d.id,
                ...serial(job),
                observation: overdue
                    ? "Heartbeat overdue: inspect scheduler and function logs"
                    : job.status === "running" && age > 10 * 60000
                        ? "Run did not record completion: inspect function logs"
                        : "Recent heartbeat; email acceptance is reported separately",
            };
        }),
        externalStatus: "Brevo acceptance is recorded in email activity. Provider uptime, inbox delivery and payment-provider availability are not actively probed.",
    };
});
