"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.subscriptionTrialRemindersJob = exports.razorpaySubscriptionWebhook = exports.subscriptionAdminOperation = exports.cancelHostSubscription = exports.verifySubscriptionPayment = exports.subscriptionCheckout = void 0;
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const scheduler_1 = require("firebase-functions/scheduler");
const razorpay_1 = __importDefault(require("razorpay"));
const node_crypto_1 = require("node:crypto");
const zod_1 = require("zod");
const paymentSecrets_js_1 = require("../paymentSecrets.js");
const subscriptionPlans_js_1 = require("../domain/subscriptionPlans.js");
const subscriptionEntitlements_js_1 = require("../domain/subscriptionEntitlements.js");
function getRazorpayClient() {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
        throw new https_1.HttpsError("failed-precondition", "Razorpay credentials are not configured in this environment.");
    }
    return new razorpay_1.default({ key_id: keyId, key_secret: keySecret });
}
function verifySignature(orderId, paymentId, signature) {
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret || !signature)
        return false;
    const expected = (0, node_crypto_1.createHmac)("sha256", secret)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(signature, "utf8");
    return a.length === b.length && (0, node_crypto_1.timingSafeEqual)(a, b);
}
// ==========================================
// 1. Subscription Checkout Initiation
// ==========================================
exports.subscriptionCheckout = (0, https_1.onCall)({ region: "asia-south1", secrets: paymentSecrets_js_1.paymentSecrets }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Sign in required to subscribe.");
    }
    const hostId = request.auth.uid;
    const schema = zod_1.z.object({
        planId: zod_1.z.enum(["starter", "growth", "premium"]),
        billingCycle: zod_1.z.enum(["monthly", "annual"]),
        propertyId: zod_1.z.string().optional(),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success) {
        throw new https_1.HttpsError("invalid-argument", "Invalid plan or billing cycle.");
    }
    const { planId, billingCycle, propertyId } = parsed.data;
    const pricing = (0, subscriptionPlans_js_1.calculateSubscriptionTotal)(planId, billingCycle);
    const amountInPaise = pricing.totalAmount * 100;
    const db = (0, firestore_1.getFirestore)();
    const rzp = getRazorpayClient();
    // Create Razorpay Order
    const receipt = `sub_${hostId.slice(-6)}_${Date.now()}`;
    const order = await rzp.orders.create({
        amount: amountInPaise,
        currency: "INR",
        receipt,
        notes: {
            hostId,
            planId,
            billingCycle,
            ...(propertyId ? { propertyId } : {}),
        },
    });
    // Generate internal invoice number: e.g. STY-SUB-2026-XXXXX
    const invoiceNumber = `STY-SUB-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
    // Record pending subscription payment
    const paymentRef = db.collection("subscriptionPayments").doc(order.id);
    await paymentRef.set({
        id: order.id,
        subscriptionId: `sub_${hostId}`,
        hostId,
        amount: pricing.basePrice,
        taxAmount: pricing.taxAmount,
        totalAmount: pricing.totalAmount,
        currency: "INR",
        billingCycle,
        planId,
        razorpayOrderId: order.id,
        status: "created",
        invoiceNumber,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return {
        orderId: order.id,
        amount: amountInPaise,
        currency: "INR",
        keyId: process.env.RAZORPAY_KEY_ID ?? "",
        invoiceNumber,
        plan: (0, subscriptionPlans_js_1.getPlan)(planId),
        pricing,
    };
});
// ==========================================
// 2. Verify Subscription Payment
// ==========================================
exports.verifySubscriptionPayment = (0, https_1.onCall)({ region: "asia-south1", secrets: paymentSecrets_js_1.paymentSecrets }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Sign in required to verify payment.");
    }
    const hostId = request.auth.uid;
    const schema = zod_1.z.object({
        razorpayOrderId: zod_1.z.string().min(1),
        razorpayPaymentId: zod_1.z.string().min(1),
        razorpaySignature: zod_1.z.string().min(1),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success) {
        throw new https_1.HttpsError("invalid-argument", "Missing payment verification parameters.");
    }
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = parsed.data;
    // Verify HMAC signature
    if (!verifySignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
        throw new https_1.HttpsError("permission-denied", "Payment signature verification failed.");
    }
    const db = (0, firestore_1.getFirestore)();
    const paymentRef = db.collection("subscriptionPayments").doc(razorpayOrderId);
    const paymentSnap = await paymentRef.get();
    if (!paymentSnap.exists) {
        throw new https_1.HttpsError("not-found", "Subscription payment record not found.");
    }
    const paymentData = paymentSnap.data();
    if (paymentData.hostId !== hostId) {
        throw new https_1.HttpsError("permission-denied", "You are not authorized for this payment.");
    }
    // Verify capture with Razorpay
    const rzp = getRazorpayClient();
    const rzpPayment = await rzp.payments.fetch(razorpayPaymentId);
    if (rzpPayment.status !== "captured") {
        throw new https_1.HttpsError("failed-precondition", `Payment is in ${rzpPayment.status} status, not captured.`);
    }
    const expectedPaise = Math.round(Number(paymentData.totalAmount) * 100);
    if (Number(rzpPayment.amount) !== expectedPaise ||
        rzpPayment.currency !== (paymentData.currency || "INR")) {
        throw new https_1.HttpsError("failed-precondition", "Captured payment amount or currency mismatch.");
    }
    const now = new Date();
    const periodEnd = new Date(now);
    if (paymentData.billingCycle === "annual") {
        periodEnd.setFullYear(periodEnd.getFullYear() + 1);
    }
    else {
        periodEnd.setMonth(periodEnd.getMonth() + 1);
    }
    // Update payment record
    await paymentRef.update({
        status: "paid",
        razorpayPaymentId,
        paidAt: now.toISOString(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    // Create or update host subscription record
    const subId = `sub_${hostId}`;
    const subRef = db.collection("hostSubscriptions").doc(subId);
    await subRef.set({
        id: subId,
        hostId,
        planId: paymentData.planId,
        planVersion: 1,
        billingCycle: paymentData.billingCycle,
        status: "active",
        currentPeriodStart: now.toISOString(),
        currentPeriodEnd: periodEnd.toISOString(),
        cancelAtPeriodEnd: false,
        lastPaymentId: razorpayPaymentId,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    // Remove any subscription deactivation restrictions from host's properties
    const propertiesSnap = await db.collection("properties").where("ownerId", "==", hostId).get();
    const batch = db.batch();
    for (const propDoc of propertiesSnap.docs) {
        if (propDoc.get("subscriptionRestrictionActive") === true) {
            batch.update(propDoc.ref, {
                subscriptionRestrictionActive: false,
                subscriptionRestrictionRemovedAt: firestore_1.FieldValue.serverTimestamp(),
                subscriptionRestrictionRemovedBy: "subscription_payment_activation",
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            });
        }
    }
    await batch.commit();
    // Log subscription event
    await db.collection("subscriptionEvents").add({
        subscriptionId: subId,
        eventType: "subscription.activated",
        source: "client_verification",
        hostId,
        planId: paymentData.planId,
        billingCycle: paymentData.billingCycle,
        razorpayPaymentId,
        processedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return {
        success: true,
        subscriptionId: subId,
        status: "active",
        planId: paymentData.planId,
        currentPeriodEnd: periodEnd.toISOString(),
    };
});
// ==========================================
// 3. Cancel Subscription Request
// ==========================================
exports.cancelHostSubscription = (0, https_1.onCall)({ region: "asia-south1", secrets: paymentSecrets_js_1.paymentSecrets }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Sign in required.");
    }
    const hostId = request.auth.uid;
    const db = (0, firestore_1.getFirestore)();
    const subRef = db.collection("hostSubscriptions").doc(`sub_${hostId}`);
    const subSnap = await subRef.get();
    if (!subSnap.exists || subSnap.get("hostId") !== hostId) {
        throw new https_1.HttpsError("not-found", "Active subscription not found.");
    }
    await subRef.update({
        cancelAtPeriodEnd: true,
        canceledAt: new Date().toISOString(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await db.collection("subscriptionEvents").add({
        subscriptionId: `sub_${hostId}`,
        eventType: "subscription.cancel_scheduled",
        source: "host_request",
        hostId,
        processedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    return {
        success: true,
        cancelAtPeriodEnd: true,
        effectiveCancellationDate: subSnap.get("currentPeriodEnd"),
    };
});
// ==========================================
// 4. Admin Subscription & Trial Operations
// ==========================================
exports.subscriptionAdminOperation = (0, https_1.onCall)({ region: "asia-south1" }, async (request) => {
    if (!request.auth) {
        throw new https_1.HttpsError("unauthenticated", "Admin authentication required.");
    }
    const actor = await (0, auth_1.getAuth)().getUser(request.auth.uid);
    const role = String(actor.customClaims?.role || "");
    const isSuperAdmin = role === "super_admin";
    const canManage = isSuperAdmin || role === "operations_admin";
    if (!canManage) {
        throw new https_1.HttpsError("permission-denied", "Insufficient permissions for subscription operations.");
    }
    const db = (0, firestore_1.getFirestore)();
    const action = String(request.data?.action || "");
    // A. List Trials & Subscriptions Overview
    if (action === "list_trials") {
        const [propertiesSnap, trialPolicyDoc] = await Promise.all([
            db.collection("properties").get(),
            db.doc("settings/trialPolicy").get(),
        ]);
        const defaultDays = Number(trialPolicyDoc.data()?.defaultTrialDays ?? subscriptionPlans_js_1.DEFAULT_TRIAL_DAYS);
        const hostIds = Array.from(new Set(propertiesSnap.docs
            .map((p) => String(p.data()?.ownerId || "").trim())
            .filter(Boolean)));
        const userMap = new Map();
        const subMap = new Map();
        if (hostIds.length > 0) {
            const userRefs = hostIds.map((uid) => db.doc(`users/${uid}`));
            const subRefs = hostIds.map((uid) => db.doc(`hostSubscriptions/sub_${uid}`));
            const [userSnaps, subSnaps] = await Promise.all([
                db.getAll(...userRefs).catch(() => []),
                db.getAll(...subRefs).catch(() => []),
            ]);
            for (const snap of userSnaps) {
                if (snap.exists)
                    userMap.set(snap.id, snap.data());
            }
            for (const snap of subSnaps) {
                if (snap.exists) {
                    const subData = snap.data();
                    const subHostId = String(subData.hostId || snap.id.replace(/^sub_/, ""));
                    subMap.set(subHostId, subData);
                }
            }
        }
        const now = new Date();
        const records = [];
        for (const p of propertiesSnap.docs) {
            const d = p.data();
            const hostId = String(d.ownerId || "");
            const hostUser = hostId ? userMap.get(hostId) : undefined;
            const hostSub = hostId ? subMap.get(hostId) : undefined;
            const ownerName = String(hostUser?.displayName || hostUser?.name || d.ownerName || "").trim() ||
                "Host Owner";
            const ownerEmail = String(hostUser?.email || d.ownerEmail || "").trim() || "No email on file";
            const subStatusRaw = String(hostSub?.status || "").toLowerCase();
            const subTrialEnd = hostSub?.trialEnd ? String(hostSub.trialEnd) : null;
            const subPeriodEnd = hostSub?.currentPeriodEnd ? String(hostSub.currentPeriodEnd) : null;
            let trialStartAt = (hostSub?.trialStart ? String(hostSub.trialStart) : null) ||
                d.trialStartAt ||
                d.createdAt?.toDate?.()?.toISOString() ||
                null;
            let trialEndAt = subPeriodEnd || subTrialEnd || d.trialEndAt || null;
            // If no explicit trial set, calculate from creation + defaultDays
            if (!trialEndAt && trialStartAt) {
                const startDt = new Date(trialStartAt);
                const endDt = new Date(startDt.getTime() + defaultDays * 24 * 60 * 60 * 1000);
                trialEndAt = endDt.toISOString();
            }
            let remainingDays = 0;
            let status = subStatusRaw === "active" ? "paid_active" : "active";
            if (trialEndAt) {
                const diffMs = new Date(trialEndAt).getTime() - now.getTime();
                remainingDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
                if (remainingDays <= 0)
                    status = "expired";
            }
            const isDeactivated = d.subscriptionRestrictionActive === true;
            if (isDeactivated)
                status = "deactivated";
            const totalUnits = Array.isArray(d.units)
                ? Math.max(1, d.units.reduce((sum, u) => sum + (Number(u?.quantity) || 1), 0))
                : 1;
            records.push({
                propertyId: p.id,
                propertyName: String(d.name || "Untitled Property"),
                hostId,
                ownerName,
                ownerEmail,
                planId: String(hostSub?.planId || d.planId || "starter"),
                subscriptionStatus: subStatusRaw || (status === "active" ? "trialing" : status),
                totalUnits,
                listingStatus: String(d.status || "draft"),
                trialStartAt,
                trialEndAt,
                remainingDays,
                status,
                isDeactivated,
                deactivationReason: d.subscriptionRestrictionReason || null,
            });
        }
        return {
            defaultTrialDays: defaultDays,
            properties: records,
        };
    }
    // B. Adjust Property Trial (Extend, Reduce, Custom Date)
    if (action === "adjust_trial") {
        const schema = zod_1.z.object({
            propertyId: zod_1.z.string().min(1),
            adjustmentType: zod_1.z.enum(["extension", "reduction", "custom_date"]),
            days: zod_1.z.number().int().nullish(),
            customDate: zod_1.z.string().nullish(),
            reason: zod_1.z.string().trim().min(3, "Reason is mandatory for audit trail."),
        });
        const parsed = schema.safeParse(request.data);
        if (!parsed.success) {
            throw new https_1.HttpsError("invalid-argument", parsed.error.issues[0]?.message || "Invalid input.");
        }
        const { propertyId, adjustmentType, days, customDate, reason } = parsed.data;
        const propRef = db.doc(`properties/${propertyId}`);
        const propSnap = await propRef.get();
        if (!propSnap.exists) {
            throw new https_1.HttpsError("not-found", "Property not found.");
        }
        const propData = propSnap.data();
        const currentTrialEnd = propData.trialEndAt ? new Date(propData.trialEndAt) : new Date();
        let newTrialEnd = new Date(currentTrialEnd);
        if (adjustmentType === "extension") {
            if (!days || days <= 0)
                throw new https_1.HttpsError("invalid-argument", "Days must be greater than 0.");
            newTrialEnd = new Date(Math.max(Date.now(), currentTrialEnd.getTime()) + days * 24 * 60 * 60 * 1000);
        }
        else if (adjustmentType === "reduction") {
            if (!days || days <= 0)
                throw new https_1.HttpsError("invalid-argument", "Days must be greater than 0.");
            newTrialEnd = new Date(currentTrialEnd.getTime() - days * 24 * 60 * 60 * 1000);
        }
        else if (adjustmentType === "custom_date") {
            if (!customDate)
                throw new https_1.HttpsError("invalid-argument", "Custom date is required.");
            newTrialEnd = new Date(customDate);
            if (Number.isNaN(newTrialEnd.getTime())) {
                throw new https_1.HttpsError("invalid-argument", "Custom date is invalid.");
            }
        }
        // Update property record
        await propRef.update({
            trialEndAt: newTrialEnd.toISOString(),
            trialModifiedAt: firestore_1.FieldValue.serverTimestamp(),
            trialModifiedBy: actor.uid,
            lastAdjustmentReason: reason,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        // Audit record
        await db.collection("trialAdjustments").add({
            propertyId,
            hostId: propData.ownerId || "",
            previousTrialEnd: propData.trialEndAt || null,
            newTrialEnd: newTrialEnd.toISOString(),
            adjustmentType,
            adjustmentDays: days || null,
            reason,
            performedBy: actor.uid,
            performedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        return {
            success: true,
            propertyId,
            newTrialEnd: newTrialEnd.toISOString(),
        };
    }
    // C. Deactivate Property (When trial expired without paid subscription)
    if (action === "deactivate_property") {
        const schema = zod_1.z.object({
            propertyId: zod_1.z.string().min(1),
            reason: zod_1.z.string().min(3, "Mandatory deactivation reason required."),
        });
        const parsed = schema.safeParse(request.data);
        if (!parsed.success)
            throw new https_1.HttpsError("invalid-argument", "Check property ID and reason.");
        const { propertyId, reason } = parsed.data;
        const propRef = db.doc(`properties/${propertyId}`);
        const propSnap = await propRef.get();
        if (!propSnap.exists)
            throw new https_1.HttpsError("not-found", "Property not found.");
        const propData = propSnap.data();
        // Recheck backend eligibility immediately
        const hostId = String(propData.ownerId || "");
        const entitlements = await (0, subscriptionEntitlements_js_1.getHostEntitlements)(hostId, propertyId);
        if (entitlements.status === "active") {
            throw new https_1.HttpsError("failed-precondition", "Cannot deactivate: host has an active paid subscription.");
        }
        await propRef.update({
            subscriptionRestrictionActive: true,
            subscriptionRestrictionReason: reason,
            subscriptionRestrictionAppliedAt: firestore_1.FieldValue.serverTimestamp(),
            subscriptionRestrictionAppliedBy: actor.uid,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        await db.collection("subscriptionEvents").add({
            propertyId,
            hostId,
            eventType: "property.subscription_deactivated",
            source: "admin_manual",
            performedBy: actor.uid,
            reason,
            processedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        return { success: true, propertyId, restrictionActive: true };
    }
    // D. Reactivate Property
    if (action === "reactivate_property") {
        const schema = zod_1.z.object({ propertyId: zod_1.z.string().min(1) });
        const parsed = schema.safeParse(request.data);
        if (!parsed.success)
            throw new https_1.HttpsError("invalid-argument", "Property ID required.");
        const { propertyId } = parsed.data;
        const propRef = db.doc(`properties/${propertyId}`);
        await propRef.update({
            subscriptionRestrictionActive: false,
            subscriptionRestrictionRemovedAt: firestore_1.FieldValue.serverTimestamp(),
            subscriptionRestrictionRemovedBy: actor.uid,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        await db.collection("subscriptionEvents").add({
            propertyId,
            eventType: "property.subscription_reactivated",
            source: "admin_manual",
            performedBy: actor.uid,
            processedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        return { success: true, propertyId, restrictionActive: false };
    }
    // E. Update Global Default Trial Policy (Super Admin only)
    if (action === "update_trial_policy") {
        if (!isSuperAdmin) {
            throw new https_1.HttpsError("permission-denied", "Only Super Admin can update the global default trial policy.");
        }
        const schema = zod_1.z.object({
            defaultTrialDays: zod_1.z.number().int().min(subscriptionPlans_js_1.MIN_TRIAL_DAYS).max(subscriptionPlans_js_1.MAX_TRIAL_DAYS),
        });
        const parsed = schema.safeParse(request.data);
        if (!parsed.success)
            throw new https_1.HttpsError("invalid-argument", "Duration must be between 1 and 365 days.");
        const { defaultTrialDays } = parsed.data;
        await db.doc("settings/trialPolicy").set({
            defaultTrialDays,
            minimumTrialDays: subscriptionPlans_js_1.MIN_TRIAL_DAYS,
            maximumTrialDays: subscriptionPlans_js_1.MAX_TRIAL_DAYS,
            updatedBy: actor.uid,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
        return { success: true, defaultTrialDays };
    }
    throw new https_1.HttpsError("invalid-argument", `Unknown action: ${action}`);
});
// ==========================================
// 5. Razorpay Subscription Webhook Handler
// ==========================================
exports.razorpaySubscriptionWebhook = (0, https_1.onRequest)({ region: "asia-south1", secrets: paymentSecrets_js_1.webhookSecrets }, async (request, response) => {
    if (request.method !== "POST") {
        response.status(405).send("Method Not Allowed");
        return;
    }
    const signature = request.header("x-razorpay-signature");
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!signature || !secret) {
        response.status(400).send("Signature or secret missing");
        return;
    }
    const expectedSig = (0, node_crypto_1.createHmac)("sha256", secret)
        .update(request.rawBody)
        .digest("hex");
    const sigA = Buffer.from(expectedSig, "utf8");
    const sigB = Buffer.from(signature, "utf8");
    if (sigA.length !== sigB.length || !(0, node_crypto_1.timingSafeEqual)(sigA, sigB)) {
        response.status(400).send("Invalid webhook signature");
        return;
    }
    const event = request.body;
    const eventId = String(event.id || `${Date.now()}_${Math.random()}`);
    const eventType = String(event.event || "");
    const db = (0, firestore_1.getFirestore)();
    // Idempotency check
    const eventRef = db.collection("subscriptionEvents").doc(eventId);
    const existing = await eventRef.get();
    if (existing.exists) {
        response.status(200).json({ status: "already_processed" });
        return;
    }
    // Process subscription events
    if (eventType === "subscription.charged" || eventType === "payment.captured") {
        const payment = event.payload?.payment?.entity;
        const notes = payment?.notes || {};
        const hostId = notes.hostId;
        if (hostId) {
            const subId = `sub_${hostId}`;
            const subRef = db.collection("hostSubscriptions").doc(subId);
            const existingSub = (await subRef.get()).data();
            const paymentRecord = payment?.order_id
                ? (await db.collection("subscriptionPayments").doc(String(payment.order_id)).get()).data()
                : undefined;
            const billingCycle = String(notes.billingCycle || paymentRecord?.billingCycle || existingSub?.billingCycle || "monthly");
            const now = new Date();
            const periodEnd = new Date(now);
            if (billingCycle === "annual") {
                periodEnd.setFullYear(periodEnd.getFullYear() + 1);
            }
            else {
                periodEnd.setMonth(periodEnd.getMonth() + 1);
            }
            const existingEndMs = existingSub?.currentPeriodEnd
                ? Date.parse(String(existingSub.currentPeriodEnd))
                : 0;
            const nextPeriodEndIso = existingEndMs > periodEnd.getTime() ? String(existingSub?.currentPeriodEnd) : periodEnd.toISOString();
            await subRef.set({
                status: "active",
                billingCycle,
                currentPeriodEnd: nextPeriodEndIso,
                lastPaymentId: payment?.id,
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            }, { merge: true });
        }
    }
    else if (eventType === "subscription.cancelled") {
        const subEntity = event.payload?.subscription?.entity;
        const notes = subEntity?.notes || {};
        const hostId = notes.hostId;
        if (hostId) {
            await db.collection("hostSubscriptions").doc(`sub_${hostId}`).update({
                status: "canceled",
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            });
        }
    }
    await eventRef.set({
        eventId,
        eventType,
        source: "razorpay_webhook",
        payload: event,
        processedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    response.status(200).json({ status: "ok" });
});
// ==========================================
// 6. Automated Daily Trial Reminders & Expiry Job
// ==========================================
exports.subscriptionTrialRemindersJob = (0, scheduler_1.onSchedule)({
    schedule: "every day 09:00",
    timeZone: "Asia/Kolkata",
    region: "asia-south1",
    timeoutSeconds: 300,
}, async () => {
    const db = (0, firestore_1.getFirestore)();
    const health = db.doc("systemJobHealth/subscriptionTrialRemindersJob");
    await health.set({ lastStartedAt: firestore_1.FieldValue.serverTimestamp(), status: "running" }, { merge: true });
    try {
        const todayIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
        const todayIstMs = Date.parse(`${todayIst}T00:00:00+05:30`);
        const trialingSnap = await db
            .collection("hostSubscriptions")
            .where("status", "==", "trialing")
            .limit(500)
            .get();
        for (const docSnap of trialingSnap.docs) {
            const sub = docSnap.data();
            const trialEndStr = sub.trialEnd || sub.currentPeriodEnd;
            if (!trialEndStr)
                continue;
            const trialEndIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(trialEndStr));
            const trialEndIstMs = Date.parse(`${trialEndIst}T00:00:00+05:30`);
            const daysRemaining = Math.round((trialEndIstMs - todayIstMs) / (1000 * 60 * 60 * 24));
            // Reminders at 15, 7, 3, 1 days remaining
            if ([15, 7, 3, 1].includes(daysRemaining)) {
                const reminderId = `trial_remind_${docSnap.id}_${daysRemaining}`;
                const reminderRef = db.collection("notifications").doc(reminderId);
                const existing = await reminderRef.get();
                if (!existing.exists) {
                    await reminderRef.set({
                        recipientId: sub.hostId,
                        title: `Your StayCo Free Trial has ${daysRemaining} day${daysRemaining === 1 ? "" : "s"} left`,
                        body: `Keep enjoying 0% booking commission and continuous listing on StayCo. Confirm your subscription now.`,
                        type: "trial_reminder",
                        daysRemaining,
                        subscriptionId: docSnap.id,
                        hostId: sub.hostId,
                        status: "pending",
                        createdAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                }
            }
            else if (daysRemaining <= 0) {
                // Trial expired
                await docSnap.ref.update({
                    status: "expired",
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
                // Add alert to admin trial queue
                const alertId = `trial_expired_${docSnap.id}`;
                await db.collection("adminAlerts").doc(alertId).set({
                    type: "trial_expired",
                    subscriptionId: docSnap.id,
                    hostId: sub.hostId,
                    propertyId: sub.propertyId || null,
                    title: "Host Free Trial Expired",
                    message: `Free trial for host ${sub.hostId} has expired without an active paid subscription. Eligible for manual review/deactivation.`,
                    status: "pending_review",
                    createdAt: firestore_1.FieldValue.serverTimestamp(),
                }, { merge: true });
            }
        }
        await health.set({
            lastCompletedAt: firestore_1.FieldValue.serverTimestamp(),
            status: "completed",
            processedCount: trialingSnap.size,
        }, { merge: true });
    }
    catch (err) {
        await health
            .set({
            status: "failed",
            lastError: err instanceof Error ? err.message : String(err),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true })
            .catch(() => undefined);
        throw err;
    }
});
