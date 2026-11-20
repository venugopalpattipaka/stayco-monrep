"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminWorkspace = void 0;
exports.reportRange = reportRange;
exports.validTicketTransition = validTicketTransition;
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const zod_1 = require("zod");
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
    zod_1.z.object({ action: zod_1.z.literal("payouts") }),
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
exports.adminWorkspace = (0, https_1.onCall)({ region: "asia-south1", timeoutSeconds: 120 }, async (request) => {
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
    const role = String(user.customClaims?.role ?? "guest");
    if (![
        "super_admin",
        "operations_admin",
        "support_agent",
        "property_reviewer",
        "finance_admin",
        "content_manager",
        "analyst",
    ].includes(role) &&
        !/^custom_[a-z0-9_]{3,40}$/.test(role))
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
    async function bookingRow(doc) {
        const b = doc.data();
        const property = typeof b.propertyId === "string"
            ? (await db.doc(`properties/${b.propertyId}`).get()).data()
            : null;
        return {
            id: doc.id,
            ...serial(b),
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
        return {
            rows: await Promise.all(rows.docs.map(bookingRow)),
            next: rows.size === 50 ? rows.docs.at(-1).id : null,
        };
    }
    if (p.action === "payments") {
        const snapshot = await db.collection("payments").limit(200).get();
        const rows = await Promise.all(snapshot.docs.map(paymentRow));
        rows.sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
        return { rows, next: null };
    }
    if (p.action === "refunds") {
        const snapshot = await db.collection("unitRefunds").limit(200).get();
        const rows = await Promise.all(snapshot.docs.map(async (doc) => {
            const value = doc.data();
            const booking = typeof value.bookingId === "string"
                ? await db.doc(`bookings/${value.bookingId}`).get()
                : null;
            const bookingData = booking?.data() ?? {};
            return {
                id: doc.id,
                ...serial(value),
                bookingReference: bookingData.bookingReference ?? bookingData.reference ?? value.bookingId ?? doc.id,
                amountRupees: (Number(value.amount) || 0) / 100,
                bookingStatus: bookingData.status ?? "unknown",
            };
        }));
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
        const commissionSetting = (await db.doc("settings/commission").get()).data();
        const defaultCommissionPercent = Number(commissionSetting?.defaultCommissionPercent ?? 8);
        const snapshot = await db.collection("bookings").limit(500).get();
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
        const rows = await Promise.all(snapshot.docs.map(async (doc) => {
            const booking = doc.data();
            const [propertySnapshot, settlementSnapshot] = await Promise.all([
                typeof booking.propertyId === "string"
                    ? db.doc(`properties/${booking.propertyId}`).get()
                    : Promise.resolve(null),
                db.doc(`payoutSettlements/${doc.id}`).get(),
            ]);
            const property = propertySnapshot?.data() ?? null;
            const settlement = settlementSnapshot?.data() ?? {};
            const gross = Number(booking.totalAmount) || 0;
            // StayCo Policy: 0% booking commission for subscription-backed / trialing properties
            const isZeroCommission = booking.subscriptionCovered === true ||
                property?.subscriptionStatus === "active" ||
                property?.subscriptionStatus === "trialing" ||
                property?.commissionPercent === 0;
            const commissionPercent = isZeroCommission
                ? 0
                : Number(booking.commissionPercent ?? property?.commissionPercent ?? defaultCommissionPercent);
            const commission = Math.round((gross * commissionPercent) / 100);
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
                propertyName: property?.name ?? property?.title ?? "Property unavailable",
                ownerId: booking.ownerId ?? property?.ownerId ?? "Not recorded",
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
        }));
        rows.sort((a, b) => String(b.checkOut).localeCompare(String(a.checkOut)));
        return {
            rows,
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
        const assignees = [];
        let pageToken;
        do {
            const page = await (0, auth_1.getAuth)().listUsers(1000, pageToken);
            for (const staff of page.users) {
                if (!staff.disabled &&
                    ["super_admin", "operations_admin", "support_agent"].includes(String(staff.customClaims?.role)))
                    assignees.push({ id: staff.uid, name: staff.displayName || staff.email || staff.uid });
            }
            pageToken = page.pageToken;
        } while (pageToken);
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
    const started = Date.now();
    await db.doc("emailConfiguration/workflows").get();
    const firestoreMs = Date.now() - started;
    const queues = await Promise.all(["queued", "sending", "failed", "unknown", "accepted"].map(async (s) => [
        s,
        (await db.collection("emailOutbox").where("status", "==", s).count().get()).data().count,
    ]));
    const config = (await db.doc("emailConfiguration/workflows").get()).data();
    const jobs = await db.collection("systemJobHealth").get();
    return {
        checkedAt: new Date().toISOString(),
        firestoreMs,
        auth: "Current staff account verified",
        automaticEmails: config?.enabled === true,
        emailQueue: Object.fromEntries(queues),
        jobs: jobs.docs.map((d) => {
            const job = d.data();
            const age = Date.now() - (job.lastStartedAt?.toMillis() ?? 0);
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
