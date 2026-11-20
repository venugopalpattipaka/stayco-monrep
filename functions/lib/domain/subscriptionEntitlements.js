"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getHostEntitlements = getHostEntitlements;
exports.canHostPublishUnit = canHostPublishUnit;
exports.canAcceptNewBooking = canAcceptNewBooking;
exports.activateTrialOnPropertyApproval = activateTrialOnPropertyApproval;
const firestore_1 = require("firebase-admin/firestore");
const subscriptionPlans_js_1 = require("./subscriptionPlans.js");
async function getHostEntitlements(hostId, propertyId) {
    const db = (0, firestore_1.getFirestore)();
    const now = new Date();
    const nowIso = now.toISOString();
    // 1. Check if property has explicit deactivation restriction
    let isDeactivated = false;
    let deactivationReason;
    let propertyTrialEndAt = null;
    let propertyTrialStartAt = null;
    if (propertyId) {
        const propSnap = await db.doc(`properties/${propertyId}`).get();
        if (propSnap.exists) {
            const data = propSnap.data() || {};
            if (data.subscriptionRestrictionActive === true) {
                isDeactivated = true;
                deactivationReason = String(data.subscriptionRestrictionReason || "Property deactivated due to expired subscription/trial.");
            }
            if (data.trialEndAt)
                propertyTrialEndAt = String(data.trialEndAt);
            if (data.trialStartAt)
                propertyTrialStartAt = String(data.trialStartAt);
        }
    }
    // 2. Check active host subscription
    const subQuery = await db
        .collection("hostSubscriptions")
        .where("hostId", "==", hostId)
        .where("status", "in", ["active", "trialing", "grace_period", "cancel_scheduled"])
        .limit(1)
        .get();
    if (!subQuery.empty) {
        const subDoc = subQuery.docs[0];
        const subData = subDoc.data();
        const planId = subData.planId || "starter";
        const plan = (0, subscriptionPlans_js_1.getPlan)(planId);
        const status = subData.status;
        const periodEnd = subData.currentPeriodEnd || subData.gracePeriodEnd || subData.trialEnd;
        const isTrial = status === "trialing";
        let trialDaysRemaining = 0;
        if (isTrial && subData.trialEnd) {
            const diffMs = new Date(subData.trialEnd).getTime() - now.getTime();
            trialDaysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
        }
        const isEntitled = !isDeactivated && ["active", "trialing", "grace_period", "cancel_scheduled"].includes(status);
        return {
            status,
            planId,
            plan,
            isEntitled,
            isZeroCommission: true, // 0% StayCo booking commission for active/trial subscribers
            maximumUnits: plan.maximumUnits,
            isTrial,
            trialDaysRemaining,
            isDeactivated,
            deactivationReason,
            expiresAt: periodEnd || null,
            subscriptionId: subDoc.id,
        };
    }
    // 3. Fallback: check property-specific trial if no paid hostSubscription document yet
    if (propertyTrialEndAt) {
        const trialEnd = new Date(propertyTrialEndAt);
        const diffMs = trialEnd.getTime() - now.getTime();
        const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        if (daysRemaining >= 0 && !isDeactivated) {
            const starterPlan = subscriptionPlans_js_1.SUBSCRIPTION_PLANS.starter;
            return {
                status: "trialing",
                planId: "starter",
                plan: starterPlan,
                isEntitled: true,
                isZeroCommission: true,
                maximumUnits: starterPlan.maximumUnits,
                isTrial: true,
                trialDaysRemaining: daysRemaining,
                isDeactivated: false,
                expiresAt: propertyTrialEndAt,
            };
        }
    }
    // 4. Expired or un-subscribed state
    const defaultPlan = subscriptionPlans_js_1.SUBSCRIPTION_PLANS.starter;
    return {
        status: "expired",
        planId: "starter",
        plan: defaultPlan,
        isEntitled: false,
        isZeroCommission: false,
        maximumUnits: defaultPlan.maximumUnits,
        isTrial: false,
        trialDaysRemaining: 0,
        isDeactivated,
        deactivationReason,
        expiresAt: null,
    };
}
async function canHostPublishUnit(hostId, propertyId, proposedTotalUnits) {
    const entitlements = await getHostEntitlements(hostId, propertyId);
    if (!entitlements.isEntitled) {
        return {
            allowed: false,
            maxAllowed: entitlements.maximumUnits,
            currentUnits: proposedTotalUnits,
            reason: "An active subscription or valid trial is required to manage bookable units.",
        };
    }
    if (proposedTotalUnits > entitlements.maximumUnits) {
        return {
            allowed: false,
            maxAllowed: entitlements.maximumUnits,
            currentUnits: proposedTotalUnits,
            reason: `Plan '${entitlements.plan.name}' allows up to ${entitlements.maximumUnits} unit(s). Upgrade to Growth (5) or Premium (15) to add more units.`,
        };
    }
    return {
        allowed: true,
        maxAllowed: entitlements.maximumUnits,
        currentUnits: proposedTotalUnits,
    };
}
async function canAcceptNewBooking(propertyId) {
    const db = (0, firestore_1.getFirestore)();
    const propSnap = await db.doc(`properties/${propertyId}`).get();
    if (!propSnap.exists) {
        return { allowed: false, reason: "Property does not exist." };
    }
    const propData = propSnap.data() || {};
    if (propData.subscriptionRestrictionActive === true) {
        return {
            allowed: false,
            reason: "This property is temporarily unavailable for new bookings due to an expired subscription.",
        };
    }
    const hostId = propData.ownerId;
    if (!hostId)
        return { allowed: true };
    const entitlements = await getHostEntitlements(hostId, propertyId);
    if (!entitlements.isEntitled) {
        return {
            allowed: false,
            reason: "Host subscription or trial has expired. New bookings cannot be accepted at this time.",
        };
    }
    return { allowed: true };
}
/**
 * Activates a 60-day free trial on server-authoritative Admin property verification & approval.
 * Prevents trial abuse and associates the host subscription with the approved property.
 */
