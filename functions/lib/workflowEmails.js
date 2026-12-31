"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.manageEmailTemplates = exports.deliverWorkflowEmails = exports.scheduleStayEmails = exports.queuePaymentEmails = exports.queueBookingEmails = exports.queueWelcomeEmails = exports.queueAdminSupportEmails = exports.queueAdminHostEmails = exports.notifyPendingPropertyChanges = exports.queueAdminPropertyEmails = void 0;
exports.adminCanReceive = adminCanReceive;
exports.adminAlertType = adminAlertType;
exports.shouldNotifyRequester = shouldNotifyRequester;
exports.bookingEmailTypes = bookingEmailTypes;
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const firestore_2 = require("firebase-functions/firestore");
const staffDirectory_js_1 = require("./auth/staffDirectory.js");
const notifications_js_1 = require("./notifications.js");
const index_js_1 = require("./notifications/index.js");
const scheduler_1 = require("firebase-functions/scheduler");
const https_1 = require("firebase-functions/https");
const params_1 = require("firebase-functions/params");
const node_crypto_1 = require("node:crypto");
const zod_1 = require("zod");
const environmentSafety_js_1 = require("./environmentSafety.js");
const email_js_1 = require("./email.js");
const mailTemplates_js_1 = require("./mailTemplates.js");
const region = "asia-south1";
const key = (0, params_1.defineSecret)("BREVO_API_KEY");
const configRef = () => (0, firestore_1.getFirestore)().doc("emailConfiguration/workflows");
function adminCanReceive(type, role, disabled) {
    if (disabled)
        return false;
    if (role === "super_admin")
        return true;
    return (role === "operations_admin" && !["admin_payment_failed", "admin_refund_request"].includes(type));
}
function adminAlertType(collection, before, after) {
    if (before === after)
        return null;
    if (collection === "properties" && after === "submitted")
        return "admin_property_submission";
    if (collection === "ownerApplications" && after === "pending")
        return "admin_host_application";
    if (collection === "supportCases" && after === "open")
        return "admin_support_query";
    if (collection === "bookings") {
        if (after === "payment_failed")
            return "admin_payment_failed";
        if (after === "refund_pending")
            return "admin_refund_request";
        if (["cancelled", "expired", "owner_rejected"].includes(after))
            return "admin_booking_issue";
    }
    return null;
}
async function queueAdminAlert(source, id, eventId, before, after, time) {
    const type = adminAlertType(source, before?.status, String(after.status ?? ""));
    if (!type || !(await active(time)))
        return;
    const staffMembers = await (0, staffDirectory_js_1.listActiveStaffUsers)((0, firestore_1.getFirestore)());
    for (const user of staffMembers) {
        const canReceive = user.roles.some((r) => adminCanReceive(type, r, user.disabled)) ||
            adminCanReceive(type, user.role, user.disabled);
        if (user.email && canReceive) {
            await enqueue(type, user.uid, eventId, source === "bookings" ? id : "", {
                source,
                recordId: id,
                expectedStatus: after.status,
            });
        }
    }
}
exports.queueAdminPropertyEmails = (0, firestore_2.onDocumentWritten)({ document: "properties/{id}", region, retry: true }, async (event) => {
    if (event.data?.after.exists)
        await queueAdminAlert("properties", event.params.id, event.id, event.data.before.data(), event.data.after.data(), event.time);
});
exports.notifyPendingPropertyChanges = (0, firestore_2.onDocumentWritten)({ document: "properties/{id}", region, retry: true }, async (event) => {
    if (!event.data?.after.exists)
        return;
    const before = event.data.before.data();
    const after = event.data.after.data();
    const isNewSubmission = (after.approvalStatus === "pending" || (!after.approvalStatus && after.status === "pending")) &&
        before?.approvalStatus !== "pending" &&
        before?.status !== "pending";
    const isPendingChange = after.pendingChangeStatus === "submitted" && before?.pendingChangeStatus !== "submitted";
    if (!isNewSubmission && !isPendingChange)
        return;
    const propertyName = String(after.name ?? after.title ?? "A property");
    const staffMembers = await (0, staffDirectory_js_1.listActiveStaffUsers)((0, firestore_1.getFirestore)());
    for (const user of staffMembers) {
        const canReview = user.roles.some((role) => ["super_admin", "operations_admin", "property_reviewer", "content_manager"].includes(role) || role.startsWith("custom_"));
        if (!user.disabled && canReview) {
            await notifyIndividualPropertyChange(user.uid, propertyName, event.params.id, isNewSubmission ? "new_submission" : "pending_changes");
        }
    }
});
async function notifyIndividualPropertyChange(uid, propertyName, propertyId, kind = "pending_changes") {
    const isNew = kind === "new_submission";
    await (0, firestore_1.getFirestore)()
        .collection("notifications")
        .doc(`${isNew ? "property_submission" : "property_changes"}_${propertyId}_${uid}`)
        .set({
        userId: uid,
        title: isNew ? "New property submitted for review" : "Property changes need review",
        body: isNew
            ? `${propertyName} has been submitted for admin approval.`
            : `${propertyName} has submitted changes for admin approval.`,
        propertyId,
        status: "unread",
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
}
exports.queueAdminHostEmails = (0, firestore_2.onDocumentWritten)({ document: "ownerApplications/{id}", region, retry: true }, async (event) => {
    if (event.data?.after.exists)
        await queueAdminAlert("ownerApplications", event.params.id, event.id, event.data.before.data(), event.data.after.data(), event.time);
});
exports.queueAdminSupportEmails = (0, firestore_2.onDocumentWritten)({ document: "supportCases/{id}", region, retry: true }, async (event) => {
    if (!event.data?.after.exists)
        return;
    const before = event.data.before.data(), after = event.data.after.data();
    await queueAdminAlert("supportCases", event.params.id, event.id, before, after, event.time);
    if (shouldNotifyRequester(before, after) && (await active(event.time))) {
        await enqueue("support_update", `support:${event.params.id}`, event.id, "", {
            recordId: event.params.id,
            status: after.status,
            message: after.publicReply && before?.publicReply !== after.publicReply
                ? after.publicReply
                : "Your ticket status has been updated.",
        });
    }
});
function shouldNotifyRequester(before, after) {
    return Boolean(after.updatedBy &&
        after.email &&
        (before?.status !== after.status ||
            (after.publicReply && before?.publicReply !== after.publicReply)));
}
function bookingEmailTypes(before, after) {
    if (before === after)
        return [];
    if (after === "requested")
        return ["booking_request", "booking_pending"];
    if (["payment_pending", "payment_processing"].includes(after))
        return ["booking_pending", "payment_pending"];
    if (after === "confirmed")
        return ["booking_confirmed"];
    if (["cancelled", "owner_rejected", "expired"].includes(after))
        return ["booking_cancelled"];
    return [];
}
async function active(eventTime) {
    if ((0, environmentSafety_js_1.emailDeliveryBlocked)())
        return false;
    const config = (await configRef().get()).data();
    return config?.enabled === true && Date.parse(eventTime) >= Number(config.enabledSinceMs);
}
async function enqueue(type, uid, unique, bookingId = "", data = {}) {
    if (!uid)
        return;
    const id = (0, node_crypto_1.createHash)("sha256").update(`${type}:${uid}:${unique}`).digest("hex");
    const ref = (0, firestore_1.getFirestore)().doc(`emailOutbox/${id}`);
    await (0, firestore_1.getFirestore)().runTransaction(async (tx) => {
        if ((await tx.get(ref)).exists)
            return;
        tx.create(ref, {
            type,
            uid,
            bookingId,
            data,
            status: "queued",
            attempts: 0,
            nextAttemptMs: 0,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
    });
}
exports.queueWelcomeEmails = (0, firestore_2.onDocumentWritten)({ document: "users/{uid}", region, retry: true }, async (event) => {
    if (!event.data?.after.exists || !(await active(event.time)))
        return;
    const before = event.data.before.data();
    // Auth claims, not editable profile fields, decide whether this is a Host.
    const account = await (0, auth_1.getAuth)().getUser(event.params.uid);
    const role = String(account.customClaims?.role ?? "guest");
    if (account.disabled || !["guest", "owner"].includes(role))
        return;
    if (!before)
        await enqueue("welcome_guest", account.uid, "welcome");
    if (role === "owner" && (!before || before.role !== "owner"))
        await enqueue("welcome_host", account.uid, "welcome");
});
exports.queueBookingEmails = (0, firestore_2.onDocumentWritten)({ document: "bookings/{id}", region, retry: true, secrets: index_js_1.allNotificationSecrets }, async (event) => {
    if (!event.data?.after.exists)
        return;
    // In-app delivery is independent of the email switch and rechecks current booking state.
    if (event.data.after.get("inventoryVersion") === 2)
        await (0, notifications_js_1.notifyIndividualConfirmation)((0, firestore_1.getFirestore)(), event.params.id);
    const before = event.data.before?.data();
    const booking = event.data.after.data();
    // Multi-channel notifications: Email, WhatsApp, and SMS triggered when booking is authoritatively confirmed & paid
    if ((before?.status !== "confirmed" || before?.paymentStatus !== "paid") &&
        booking.status === "confirmed" &&
        booking.paymentStatus === "paid") {
        await (0, index_js_1.enqueueBookingNotifications)((0, firestore_1.getFirestore)(), event.params.id, event.id, true, "booking_confirmed");
    }
    // Multi-channel cancellation notifications: Email & WhatsApp triggered when booking transitions to cancelled
    const isCancelledStatus = [
        "cancelled",
        "refund_pending",
        "cancelled_by_guest",
        "cancelled_by_owner",
    ].includes(booking.status);
    const wasCancelledStatus = [
        "cancelled",
        "refund_pending",
        "cancelled_by_guest",
        "cancelled_by_owner",
    ].includes(before?.status ?? "");
    if (isCancelledStatus && !wasCancelledStatus) {
        await (0, index_js_1.enqueueBookingCancellationNotifications)((0, firestore_1.getFirestore)(), event.params.id, event.id);
    }
    // Multi-channel pending notifications: intentionally disabled to avoid sending unneeded/confusing pending messages
    // (Confirmed bookings will still receive confirmation notifications once payment completes)
    // Multi-channel failed notifications: Email & WhatsApp triggered on payment failure
    const isFailedStatus = ["payment_failed"].includes(booking.status) || booking.paymentStatus === "failed";
    const wasFailedStatus = ["payment_failed"].includes(before?.status ?? "") || before?.paymentStatus === "failed";
    if (isFailedStatus && !wasFailedStatus) {
        await (0, index_js_1.enqueuePaymentFailedNotifications)((0, firestore_1.getFirestore)(), event.params.id, event.id);
    }
    if (!(await active(event.time)))
        return;
    await queueAdminAlert("bookings", event.params.id, event.id, before, booking, event.time);
    for (const type of bookingEmailTypes(before?.status, booking.status)) {
        if (type === "booking_pending" || type === "payment_pending")
            continue;
        const recipients = type === "booking_request"
            ? [booking.ownerId]
            : type === "booking_confirmed" || type === "booking_cancelled"
                ? [booking.guestId, booking.ownerId]
                : [booking.guestId];
        for (const uid of new Set(recipients))
            if (typeof uid === "string")
                await enqueue(type, uid, event.params.id, event.params.id, {
                    expectedStatus: booking.status,
                });
    }
});
exports.queuePaymentEmails = (0, firestore_2.onDocumentWritten)({ document: "payments/{id}", region, retry: true }, async (event) => {
    if (!event.data?.after.exists || !(await active(event.time)))
        return;
    const payment = event.data.after.data();
    if (payment.status === "paid" && event.data.before.data()?.status !== "paid")
        await enqueue("payment_success", String(payment.guestId ?? ""), event.params.id, String(payment.bookingId ?? event.params.id));
});
exports.scheduleStayEmails = (0, scheduler_1.onSchedule)({ schedule: "every 60 minutes", timeZone: "Asia/Kolkata", region }, async () => {
    const health = (0, firestore_1.getFirestore)().doc("systemJobHealth/scheduleStayEmails");
    const enabled = !(0, environmentSafety_js_1.emailDeliveryBlocked)() && (await configRef().get()).data()?.enabled === true;
    await health.set({ lastStartedAt: firestore_1.FieldValue.serverTimestamp(), status: enabled ? "running" : "paused" }, { merge: true });
    if (!enabled)
        return;
    const date = (offset) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + offset * 86400000));
    for (const [field, day, type] of [
        ["checkIn", date(1), "booking_reminder"],
        ["checkOut", date(-1), "review_request"],
    ]) {
        let cursor;
        do {
            let query = (0, firestore_1.getFirestore)()
                .collection("bookings")
                .where(field, "==", day)
                .orderBy("__name__")
                .limit(200);
            if (cursor)
                query = query.startAfter(cursor);
            const rows = await query.get();
            for (const row of rows.docs) {
                const b = row.data();
                if (!["confirmed", "completed"].includes(b.status))
                    continue;
                if (type === "review_request") {
                    const reviews = await (0, firestore_1.getFirestore)()
                        .collection("reviews")
                        .where("bookingId", "==", row.id)
                        .limit(1)
                        .get();
                    if (!reviews.empty)
                        continue;
                }
                await enqueue(type, b.guestId, `${row.id}:${day}`, row.id);
            }
            cursor = rows.size === 200 ? rows.docs.at(-1) : undefined;
        } while (cursor);
    }
    await health.set({ lastCompletedAt: firestore_1.FieldValue.serverTimestamp(), status: "completed" }, { merge: true });
});
async function templateFor(type) {
    const saved = (await (0, firestore_1.getFirestore)().doc(`emailTemplates/${type}`).get()).data();
    return saved ? mailTemplates_js_1.templateSchema.parse(saved.template) : mailTemplates_js_1.defaults[type];
}
exports.deliverWorkflowEmails = (0, scheduler_1.onSchedule)({
    schedule: "every 5 minutes",
    region,
    secrets: (0, environmentSafety_js_1.emailDeliveryBlocked)() ? [] : [key],
    timeoutSeconds: 540,
    maxInstances: 1,
}, async () => {
    const health = (0, firestore_1.getFirestore)().doc("systemJobHealth/deliverWorkflowEmails");
    const enabled = !(0, environmentSafety_js_1.emailDeliveryBlocked)() && (await configRef().get()).data()?.enabled === true;
    await health.set({ lastStartedAt: firestore_1.FieldValue.serverTimestamp(), status: enabled ? "running" : "paused" }, { merge: true });
    if (!enabled)
        return;
    const db = (0, firestore_1.getFirestore)();
    const rows = await db.collection("emailOutbox").where("status", "==", "queued").limit(50).get();
    for (const row of rows.docs) {
        const config = (await configRef().get()).data();
        if (!config?.enabled)
            break;
        if ((row.data().createdAt?.toMillis() ?? 0) < config.enabledSinceMs) {
            await row.ref.update({
                status: "skipped",
                reason: "Queued before current delivery activation",
            });
            continue;
        }
        const claimed = await db.runTransaction(async (tx) => {
            const current = (await tx.get(row.ref)).data();
            if (!current || current.status !== "queued" || current.nextAttemptMs > Date.now())
                return null;
            tx.update(row.ref, {
                status: "sending",
                attempts: current.attempts + 1,
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            });
            return current;
        });
        if (!claimed)
            continue;
        let sending = false;
        try {
            const support = claimed.type === "support_update"
                ? (await db.collection("supportCases").doc(claimed.data.recordId).get()).data()
                : null;
            if (claimed.type === "support_update" && !support) {
                await row.ref.update({ status: "skipped", reason: "Support ticket no longer available" });
                continue;
            }
            const user = support
                ? {
                    uid: claimed.uid,
                    email: support.email,
                    displayName: support.name,
                    disabled: false,
                    customClaims: {},
                }
                : await (0, auth_1.getAuth)().getUser(claimed.uid);
            const template = await templateFor(claimed.type);
            if (user.disabled || !user.email || !template.enabled) {
                await row.ref.update({
                    status: "skipped",
                    reason: "Account unavailable or template disabled",
                });
                continue;
            }
            let b = {}, property = {}, payment = {}, adminRecord = {};
            const isAdminMessage = String(claimed.type).startsWith("admin_");
            if (isAdminMessage) {
                if (!adminCanReceive(claimed.type, user.customClaims?.role, user.disabled)) {
                    await row.ref.update({ status: "skipped", reason: "Admin access no longer available" });
                    continue;
                }
                if (!["properties", "ownerApplications", "bookings", "supportCases"].includes(claimed.data?.source))
                    throw new Error("Invalid source");
                adminRecord =
                    (await db.collection(claimed.data.source).doc(claimed.data.recordId).get()).data() ??
                        {};
                if (adminRecord.status !== claimed.data.expectedStatus) {
                    await row.ref.update({
                        status: "skipped",
                        reason: "Administrative issue already changed status",
                    });
                    continue;
                }
            }
            if (claimed.bookingId) {
                b = (await db.doc(`bookings/${claimed.bookingId}`).get()).data() ?? {};
                if (!b.propertyId)
                    throw new Error("Booking missing");
                property = (await db.doc(`properties/${b.propertyId}`).get()).data() ?? {};
                payment = (await db.doc(`payments/${claimed.bookingId}`).get()).data() ?? {};
                const type = claimed.type;
                const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
                const stale = (type === "payment_success" && payment.status !== "paid") ||
                    (type === "booking_reminder" && (b.checkIn <= today || b.status !== "confirmed")) ||
                    (["booking_confirmed", "booking_reminder", "review_request"].includes(type) &&
                        !["confirmed", "completed"].includes(b.status)) ||
                    (type === "booking_request" && b.status !== "requested") ||
                    (["booking_pending", "payment_pending"].includes(type) &&
                        (!["requested", "owner_accepted", "payment_pending", "payment_processing"].includes(b.status) ||
                            (b.holdExpiresAt?.toMillis() ?? Infinity) <= Date.now())) ||
                    (type === "booking_cancelled" &&
                        !["cancelled", "owner_rejected", "expired"].includes(b.status));
                if (stale) {
                    await row.ref.update({ status: "skipped", reason: "Booking status changed" });
                    continue;
                }
            }
            const owner = b.ownerId === user.uid;
            const url = (0, mailTemplates_js_1.emailActionUrl)(claimed.type, isAdminMessage ? claimed.data.recordId : claimed.bookingId, owner);
            const rendered = (0, mailTemplates_js_1.renderTemplate)(template, {
                name: user.displayName || "there",
                property: String(property.title ??
                    property.name ??
                    adminRecord.title ??
                    adminRecord.name ??
                    adminRecord.propertyProfile?.title ??
                    adminRecord.propertyProfile?.name ??
                    "StayCo property"),
                bookingId: claimed.bookingId,
                checkIn: b.checkIn ?? "",
                checkOut: b.checkOut ?? "",
                amount: new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(claimed.type === "payment_success"
                    ? (payment.amountRupees ?? payment.amount / 100)
                    : b.totalAmount) || 0),
                paymentId: String(payment.razorpayPaymentId ?? ""),
                status: String(support ? claimed.data.status : (adminRecord.status ?? b.status ?? "")).replace(/_/g, " "),
                recordId: String(claimed.data?.recordId ?? claimed.bookingId ?? ""),
                subject: String(support?.subject ?? adminRecord.subject ?? "Support query"),
                message: support ? String(claimed.data.message ?? "Your ticket has been updated.") : "",
            }, url);
            sending = true;
            (0, environmentSafety_js_1.assertEmailDeliveryAllowed)();
            const response = await fetch("https://api.brevo.com/v3/smtp/email", {
                method: "POST",
                signal: AbortSignal.timeout(15000),
                headers: { "api-key": key.value(), "Content-Type": "application/json" },
                body: JSON.stringify({
                    sender: { name: "StayCo", email: "bookings@staycationinfra.com" },
                    replyTo: { name: "StayCo", email: "support@staycationinfra.com" },
                    to: [{ email: user.email }],
                    ...rendered,
                    tags: ["stayco-workflow", claimed.type],
                }),
            });
            const result = await response.json().catch(() => null);
            if (response.ok && typeof result?.messageId === "string") {
                await row.ref.update({
                    status: "accepted",
                    messageId: result.messageId,
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
            }
            else if (response.status === 429 && claimed.attempts < 4) {
                await row.ref.update({
                    status: "queued",
                    nextAttemptMs: Date.now() + 60000 * 2 ** claimed.attempts,
                });
            }
            else {
                await row.ref.update({
                    status: response.ok || response.status >= 500 ? "unknown" : "failed",
                    reason: (0, email_js_1.brevoFailure)(response.status, result),
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
            }
        }
        catch {
            // Never blindly retry an ambiguous send: Brevo might already have accepted it.
            await row.ref.update({
                status: sending ? "unknown" : "failed",
                reason: sending ? "Check Brevo logs before retrying" : "Unable to prepare message",
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            });
        }
    }
    await (0, index_js_1.deliverAllPendingNotifications)(db).catch(() => null);
    await health.set({ lastCompletedAt: firestore_1.FieldValue.serverTimestamp(), status: "completed" }, { merge: true });
});
const inputSchema = zod_1.z.discriminatedUnion("action", [
    zod_1.z.object({ action: zod_1.z.literal("list") }),
    zod_1.z.object({ action: zod_1.z.literal("save"), id: zod_1.z.enum(mailTemplates_js_1.templateIds), template: mailTemplates_js_1.templateSchema }),
    zod_1.z.object({ action: zod_1.z.literal("preview"), id: zod_1.z.enum(mailTemplates_js_1.templateIds), template: mailTemplates_js_1.templateSchema }),
    zod_1.z.object({
        action: zod_1.z.literal("configure"),
        enabled: zod_1.z.boolean(),
        deliveryConfirmed: zod_1.z.boolean(),
    }),
]);
exports.manageEmailTemplates = (0, https_1.onCall)({ region }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in as an Admin.");
    const account = await (0, auth_1.getAuth)().getUser(request.auth.uid);
    (0, email_js_1.assertEmailAdmin)(account.customClaims?.role, account.disabled);
    if (Number(request.auth.token.auth_time) * 1000 <
        Date.parse(account.tokensValidAfterTime ?? "1970-01-01"))
        throw new https_1.HttpsError("unauthenticated", "Sign in again.");
    const parsed = inputSchema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Check the template fields and supported variables.");
    const input = parsed.data;
    const db = (0, firestore_1.getFirestore)();
    if (input.action === "list") {
        const templates = await Promise.all(mailTemplates_js_1.templateIds.map(async (id) => ({ id, ...(await templateFor(id)) })));
        const logs = await db.collection("emailOutbox").orderBy("createdAt", "desc").limit(30).get();
        return {
            templates,
            variables: mailTemplates_js_1.variables,
            enabled: (await configRef().get()).data()?.enabled === true,
            logs: logs.docs.map((d) => ({
                id: d.id,
                type: d.data().type,
                status: d.data().status,
                reason: d.data().reason ?? "",
                messageId: d.data().messageId ?? "",
            })),
        };
    }
    if (input.action === "preview")
        return (0, mailTemplates_js_1.renderTemplate)(input.template, {
            name: "Sample Guest",
            property: "A StayCo nature retreat",
            bookingId: "STAYCO-PREVIEW",
            checkIn: "2026-10-10",
            checkOut: "2026-10-12",
            amount: "INR 10,800.00",
            paymentId: "pay_preview",
            status: "pending",
            recordId: "STAYCO-PREVIEW",
            subject: "Sample support question",
            message: "Our team has reviewed your request. This is a sample reply.",
        }, (0, mailTemplates_js_1.emailActionUrl)(input.id));
    const batch = db.batch();
    if (input.action === "save")
        batch.set(db.doc(`emailTemplates/${input.id}`), {
            template: input.template,
            updatedBy: account.uid,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    if (input.action === "configure") {
        if (account.customClaims?.role !== "super_admin")
            throw new https_1.HttpsError("permission-denied", "Only Super Admin can enable or pause delivery.");
        if (input.enabled) {
            (0, environmentSafety_js_1.assertEmailDeliveryAllowed)();
            const accepted = await db
                .collection("emailTestAttempts")
                .where("status", "==", "accepted")
                .limit(1)
                .get();
            if (!input.deliveryConfirmed || accepted.empty)
                throw new https_1.HttpsError("failed-precondition", "Confirm receipt of a successful test email first.");
        }
        const current = (await configRef().get()).data();
        batch.set(configRef(), {
            enabled: input.enabled,
            enabledSinceMs: input.enabled && !current?.enabled ? Date.now() : (current?.enabledSinceMs ?? 0),
            updatedBy: account.uid,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    batch.set(db.collection("auditLogs").doc(), {
        actorId: account.uid,
        action: `email_${input.action}`,
        targetId: input.action === "save" ? input.id : "workflows",
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await batch.commit();
    return { success: true };
});
