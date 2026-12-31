import { firebaseAuth, firebaseFunctions, firestore } from "@/lib/firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import {
  SUBSCRIPTION_PLANS,
  getPlan,
} from "./subscriptionPlans";
import type {
  HostSubscriptionDocument,
  SubscriptionPaymentDocument,
  TrialPolicyConfig,
  SubscriptionStatus,
  SubscriptionPlanId,
  BillingCycle,
  SubscriptionPlan,
} from "@/types/subscription";

export type HostEntitlements = {
  status: SubscriptionStatus;
  planId: SubscriptionPlanId;
  plan: SubscriptionPlan;
  isEntitled: boolean;
  isZeroCommission: boolean;
  maximumUnits: number;
  isTrial: boolean;
  trialDaysRemaining: number;
  isDeactivated: boolean;
  deactivationReason?: string;
  expiresAt: string | null;
  subscriptionId?: string;
};

export function isSubscriptionActive(status: SubscriptionStatus): boolean {
  return ["active", "trialing", "grace_period", "cancel_scheduled"].includes(status);
}

export function calculateDaysRemaining(sub: HostSubscriptionDocument): number {
  const targetDateStr =
    sub.status === "trialing" ? sub.trialEnd || sub.currentPeriodEnd : sub.currentPeriodEnd;
  if (!targetDateStr) return 0;
  const target = new Date(targetDateStr).getTime();
  const diffMs = target - Date.now();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

// 1. Get all plans
export function getAvailablePlans(): SubscriptionPlan[] {
  return [SUBSCRIPTION_PLANS.starter, SUBSCRIPTION_PLANS.growth, SUBSCRIPTION_PLANS.premium];
}

// 2. Fetch Active Host Subscription
export async function getHostSubscription(
  hostId: string,
): Promise<HostSubscriptionDocument | null> {
  if (!firestore) return null;
  try {
    const q = query(
      collection(firestore, "hostSubscriptions"),
      where("hostId", "==", hostId),
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;

    // Pick active or most recent
    const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as HostSubscriptionDocument);
    const active = docs.find((d) =>
      ["active", "trialing", "grace_period", "cancel_scheduled"].includes(d.status),
    );
    return active || docs[0] || null;
  } catch {
    return null;
  }
}

// 3. Client Entitlements Evaluator
export async function getHostEntitlements(
  hostId: string,
  propertyId?: string,
): Promise<HostEntitlements> {
  const now = new Date();
  let isDeactivated = false;
  let deactivationReason: string | undefined;
  let propertyTrialEndAt: string | null = null;

  if (firestore && propertyId) {
    try {
      const propSnap = await getDoc(doc(firestore, "properties", propertyId));
      if (propSnap.exists()) {
        const d = propSnap.data();
        if (d.subscriptionRestrictionActive === true) {
          isDeactivated = true;
          deactivationReason =
            d.subscriptionRestrictionReason || "Property deactivated due to expired subscription.";
        }
        if (d.trialEndAt) propertyTrialEndAt = String(d.trialEndAt);
      }
    } catch {
      // Ignore read errors
    }
  }

  const sub = await getHostSubscription(hostId);
  if (sub) {
    const plan = getPlan(sub.planId);
    const isTrial = sub.status === "trialing";
    let trialDaysRemaining = 0;
    if (isTrial && sub.trialEnd) {
      const diffMs = new Date(sub.trialEnd).getTime() - now.getTime();
      trialDaysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    }
    return {
      status: sub.status,
      planId: sub.planId,
      plan,
      isEntitled:
        ["active", "trialing", "grace_period", "cancel_scheduled"].includes(sub.status) &&
        !isDeactivated,
      isZeroCommission: true,
      maximumUnits: plan.maximumUnits,
      isTrial,
      trialDaysRemaining,
      isDeactivated,
      deactivationReason,
      expiresAt: sub.currentPeriodEnd || sub.trialEnd || null,
      subscriptionId: sub.id,
    };
  }

  // Check property trial fallback
  if (propertyTrialEndAt) {
    const trialEnd = new Date(propertyTrialEndAt);
    const diffMs = trialEnd.getTime() - now.getTime();
    const daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    if (daysRemaining >= 0 && !isDeactivated) {
      const starterPlan = SUBSCRIPTION_PLANS.starter;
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

  const defaultPlan = SUBSCRIPTION_PLANS.starter;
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

// 4. Fetch Billing History
export async function getSubscriptionBillingHistory(
  hostId: string,
): Promise<SubscriptionPaymentDocument[]> {
  if (!firestore) return [];
  try {
    const q = query(
      collection(firestore, "subscriptionPayments"),
      where("hostId", "==", hostId),
    );
    const snap = await getDocs(q);
    const records = snap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as SubscriptionPaymentDocument,
    );
    return records.sort((a, b) => {
      const bTime =
        (b as any).createdAt?.toMillis?.() ?? (b.paidAt ? new Date(b.paidAt).getTime() : 0);
      const aTime =
        (a as any).createdAt?.toMillis?.() ?? (a.paidAt ? new Date(a.paidAt).getTime() : 0);
      return bTime - aTime;
    });
  } catch {
    return [];
  }
}

export const getHostSubscriptionPayments = getSubscriptionBillingHistory;

// 5. Initiate Subscription Checkout
export async function createSubscriptionCheckout(
  planId: SubscriptionPlanId,
  billingCycle: BillingCycle,
  propertyId?: string,
) {
  if (!firebaseFunctions) throw new Error("Firebase Functions not configured.");
  const fn = httpsCallable(firebaseFunctions, "subscriptionCheckout");
  const result = await fn({
    planId,
    billingCycle,
    ...(propertyId ? { propertyId } : {}),
  });
  return result.data as {
    orderId: string;
    amount: number;
    currency: string;
    keyId: string;
    invoiceNumber: string;
    paymentId: string;
    plan: SubscriptionPlan;
    pricing: {
      basePrice: number;
      taxPercent: number;
      taxAmount: number;
      totalAmount: number;
    };
  };
}

export async function createSubscriptionCheckoutOrder(
  _hostId: string,
  planId: SubscriptionPlanId,
  billingCycle: BillingCycle,
  propertyId?: string,
) {
  return createSubscriptionCheckout(planId, billingCycle, propertyId);
}

// 6. Verify Subscription Payment
export async function verifySubscriptionPayment(
  paymentIdOrPayload:
    | string
    | { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string },
  razorpayOrderId?: string,
  razorpayPaymentId?: string,
  razorpaySignature?: string,
) {
  if (!firebaseFunctions) throw new Error("Firebase Functions not configured.");
  const fn = httpsCallable(firebaseFunctions, "verifySubscriptionPayment");
  const payload =
    paymentIdOrPayload && typeof paymentIdOrPayload === "object"
      ? paymentIdOrPayload
      : {
          ...(paymentIdOrPayload ? { paymentId: paymentIdOrPayload } : {}),
          razorpayOrderId,
          razorpayPaymentId,
          razorpaySignature,
        };

  const result = await fn(payload);
  return result.data as {
    success: boolean;
    subscriptionId: string;
    status: string;
    planId: string;
    currentPeriodEnd: string;
    message?: string;
  };
}

// 7. Cancel Subscription
export async function cancelHostSubscription(subscriptionId?: string, reason?: string) {
  if (!firebaseFunctions) throw new Error("Firebase Functions not configured.");
  const fn = httpsCallable(firebaseFunctions, "cancelHostSubscription");
  const result = await fn({ subscriptionId, reason });
  return result.data as {
    success: boolean;
    cancelAtPeriodEnd: boolean;
    effectiveCancellationDate: string;
    message?: string;
  };
}

export const cancelSubscription = cancelHostSubscription;

// 8. Admin Operations
export async function adminListTrials() {
  if (!firebaseFunctions) throw new Error("Firebase Functions not configured.");
  const fn = httpsCallable(firebaseFunctions, "subscriptionAdminOperation");
  const result = await fn({ action: "list_trials" });
  return result.data as {
    defaultTrialDays: number;
    properties: Array<{
      propertyId: string;
      propertyName: string;
      hostId: string;
      listingStatus: string;
      trialStartAt: string | null;
      trialEndAt: string | null;
      remainingDays: number;
      status: "active" | "expired" | "deactivated";
      isDeactivated: boolean;
      deactivationReason: string | null;
    }>;
  };
}

export async function getAdminTrialQueue() {
  try {
    const data = await adminListTrials();
    const trials = (data.properties || []).map((p: any) => {
      const normalizedStatus =
        p.status === "paid_active" || p.subscriptionStatus === "active"
          ? "active"
          : p.status === "active"
            ? "trialing"
            : p.status;
      return {
        propertyId: p.propertyId,
        propertyName: p.propertyName || "Untitled Property",
        ownerName: p.ownerName || "Host Owner",
        ownerEmail: p.ownerEmail || "No email on file",
        planId: p.planId || "starter",
        totalUnits: Number(p.totalUnits) || 1,
        trialStart: p.trialStartAt || new Date().toISOString(),
        trialEnd: p.trialEndAt || new Date(Date.now() + 60 * 86400000).toISOString(),
        daysRemaining: p.remainingDays,
        status: normalizedStatus,
        subscriptionRestrictionActive: p.isDeactivated,
      };
    });
    return {
      trials,
      policy: {
        defaultTrialDays: data.defaultTrialDays || 60,
        gracePeriodDays: 3,
      },
    };
  } catch {
    return { trials: [], policy: { defaultTrialDays: 60, gracePeriodDays: 3 } };
  }
}

export async function adminAdjustTrial(input: {
  propertyId: string;
  action: "extend" | "reduce" | "custom_date";
  days?: number;
  customDate?: string;
  reason: string;
}) {
  if (!firebaseFunctions) throw new Error("Firebase Functions not configured.");
  const fn = httpsCallable(firebaseFunctions, "subscriptionAdminOperation");
  const result = await fn({
    action: "adjust_trial",
    propertyId: input.propertyId,
    adjustmentType:
      input.action === "extend"
        ? "extension"
        : input.action === "reduce"
          ? "reduction"
          : "custom_date",
    // Omit undefined optional keys so Firebase httpsCallable never serializes them as JSON null.
    ...(typeof input.days === "number" && Number.isFinite(input.days) ? { days: input.days } : {}),
    ...(input.customDate ? { customDate: input.customDate } : {}),
    reason: input.reason.trim(),
  });
  return result.data as {
    success: boolean;
    propertyId: string;
    newTrialEnd: string;
    message?: string;
  };
}

export async function adminDeactivateProperty(input: { propertyId: string; reason: string }) {
  if (!firebaseFunctions) throw new Error("Firebase Functions not configured.");
  const fn = httpsCallable(firebaseFunctions, "subscriptionAdminOperation");
  const result = await fn({
    action: "deactivate_property",
    propertyId: input.propertyId,
    reason: input.reason,
  });
  return result.data as {
    success: boolean;
    propertyId: string;
    restrictionActive: boolean;
    message?: string;
  };
}

export async function adminReactivateProperty(input: {
  propertyId: string;
  reason?: string;
  extendTrialDays?: number;
}) {
  if (!firebaseFunctions) throw new Error("Firebase Functions not configured.");
  const fn = httpsCallable(firebaseFunctions, "subscriptionAdminOperation");
  const result = await fn({
    action: "reactivate_property",
    propertyId: input.propertyId,
    ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
    ...(typeof input.extendTrialDays === "number" ? { extendDays: input.extendTrialDays } : {}),
  });
  return result.data as {
    success: boolean;
    propertyId: string;
    restrictionActive: boolean;
    message?: string;
  };
}

export async function adminUpdateTrialPolicy(input: {
  defaultTrialDays: number;
  gracePeriodDays?: number;
}) {
  if (!firebaseFunctions) throw new Error("Firebase Functions not configured.");
  const fn = httpsCallable(firebaseFunctions, "subscriptionAdminOperation");
  const result = await fn({
    action: "update_trial_policy",
    defaultTrialDays: input.defaultTrialDays,
    ...(typeof input.gracePeriodDays === "number" ? { gracePeriodDays: input.gracePeriodDays } : {}),
  });
  return result.data as {
    success: boolean;
    defaultTrialDays: number;
    message?: string;
  };
}