async function activateTrialOnPropertyApproval(hostId, propertyId, selectedPlanId = "growth", billingCycle = "monthly") {
    const db = (0, firestore_1.getFirestore)();
    const trialPolicyDoc = await db.doc("settings/trialPolicy").get();
    const defaultTrialDays = Number(trialPolicyDoc.data()?.defaultTrialDays ?? subscriptionPlans_js_1.DEFAULT_TRIAL_DAYS);
    // Check if host already had an active or trialing subscription to prevent repeated trial abuse
    const existingSubQuery = await db
        .collection("hostSubscriptions")
        .where("hostId", "==", hostId)
        .where("status", "in", ["active", "trialing"])
        .limit(1)
        .get();
    const now = new Date();
    const trialStart = now.toISOString();
    const trialEnd = new Date(now.getTime() + defaultTrialDays * 86400000).toISOString();
    let subscriptionId;
    if (!existingSubQuery.empty) {
        // Reuse existing subscription document
        const existing = existingSubQuery.docs[0];
        subscriptionId = existing.id;
        await existing.ref.update({
            propertyId,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    else {
        // Create authoritative 60-day trial subscription record
        const subRef = db.collection("hostSubscriptions").doc();
        subscriptionId = subRef.id;
        await subRef.set({
            id: subRef.id,
            hostId,
            propertyId,
            planId: selectedPlanId,
            planVersion: 1,
            billingCycle,
            status: "trialing",
            trialStart,
            trialEnd,
            currentPeriodStart: trialStart,
            currentPeriodEnd: trialEnd,
            cancelAtPeriodEnd: false,
            trialDurationDays: defaultTrialDays,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    // Authoritatively update property record
    await db.doc(`properties/${propertyId}`).set({
        subscriptionStatus: "trialing",
        subscriptionId,
        selectedPlanId,
        billingCycle,
        trialStartAt: trialStart,
        trialEndAt: trialEnd,
        subscriptionRestrictionActive: false,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    // Record immutable audit event
    await db.collection("subscriptionEvents").add({
        eventId: `trial_approved_${propertyId}_${Date.now()}`,
        subscriptionId,
        eventType: "trial.activated_on_approval",
        source: "admin_approval",
        previousStatus: "pending_verification",
        newStatus: "trialing",
        processedAt: firestore_1.FieldValue.serverTimestamp(),
        metadata: {
            hostId,
            propertyId,
            selectedPlanId,
            billingCycle,
            trialStart,
            trialEnd,
            defaultTrialDays,
        },
    });
    return { success: true, subscriptionId, trialStart, trialEnd };
}
