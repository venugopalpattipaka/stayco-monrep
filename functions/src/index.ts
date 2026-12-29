import { initializeApp } from "firebase-admin/app";
import { getAuth, type UserRecord } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { onCall, onRequest, HttpsError } from "firebase-functions/https";
import { onDocumentWritten } from "firebase-functions/firestore";
import { onSchedule } from "firebase-functions/scheduler";
import { defineSecret } from "firebase-functions/params";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";
import { z } from "zod";
import { warn } from "firebase-functions/logger";
import {
  DEFAULT_PLATFORM_COMMISSION_PERCENT,
  calculateCommissionSplit,
  resolveCommissionPercent,
} from "./domain/commission.js";
import { resolveGstSlabPercent } from "./domain/gst.js";
import { submittedUnitFields } from "./domain/submittedUnits.js";
import {
  calculateSelectedAddOns,
  normalizePropertyAddOns,
  selectedAddOnsSchema,
} from "./domain/addOns.js";
import { validatePropertyDescription } from "./domain/propertyValidation.js";
import { validateIndiaCoordinates } from "./domain/indiaLocation.js";
import { setUnitBookingEnabled } from "./unitBookingControl.js";
import { setupUnitInventory } from "./unitInventorySetup.js";
import { ensureCustomerReference } from "./customerReferences.js";
export { assignBookingReference, assignGuestRecordId } from "./customerReferences.js";
export { ownerUnitBookingControl } from "./unitBookingControl.js";
import { paymentSecrets, webhookSecrets } from "./paymentSecrets.js";
import { unitBookingWorker, unitBookingService } from "./individualBookingApi.js";
import { notify } from "./notifications.js";
import { enqueueBookingNotifications, allNotificationSecrets } from "./notifications/index.js";
import { createCheckInCode } from "./checkIn.js";
export { individualBooking, processIndividualRefunds } from "./individualBookingApi.js";
export { couponCommand } from "./coupons.js";
import { normalizeCouponCode } from "./coupons.js";
export { checkInBooking } from "./checkIn.js";
export {
  requestEmailOtp,
  verifyEmailOtp,
  requestMobileOtp,
  verifyMobileOtp,
  syncEmailVerificationStatus,
} from "./authOtp.js";
export {
  resolveAuthorizedSession,
  createAuthHandoff,
  exchangeAuthHandoff,
  signOutSession,
} from "./auth/sessionHandoff.js";
import { syncUserClaims } from "./auth/sessionHandoff.js";
export { hostPayouts } from "./payouts.js";
export {
  deliverNotificationOutboxJob,
  deliverNotificationTask,
  sendMobilePushOnNotificationCreate,
  sendTestWhatsAppNotification,
  sendTestEmailNotification,
} from "./notifications/index.js";
export {
  subscriptionCheckout,
  verifySubscriptionPayment,
  cancelHostSubscription,
  subscriptionAdminOperation,
  razorpaySubscriptionWebhook,
  subscriptionTrialRemindersJob,
} from "./subscriptions/subscriptionApi.js";
export {
  invitePropertyStaff,
  getStaffInvitationDetails,
  acceptPropertyStaffInvitation,
  updatePropertyStaffStatus,
  updatePropertyStaffPermissions,
  getOwnerStaffMembers,
  getOwnerApprovalRequests,
  submitBookingApprovalRequest,
  reviewBookingApprovalRequest,
  recordSupervisorCheckIn,
  recordSupervisorCheckOut,
  getSupervisorAssignedProperties,
  getSupervisorBookings,
} from "./propertyStaffApi.js";
import { activateTrialOnPropertyApproval } from "./domain/subscriptionEntitlements.js";

initializeApp();
const r2AccountId = defineSecret("R2_ACCOUNT_ID");
const r2AccessKeyId = defineSecret("R2_ACCESS_KEY_ID");
const r2SecretAccessKey = defineSecret("R2_SECRET_ACCESS_KEY");
export { unitDetails } from "./unitDetailsApi.js";
export { mediaUpload } from "./mediaGateway.js";
export { manageUnitCatalogue } from "./unitCatalogue.js";
export { inventoryCommand, ownerAvailabilityBlock } from "./inventoryService.js";
export { adminWorkspace } from "./adminWorkspace.js";
export { serviceCities } from "./serviceCities.js";
export { sendAdminTestEmail } from "./email.js";
export {
  manageEmailTemplates,
  queueWelcomeEmails,
  queueBookingEmails,
  queuePaymentEmails,
  scheduleStayEmails,
  deliverWorkflowEmails,
} from "./workflowEmails.js";
export {
  queueAdminPropertyEmails,
  notifyPendingPropertyChanges,
  queueAdminHostEmails,
  queueAdminSupportEmails,
} from "./workflowEmails.js";
const assignableRoles = [
  "guest",
  "owner",
  "super_admin",
  "operations_admin",
  "property_reviewer",
  "finance_admin",
  "support_agent",
  "content_manager",
  "analyst",
] as const;
const staffRoleNames = [
  "super_admin",
  "operations_admin",
  "property_reviewer",
  "finance_admin",
  "support_agent",
  "content_manager",
  "analyst",
] as const;
const customStaffRolePattern = /^custom_[a-z0-9_]{3,40}$/;
function isStaffRoleName(role: string) {
  return (
    staffRoleNames.includes(role as (typeof staffRoleNames)[number]) ||
    customStaffRolePattern.test(role)
  );
}
function isKnownRole(role: string) {
  return role === "guest" || role === "owner" || isStaffRoleName(role);
}
const roleIdentifierSchema = z
  .string()
  .refine(
    (role) =>
      assignableRoles.includes(role as (typeof assignableRoles)[number]) ||
      customStaffRolePattern.test(role),
    "Invalid role identifier.",
  );
const staffRoleIdentifierSchema = z
  .string()
  .refine(
    (role) =>
      staffRoleNames.includes(role as (typeof staffRoleNames)[number]) ||
      customStaffRolePattern.test(role),
    "Invalid staff role identifier.",
  );
const staffPermissions = [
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
] as const;
const defaultRolePermissions: Record<string, readonly string[]> = {
  super_admin: staffPermissions,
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
const roleSchema = z.object({
  uid: z.string().min(1),
  role: roleIdentifierSchema,
});
const quoteSchema = z.object({
  propertyId: z.string().min(1),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guests: z.number().int().positive(),
  selectedAddOns: selectedAddOnsSchema.optional(),
});

const businessIdCounters = "systemCounters";

export function propertyPrefix(name: string) {
  const words =
    name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .match(/[A-Z]+/g) ?? [];
  return `${words[0]?.[0] ?? "P"}${words[1]?.[0] ?? "X"}`;
}

async function nextBusinessId(kind: "property" | "owner", prefix = "") {
  const db = getFirestore();
  return db.runTransaction(async (transaction) => {
    const counterRef = db.collection(businessIdCounters).doc(kind);
    const counter = await transaction.get(counterRef);
    const next = Number(counter.data()?.next ?? 0) + 1;
    if (!Number.isSafeInteger(next) || next < 1 || next > (kind === "property" ? 99999 : 999999))
      throw new HttpsError(
        "resource-exhausted",
        "The reference ID sequence needs administrator attention.",
      );
    transaction.set(counterRef, { next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return `${prefix}${String(next).padStart(kind === "property" ? 5 : 6, "0")}`;
  });
}

async function ensureOwnerRecordId(ownerId: string) {
  const db = getFirestore();
  return db.runTransaction(async (transaction) => {
    const ownerRef = db.collection("users").doc(ownerId);
    const owner = await transaction.get(ownerRef);
    if (!owner.exists) throw new HttpsError("not-found", "Owner profile not found.");
    const existing = owner.data()?.ownerRecordId;
    if (typeof existing === "string" && /^\d{6}$/.test(existing)) return existing;
    const counterRef = db.collection(businessIdCounters).doc("owner");
    const counter = await transaction.get(counterRef);
    const next = Number(counter.data()?.next ?? 0) + 1;
    if (!Number.isSafeInteger(next) || next < 1 || next > 999999)
      throw new HttpsError(
        "resource-exhausted",
        "The owner reference ID sequence needs administrator attention.",
      );
    const ownerRecordId = String(next).padStart(6, "0");
    transaction.set(counterRef, { next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    transaction.set(
      ownerRef,
      { ownerRecordId, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    return ownerRecordId;
  });
}

async function ensureStaffRecordId(staffId: string) {
  const db = getFirestore();
  return db.runTransaction(async (transaction) => {
    const staffRef = db.collection("users").doc(staffId);
    const staff = await transaction.get(staffRef);
    if (!staff.exists) throw new HttpsError("not-found", "Staff profile not found.");
    const existing = staff.data()?.staffRecordId;
    if (typeof existing === "string" && /^ST\d{6}$/.test(existing)) return existing;
    const counterRef = db.collection(businessIdCounters).doc("staff");
    const counter = await transaction.get(counterRef);
    const next = Number(counter.data()?.next ?? 0) + 1;
    if (!Number.isSafeInteger(next) || next < 1 || next > 999999)
      throw new HttpsError(
        "resource-exhausted",
        "The staff reference ID sequence needs attention.",
      );
    const staffRecordId = `ST${String(next).padStart(6, "0")}`;
    transaction.set(counterRef, { next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    transaction.set(
      staffRef,
      { staffRecordId, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    return staffRecordId;
  });
}

async function ensurePropertyRecordId(
  propertyRef: FirebaseFirestore.DocumentReference,
  name: string,
) {
  const property = await propertyRef.get();
  const data = property.data() ?? {};
  if (!property.exists) throw new HttpsError("not-found", "Property not found.");
  const ownerRecordId =
    typeof data.ownerRecordId === "string"
      ? data.ownerRecordId
      : typeof data.ownerId === "string"
        ? await ensureOwnerRecordId(data.ownerId)
        : null;
  return getFirestore().runTransaction(async (transaction) => {
    const current = await transaction.get(propertyRef);
    if (!current.exists) throw new HttpsError("not-found", "Property not found.");
    if (current.get("ownerId") !== data.ownerId)
      throw new HttpsError("aborted", "Property owner changed. Retry assignment.");
    const existing = current.get("propertyRecordId");
    if (typeof existing === "string" && /^[A-Z0-9]{2}\d{5}$/.test(existing)) {
      if (ownerRecordId && current.get("ownerRecordId") !== ownerRecordId)
        transaction.update(propertyRef, { ownerRecordId, updatedAt: FieldValue.serverTimestamp() });
      return existing;
    }
    const counterRef = getFirestore().collection(businessIdCounters).doc("property");
    const counter = await transaction.get(counterRef);
    const next = Number(counter.get("next") ?? 0) + 1;
    if (!Number.isSafeInteger(next) || next < 1 || next > 99999)
      throw new HttpsError(
        "resource-exhausted",
        "The property reference ID sequence needs administrator attention.",
      );
    const propertyRecordId = `${propertyPrefix(name)}${String(next).padStart(5, "0")}`;
    transaction.set(counterRef, { next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    transaction.update(propertyRef, {
      propertyRecordId,
      ...(ownerRecordId ? { ownerRecordId } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return propertyRecordId;
  });
}

/** Adds a stable display ID after owner-created drafts receive a property name. */
export const assignPropertyRecordId = onDocumentWritten(
  { document: "properties/{propertyId}", region: "asia-south1" },
  async (event) => {
    if (!event.data?.after.exists) return;
    const property = event.data.after.data();
    if (!property) return;
    if (typeof property.propertyRecordId === "string") return;
    const name = String(property.name ?? property.title ?? "").trim();
    if (name) await ensurePropertyRecordId(event.data.after.ref, name);
  },
);

/** Firebase UIDs remain internal; this is the staff-facing Owner ID. */
export const assignOwnerRecordId = onDocumentWritten(
  { document: "users/{ownerId}", region: "asia-south1" },
  async (event) => {
    if (!event.data?.after.exists) return;
    const user = event.data.after.data();
    if (!user) return;
    if (user.role === "owner" && typeof user.ownerRecordId !== "string")
      await ensureOwnerRecordId(event.params.ownerId);
  },
);
const contactCaseSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  category: z.enum(["question", "suggestion", "hosting", "collaboration", "other"]),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(20).max(4000),
});

function dateRange(checkIn: string, checkOut: string) {
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  if (end < start) throw new HttpsError("invalid-argument", "Check-out cannot be before check-in.");
  const dates: string[] = [];
  for (const current = start; current < end; current.setUTCDate(current.getUTCDate() + 1))
    dates.push(current.toISOString().slice(0, 10));
  if (!dates.length && checkIn === checkOut) dates.push(checkIn);
  return dates;
}

function indiaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function asNumber(value: unknown, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function includeServiceFee(rates: number[], baseAccommodation: number, serviceFee: number) {
  let allocated = 0;
  return rates.map((rate, index) => {
    const included =
      index === rates.length - 1
        ? serviceFee - allocated
        : Math.round((rate / baseAccommodation) * serviceFee);
    allocated += included;
    return rate + included;
  });
}

/** Public contact requests are validated server-side and remain staff-only in Firestore. */
export const createSupportCase = onCall({ region: "asia-south1" }, async (request) => {
  const parsed = contactCaseSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError(
      "invalid-argument",
      "Please provide your name, a valid email address, subject, and message.",
    );
  }

  const supportCase = getFirestore().collection("supportCases").doc();
  await supportCase.set({
    ...parsed.data,
    requesterId: request.auth?.uid ?? null,
    source: "contact_form",
    status: "open",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { caseId: supportCase.id };
});

/** Role grants are limited to Super Admin. Bootstrap is a one-time, verified-email recovery path. */
export const setUserRole = onCall({ region: "asia-south1" }, async (request) => {
  const result = roleSchema.safeParse(request.data);
  if (!result.success) throw new HttpsError("invalid-argument", "Invalid role request.");
  const db = getFirestore();
  const configuredBootstrapEmail = (
    process.env.SUPER_ADMIN_BOOTSTRAP_EMAIL ?? "superadmin@stayco.app"
  )
    .trim()
    .toLowerCase();
  const existingSuperAdmin = await db
    .collection("users")
    .where("role", "==", "super_admin")
    .limit(1)
    .get();
  const canBootstrap =
    process.env.ALLOW_SUPER_ADMIN_BOOTSTRAP !== "false" &&
    result.data.role === "super_admin" &&
    result.data.uid === request.auth?.uid &&
    request.auth?.token.email_verified === true &&
    Boolean(configuredBootstrapEmail) &&
    String(request.auth?.token.email ?? "").toLowerCase() === configuredBootstrapEmail &&
    existingSuperAdmin.empty;
  const callerRoles = Array.isArray(request.auth?.token.roles)
    ? (request.auth!.token.roles as string[])
    : [String(request.auth?.token.role ?? "")];
  if (!callerRoles.includes("super_admin") && !canBootstrap)
    throw new HttpsError("permission-denied", "Super Admin access is required.");
  const synced = isStaffRoleName(result.data.role)
    ? await syncUserClaims(result.data.uid, { replaceStaffRole: result.data.role })
    : result.data.role === "owner"
      ? await syncUserClaims(result.data.uid, {
          replaceStaffRole: null,
          addRoles: ["owner", "guest"],
        })
      : await syncUserClaims(result.data.uid, {
          replaceStaffRole: null,
          removeRoles: ["owner"],
          addRoles: ["guest"],
        });
  await db
    .collection("users")
    .doc(result.data.uid)
    .set(
      {
        role: synced.primaryRole,
        roles: synced.roles,
        ...(result.data.role === "super_admin" ? { profileComplete: true } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  return { ok: true };
});

/** Recalculates a quote from Firestore data. The browser must never authorise a total. */
export const quoteStay = onCall({ region: "asia-south1" }, async (request) => {
  const parsed = quoteSchema.safeParse(request.data);
  if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid quote request.");
  const input = parsed.data;
  const propertySnapshot = await getFirestore()
    .collection("properties")
    .doc(input.propertyId)
    .get();
  if (!propertySnapshot.exists) throw new HttpsError("not-found", "Property not found.");
  const property = propertySnapshot.data() ?? {};
  if (property.status !== "published" || property.approvalStatus !== "approved")
    throw new HttpsError("failed-precondition", "This property is not bookable.");
  if (input.guests > asNumber(property.guests))
    throw new HttpsError("invalid-argument", "This stay cannot accommodate that many guests.");

  const dates = dateRange(input.checkIn, input.checkOut);
  if (input.checkIn !== input.checkOut && dates.length < asNumber(property.minimumStay, 1))
    throw new HttpsError(
      "invalid-argument",
      "This stay does not meet the minimum-night requirement.",
    );
  if (input.checkIn < indiaToday())
    throw new HttpsError("failed-precondition", "These dates cannot be booked.");
  const advanceBookingDays = asNumber(property.advanceBookingDays);
  if (advanceBookingDays) {
    const latest = new Date(`${indiaToday()}T00:00:00Z`);
    latest.setUTCDate(latest.getUTCDate() + advanceBookingDays);
    if (input.checkIn > latest.toISOString().slice(0, 10))
      throw new HttpsError(
        "failed-precondition",
        "These dates are outside the advance-booking window.",
      );
  }

  const inventory = await Promise.all(
    dates.map((date) =>
      getFirestore().collection("availabilityDays").doc(`${input.propertyId}_${date}`).get(),
    ),
  );
  if (inventory.some((day) => ["held", "booked"].includes(String(day.data()?.status))))
    throw new HttpsError("failed-precondition", "One or more nights are no longer available.");
  const holds = await getFirestore()
    .collection("bookingHolds")
    .where("propertyId", "==", input.propertyId)
    .where("status", "==", "held")
    .where("expiresAt", ">", new Date())
    .get();
  if (
    holds.docs.some((hold) => {
      const value = hold.data();
      return dateRange(String(value.checkIn), String(value.checkOut)).some((date) =>
        dates.includes(date),
      );
    })
  )
    throw new HttpsError("failed-precondition", "One or more nights are temporarily held.");

  const dateRates =
    property.dateRates && typeof property.dateRates === "object"
      ? (property.dateRates as Record<string, unknown>)
      : {};
  const baseNightlyRates = dates.map((date) => {
    const override = asNumber(dateRates[date], -1);
    if (override >= 0) return override;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    return weekday === 0 || weekday === 6
      ? asNumber(
          property.weekendNightlyRate,
          Math.round(asNumber(property.basePrice) * (1 + asNumber(property.weekendPremium) / 100)),
        )
      : asNumber(property.basePrice);
  });
  const baseAccommodation = baseNightlyRates.reduce((sum, rate) => sum + rate, 0);
  const extraGuestFee =
    Math.max(0, input.guests - asNumber(property.includedGuests, asNumber(property.guests))) *
    asNumber(property.extraGuestFee) *
    dates.length;
  const cleaningFee = asNumber(property.cleaningFee);
  const serviceFee = 0;
  const nightlyRates = baseNightlyRates;
  const accommodation = nightlyRates.reduce((sum, rate) => sum + rate, 0);
  const discount = asNumber(property.discountAmount);
  const nightsCount = Math.max(1, dates.length);
  const taxableStayAmount = Math.max(0, accommodation + extraGuestFee - discount);
  const taxPercent = resolveGstSlabPercent(taxableStayAmount / nightsCount);
  const taxes = Math.round((taxableStayAmount * taxPercent) / 100);
  return {
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    nights: dates.length,
    nightlyRates,
    accommodation,
    cleaningFee,
    extraGuestFee,
    serviceFee,
    taxPercent,
    taxes,
    discount,
    total: accommodation + cleaningFee + extraGuestFee + taxes - discount,
    currency: "INR",
  };
});

const bookingSchema = quoteSchema.extend({
  idempotencyKey: z.string().trim().min(12).max(128).optional(),
  couponCode: z.string().trim().max(32).optional(),
  specialRequests: z.string().trim().max(2000).optional(),
  estimatedArrivalTime: z.string().trim().max(64).optional(),
  guestDetails: z.object({
    fullName: z.string().trim().min(2),
    email: z.string().email(),
    phone: z.string().trim().min(8).max(20),
  }),
  acceptedTerms: z.literal(true),
  acceptedCancellation: z.literal(true),
});
const ownerDecisionSchema = z.object({
  bookingId: z.string().min(1),
  decision: z.enum(["accept", "reject"]),
});
const paymentVerificationSchema = z.object({
  bookingId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});
const holdMinutes = 15;
type RazorpayPaymentEntity = {
  id?: string;
  order_id?: string;
  status?: string;
};
type RazorpayPaymentFetch = RazorpayPaymentEntity & {
  amount?: number;
  currency?: string;
};
type RazorpayWebhookPayload = {
  event?: string;
  payload?: { payment?: { entity?: RazorpayPaymentEntity } };
};

let cachedRootRazorpay: { keyId: string; keySecret: string; instance: Razorpay } | null = null;

function razorpay() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret)
    throw new HttpsError("failed-precondition", "Payments are not configured.");
  if (
    cachedRootRazorpay &&
    cachedRootRazorpay.keyId === keyId &&
    cachedRootRazorpay.keySecret === keySecret
  ) {
    return cachedRootRazorpay.instance;
  }
  const instance = new Razorpay({ key_id: keyId, key_secret: keySecret });
  cachedRootRazorpay = { keyId, keySecret, instance };
  return instance;
}

function paymentSignatureIsValid(
  orderId: string,
  paymentId: string,
  signature: string | undefined,
) {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || !orderId || !paymentId || !signature) return false;
  try {
    const expected = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(signature, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function webhookSignatureIsValid(
  rawBody: Buffer | string | undefined,
  signature: string | undefined,
) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !rawBody || !signature) return false;
  try {
    const bodyBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, "utf8");
    const expected = createHmac("sha256", secret).update(bodyBuffer).digest("hex");
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(signature, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function event(
  db: FirebaseFirestore.Firestore,
  bookingId: string,
  booking: FirebaseFirestore.DocumentData,
  fromStatus: string | null,
  toStatus: string,
  actorId: string,
  eventType: string,
  metadata: Record<string, string> = {},
) {
  return db.collection("bookingEvents").doc().set({
    bookingId,
    propertyId: booking.propertyId,
    guestId: booking.guestId,
    fromStatus,
    toStatus,
    actorId,
    eventType,
    metadata,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
}

function inventoryReference(propertyId: string, date: string) {
  return getFirestore().collection("availabilityDays").doc(`${propertyId}_${date}`);
}

async function calculateBookingQuote(
  property: FirebaseFirestore.DocumentData,
  input: z.infer<typeof quoteSchema> & { couponCode?: string },
  transaction?: FirebaseFirestore.Transaction,
  propertyId?: string,
) {
  if (input.guests > asNumber(property.guests))
    throw new HttpsError("invalid-argument", "This stay cannot accommodate that many guests.");
  const dates = dateRange(input.checkIn, input.checkOut);
  if (input.checkIn !== input.checkOut && dates.length < asNumber(property.minimumStay, 1))
    throw new HttpsError(
      "invalid-argument",
      "This stay does not meet the minimum-night requirement.",
    );
  if (
    input.checkIn < indiaToday() ||
    (property.allowSameDayBooking === false && input.checkIn === indiaToday())
  )
    throw new HttpsError("failed-precondition", "These dates cannot be booked.");
  const dateRates =
    property.dateRates && typeof property.dateRates === "object"
      ? (property.dateRates as Record<string, unknown>)
      : {};
  const baseNightlyRates = dates.map((date) => {
    const override = asNumber(dateRates[date], -1);
    if (override >= 0) return override;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    return weekday === 0 || weekday === 6
      ? asNumber(
          property.weekendNightlyRate,
          Math.round(asNumber(property.basePrice) * (1 + asNumber(property.weekendPremium) / 100)),
        )
      : asNumber(property.basePrice);
  });
  const baseAccommodation = baseNightlyRates.reduce((total, rate) => total + rate, 0);
  const extraGuestFee =
    Math.max(0, input.guests - asNumber(property.includedGuests, asNumber(property.guests))) *
    asNumber(property.extraGuestFee) *
    dates.length;
  const cleaningFee = asNumber(property.cleaningFee);
  const serviceFee = 0;
  const nightlyRates = baseNightlyRates;
  const accommodation = nightlyRates.reduce((total, rate) => total + rate, 0);
  const propertyDiscount = asNumber(property.discountAmount);
  const addOnResult = calculateSelectedAddOns(property.addOns, input.selectedAddOns, {
    nights: dates.length,
    guests: input.guests,
  });
  const nightsCount = Math.max(1, dates.length);
  const nightlyTariffPerUnit =
    Math.max(0, accommodation + extraGuestFee - propertyDiscount) / nightsCount;
  const taxPercent = resolveGstSlabPercent(nightlyTariffPerUnit);
  const taxes = Math.round(
    (Math.max(0, accommodation + extraGuestFee + addOnResult.addOnsTotal - propertyDiscount) *
      taxPercent) /
      100,
  );
  const preCouponSubtotal = Math.max(
    0,
    accommodation +
      cleaningFee +
      extraGuestFee +
      addOnResult.addOnsTotal +
      taxes -
      propertyDiscount,
  );
  let couponCode = "";
  let couponDiscount = 0;
  if (input.couponCode && transaction && propertyId) {
    couponCode = normalizeCouponCode(input.couponCode);
    const couponSnap = await transaction.get(getFirestore().doc(`coupons/${couponCode}`));
    const coupon = couponSnap.data();
    if (
      !couponSnap.exists ||
      !coupon?.active ||
      !(coupon.expiresAt instanceof Timestamp) ||
      coupon.expiresAt.toMillis() <= Date.now()
    ) {
      throw new HttpsError("failed-precondition", "This coupon is invalid or expired.");
    }
    if (
      coupon.scope === "host" &&
      (coupon.ownerId !== property.ownerId || coupon.propertyId !== propertyId)
    ) {
      throw new HttpsError("failed-precondition", "This coupon is not valid for this property.");
    }
    const percent = z.number().int().min(1).max(100).parse(coupon.discountPercent);
    couponDiscount = Math.floor((preCouponSubtotal * percent) / 100);
  }
  const discount = propertyDiscount + couponDiscount;
  return {
    dates,
    total: Math.max(0, preCouponSubtotal - couponDiscount),
    breakdown: {
      accommodation,
      cleaningFee,
      extraGuestFee,
      serviceFee,
      addOnsTotal: addOnResult.addOnsTotal,
      selectedAddOns: addOnResult.lines,
      taxPercent,
      taxes,
      discount,
      nights: dates.length,
      ...(couponCode ? { couponCode } : {}),
    },
  };
}

async function createPaymentOrder(bookingId: string, amount: number) {
  const order = await razorpay().orders.create({
    amount: Math.round(amount * 100),
    currency: "INR",
    receipt: bookingId,
    notes: { bookingId },
  });
  return { id: order.id, amount: order.amount, currency: order.currency };
}

async function startPayment(bookingId: string) {
  const db = getFirestore();
  const bookingRef = db.collection("bookings").doc(bookingId);
  const claim = await db.runTransaction(async (transaction) => {
    const bookingSnapshot = await transaction.get(bookingRef);
    if (!bookingSnapshot.exists) throw new HttpsError("not-found", "Booking not found.");
    const booking = bookingSnapshot.data() ?? {};
    if (
      !["payment_pending", "owner_accepted", "payment_processing"].includes(String(booking.status))
    )
      throw new HttpsError("failed-precondition", "This booking cannot be paid for.");
    if (String(booking.paymentStatus) === "paid")
      throw new HttpsError("failed-precondition", "This booking is already paid.");
    if (
      booking.holdExpiresAt instanceof Timestamp &&
      booking.holdExpiresAt.toMillis() <= Date.now()
    )
      throw new HttpsError("failed-precondition", "This payment window has expired.");
    if (typeof booking.razorpayOrderId === "string" && booking.razorpayOrderId) {
      return {
        mode: "existing" as const,
        booking,
        orderId: booking.razorpayOrderId,
        amount: Math.round(asNumber(booking.totalAmount) * 100),
      };
    }
    if (booking.orderState === "creating") {
      throw new HttpsError(
        "aborted",
        "Payment preparation is already in progress. Please wait a moment and retry.",
      );
    }
    transaction.update(bookingRef, {
      orderState: "creating",
      updatedAt: FieldValue.serverTimestamp(),
    });
    return {
      mode: "create" as const,
      booking,
      orderId: "",
      amount: Math.round(asNumber(booking.totalAmount) * 100),
    };
  });
  if (claim.mode === "existing") {
    return {
      bookingId,
      orderId: claim.orderId,
      amount: claim.amount,
      currency: "INR",
      keyId: process.env.RAZORPAY_KEY_ID ?? "",
    };
  }
  const booking = claim.booking;
  let order: { id: string; amount: number | string; currency: string };
  try {
    order = await createPaymentOrder(bookingId, asNumber(booking.totalAmount));
  } catch (err) {
    await bookingRef
      .update({ orderState: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() })
      .catch(() => undefined);
    throw err;
  }
  const batch = db.batch();
  batch.update(bookingRef, {
    status: "payment_processing",
    orderState: "ready",
    razorpayOrderId: order.id,
    updatedAt: FieldValue.serverTimestamp(),
  });
  batch.set(
    db.collection("payments").doc(bookingId),
    {
      bookingId,
      guestId: booking.guestId,
      status: "pending",
      amount: order.amount,
      amountRupees: booking.totalAmount,
      currency: "INR",
      razorpayOrderId: order.id,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  batch.set(db.collection("bookingEvents").doc(), {
    bookingId,
    propertyId: booking.propertyId,
    guestId: booking.guestId,
    fromStatus: String(booking.status),
    toStatus: "payment_processing",
    actorId: "system",
    eventType: "payment_order_created",
    metadata: { razorpayOrderId: order.id },
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return {
    bookingId,
    orderId: order.id,
    amount: order.amount,
    currency: "INR",
    keyId: process.env.RAZORPAY_KEY_ID ?? "",
  };
}

/** Creates either a request or an atomic payment hold. Client values are always revalidated. */
export const createBooking = onCall(
  {
    region: "asia-south1",
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    secrets: paymentSecrets,
  },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Please sign in to continue.");
    const parsed = bookingSchema.safeParse(request.data);
    if (!parsed.success)
      throw new HttpsError("invalid-argument", "Please check the booking details.");
    const input = parsed.data;
    const db = getFirestore();
    const propertyRef = db.collection("properties").doc(input.propertyId);
    const deterministicId = input.idempotencyKey
      ? `v1_${createHash("sha256").update(`${request.auth.uid}:${input.idempotencyKey}`).digest("hex").slice(0, 32)}`
      : null;
    const bookingRef = deterministicId
      ? db.collection("bookings").doc(deterministicId)
      : db.collection("bookings").doc();
    const holdRef = db.collection("bookingHolds").doc(bookingRef.id);
    let bookingMode = "request";
    let reusedExisting = false;
    let createdBooking: Record<string, unknown> | null = null;
    await db.runTransaction(async (transaction) => {
      if (deterministicId) {
        const existingSnap = await transaction.get(bookingRef);
        if (existingSnap.exists) {
          const existingData = existingSnap.data() ?? {};
          bookingMode = String(existingData.bookingMode ?? "request");
          reusedExisting = true;
          return;
        }
      }
      const propertySnapshot = await transaction.get(propertyRef);
      if (!propertySnapshot.exists) throw new HttpsError("not-found", "Property not found.");
      const property = propertySnapshot.data() ?? {};
      if (property.individualUnitBookingEnabled === true || property.inventoryVersion === 2)
        throw new HttpsError(
          "failed-precondition",
          "Select an individual unit before booking this property.",
        );
      if (property.subscriptionRestrictionActive === true)
        throw new HttpsError(
          "failed-precondition",
          "This property is currently unavailable for new bookings due to an expired subscription.",
        );
      if (property.status !== "published" || property.approvalStatus !== "approved")
        throw new HttpsError("failed-precondition", "This property is not bookable.");
      if (property.bookingMode !== "instant") {
        const dupRequests = await transaction.get(
          db
            .collection("bookings")
            .where("propertyId", "==", input.propertyId)
            .where("guestId", "==", request.auth!.uid)
            .where("status", "==", "requested")
            .limit(10),
        );
        if (
          (dupRequests?.docs ?? []).some((d) => {
            const b = d.data();
            return String(b.checkIn) < input.checkOut && String(b.checkOut) > input.checkIn;
          })
        ) {
          throw new HttpsError(
            "already-exists",
            "You already have a pending booking request for these dates.",
          );
        }
      }
      const quote = await calculateBookingQuote(property, input, transaction, input.propertyId);
      const inventory = await Promise.all(
        quote.dates.map((date) => transaction.get(inventoryReference(input.propertyId, date))),
      );
      if (inventory.some((day) => ["held", "booked"].includes(String(day.data()?.status))))
        throw new HttpsError(
          "aborted",
          "One or more nights were just booked. Please choose different dates.",
        );
      bookingMode = property.bookingMode === "instant" ? "instant" : "request";
      const status = bookingMode === "instant" ? "payment_pending" : "requested";
      const holdExpiresAt =
        bookingMode === "instant" ? Timestamp.fromMillis(Date.now() + holdMinutes * 60_000) : null;
      const booking = {
        guestId: request.auth!.uid,
        propertyId: input.propertyId,
        ownerId: property.ownerId,
        status,
        bookingMode,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        checkOutTime: input.checkIn === input.checkOut ? "23:59" : (property.checkOut ?? null),
        guestCount: input.guests,
        guestDetails: input.guestDetails,
        ...(input.specialRequests ? { specialRequests: input.specialRequests } : {}),
        ...(input.estimatedArrivalTime ? { estimatedArrivalTime: input.estimatedArrivalTime } : {}),
        ...(quote.breakdown.couponCode ? { couponCode: quote.breakdown.couponCode } : {}),
        totalAmount: quote.total,
        quote: quote.breakdown,
        ...(quote.breakdown.selectedAddOns.length
          ? {
              selectedAddOns: quote.breakdown.selectedAddOns,
              addOnsTotal: quote.breakdown.addOnsTotal,
            }
          : {}),
        currency: "INR",
        paymentStatus: "pending",
        holdExpiresAt,
        ...(bookingMode === "instant" ? { orderState: "creating" } : {}),
        razorpayOrderId: null,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      createdBooking = booking;
      transaction.set(bookingRef, booking);
      if (bookingMode === "instant") {
        transaction.set(holdRef, {
          bookingId: bookingRef.id,
          bookingRequestId: bookingRef.id,
          guestId: request.auth!.uid,
          propertyId: input.propertyId,
          unitId: "default",
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          status: "held",
          expiresAt: holdExpiresAt,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        quote.dates.forEach((date) =>
          transaction.set(
            inventoryReference(input.propertyId, date),
            {
              propertyId: input.propertyId,
              unitId: "default",
              date,
              status: "held",
              bookingId: bookingRef.id,
              price: null,
              minimumStay: null,
              updatedAt: FieldValue.serverTimestamp(),
              createdAt: FieldValue.serverTimestamp(),
            },
            { merge: true },
          ),
        );
      }
    });
    if (reusedExisting) {
      if (bookingMode === "request") {
        return { bookingId: bookingRef.id, mode: bookingMode };
      }
      return { ...(await startPayment(bookingRef.id)), mode: bookingMode };
    }
    const booking = createdBooking ?? ((await bookingRef.get()).data() ?? {});
    const logBatch = db.batch();
    logBatch.set(db.collection("bookingEvents").doc(), {
      bookingId: bookingRef.id,
      propertyId: booking.propertyId,
      guestId: booking.guestId,
      fromStatus: null,
      toStatus: String(booking.status),
      actorId: request.auth.uid,
      eventType: bookingMode === "instant" ? "instant_booking_started" : "booking_requested",
      metadata: {},
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    logBatch.set(db.collection("auditLogs").doc(), {
      actorId: request.auth.uid,
      action: "booking_created",
      targetType: "booking",
      targetId: bookingRef.id,
      status: "active",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    if (bookingMode === "request") {
      await Promise.all([
        logBatch.commit(),
        notify(
          String(booking.ownerId ?? ""),
          "New booking request",
          "A guest has requested dates for your property.",
        ),
      ]);
      return { bookingId: bookingRef.id, mode: bookingMode };
    }
    // Instant booking fast path: create Razorpay order in parallel with event/audit batch
    // (orderState="creating" was already claimed atomically in Transaction #1).
    const logCommitPromise = logBatch.commit();
    let order: { id: string; amount: number | string; currency: string };
    try {
      order = await createPaymentOrder(bookingRef.id, asNumber(booking.totalAmount));
    } catch (err) {
      await Promise.allSettled([
        logCommitPromise,
        bookingRef.update({
          orderState: FieldValue.delete(),
          updatedAt: FieldValue.serverTimestamp(),
        }),
      ]);
      throw err;
    }
    const finalBatch = db.batch();
    finalBatch.update(bookingRef, {
      status: "payment_processing",
      orderState: "ready",
      razorpayOrderId: order.id,
      updatedAt: FieldValue.serverTimestamp(),
    });
    finalBatch.set(
      db.collection("payments").doc(bookingRef.id),
      {
        bookingId: bookingRef.id,
        guestId: booking.guestId,
        status: "pending",
        amount: order.amount,
        amountRupees: booking.totalAmount,
        currency: "INR",
        razorpayOrderId: order.id,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    finalBatch.set(db.collection("bookingEvents").doc(), {
      bookingId: bookingRef.id,
      propertyId: booking.propertyId,
      guestId: booking.guestId,
      fromStatus: String(booking.status),
      toStatus: "payment_processing",
      actorId: "system",
      eventType: "payment_order_created",
      metadata: { razorpayOrderId: order.id },
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    await Promise.all([logCommitPromise, finalBatch.commit()]);
    return {
      bookingId: bookingRef.id,
      orderId: order.id,
      amount: order.amount,
      currency: "INR",
      keyId: process.env.RAZORPAY_KEY_ID ?? "",
      mode: bookingMode,
    };
  },
);

export const decideBookingRequest = onCall(
  { region: "asia-south1", secrets: paymentSecrets },
  async (request) => {
    const callerClaimedRoles = Array.isArray(request.auth?.token.roles)
      ? (request.auth!.token.roles as unknown[]).map(String)
      : [String(request.auth?.token.role ?? "")];
    const callerRole =
      callerClaimedRoles.find((r) => ["super_admin", "operations_admin", "owner"].includes(r)) ??
      String(request.auth?.token.role ?? "");
    if (!request.auth || !["owner", "super_admin", "operations_admin"].includes(callerRole))
      throw new HttpsError("permission-denied", "Owner access is required.");
    const parsed = ownerDecisionSchema.safeParse(request.data);
    if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid booking decision.");
    const db = getFirestore();
    const bookingRef = db.collection("bookings").doc(parsed.data.bookingId);
    const snapshot = await bookingRef.get();
    if (!snapshot.exists) throw new HttpsError("not-found", "Booking not found.");
    const booking = snapshot.data() ?? {};
    if (callerRole === "owner" && booking.ownerId !== request.auth.uid)
      throw new HttpsError("permission-denied", "This request belongs to another owner.");
    if (booking.status !== "requested")
      throw new HttpsError("failed-precondition", "This request has already been handled.");
    if (parsed.data.decision === "reject") {
      await bookingRef.update({
        status: "owner_rejected",
        updatedAt: FieldValue.serverTimestamp(),
      });
      await event(
        db,
        bookingRef.id,
        booking,
        "requested",
        "owner_rejected",
        request.auth.uid,
        "owner_rejected",
      );
      await notify(
        booking.guestId,
        "Booking request declined",
        "The host declined your booking request.",
      );
      return { bookingId: bookingRef.id, status: "owner_rejected" };
    }
    const expiresAt = Timestamp.fromMillis(Date.now() + holdMinutes * 60_000);
    await db.runTransaction(async (transaction) => {
      const property = await transaction.get(db.doc(`properties/${booking.propertyId}`));
      if (
        property.get("individualUnitBookingEnabled") === true ||
        property.get("inventoryVersion") === 2
      )
        throw new HttpsError(
          "failed-precondition",
          "Legacy requests must be resolved before enabling individual bookings.",
        );
      const dates = dateRange(String(booking.checkIn), String(booking.checkOut));
      const inventory = await Promise.all(
        dates.map((date) => transaction.get(inventoryReference(String(booking.propertyId), date))),
      );
      if (inventory.some((day) => ["held", "booked"].includes(String(day.data()?.status))))
        throw new HttpsError("aborted", "These dates are no longer available.");
      transaction.update(bookingRef, {
        status: "owner_accepted",
        holdExpiresAt: expiresAt,
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.set(db.collection("bookingHolds").doc(bookingRef.id), {
        bookingId: bookingRef.id,
        bookingRequestId: bookingRef.id,
        guestId: booking.guestId,
        propertyId: booking.propertyId,
        unitId: "default",
        checkIn: booking.checkIn,
        checkOut: booking.checkOut,
        status: "held",
        expiresAt,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      dates.forEach((date) =>
        transaction.set(
          inventoryReference(String(booking.propertyId), date),
          {
            propertyId: booking.propertyId,
            unitId: "default",
            date,
            status: "held",
            bookingId: bookingRef.id,
            price: null,
            minimumStay: null,
            updatedAt: FieldValue.serverTimestamp(),
            createdAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        ),
      );
    });
    const payment = await startPayment(bookingRef.id);
    await event(
      db,
      bookingRef.id,
      booking,
      "requested",
      "owner_accepted",
      request.auth.uid,
      "owner_accepted",
    );
    await notify(
      booking.guestId,
      "Booking request accepted",
      "Your payment window is now open to confirm this stay.",
    );
    return { ...payment, status: "payment_processing" };
  },
);

async function confirmPayment(
  bookingId: string,
  orderId: string,
  paymentId: string,
  source: string,
): Promise<{ bookingId: string; status: "confirmed" | "refund_pending" }> {
  const db = getFirestore();
  const bookingRef = db.collection("bookings").doc(bookingId);
  const outcome = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(bookingRef);
    if (!snapshot.exists) throw new HttpsError("not-found", "Booking not found.");
    const booking = snapshot.data() ?? {};
    if (booking.status === "confirmed") return { bookingId, status: "confirmed" as const };
    if (["cancelled", "refund_pending", "refunded"].includes(booking.status))
      return { bookingId, status: "refund_pending" as const };
    if (booking.razorpayOrderId !== orderId)
      throw new HttpsError("permission-denied", "Payment order does not match this booking.");

    const holdExpired =
      booking.holdExpiresAt instanceof Timestamp && booking.holdExpiresAt.toMillis() <= Date.now();

    const dates = dateRange(String(booking.checkIn), String(booking.checkOut));
    const inventory = await Promise.all(
      dates.map((date) => transaction.get(inventoryReference(String(booking.propertyId), date))),
    );
    const datesUnavailable = inventory.some(
      (day) =>
        String(day.data()?.bookingId) !== bookingId &&
        ["held", "booked"].includes(String(day.data()?.status)),
    );

    if (holdExpired || datesUnavailable) {
      const status = "refund_pending" as const;
      const refundAmount = Math.round(asNumber(booking.totalAmount) * 100);
      transaction.update(bookingRef, {
        status,
        paymentStatus: "paid",
        razorpayPaymentId: paymentId,
        refundAmount,
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.set(
        db.collection("payments").doc(bookingId),
        {
          bookingId,
          guestId: booking.guestId,
          status: "refund_pending",
          amount: refundAmount,
          amountRupees: booking.totalAmount,
          currency: "INR",
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId,
          verifiedBy: source,
          updatedAt: FieldValue.serverTimestamp(),
          createdAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      transaction.set(
        db.collection("unitRefunds").doc(bookingId),
        {
          bookingId,
          guestId: booking.guestId,
          paymentId,
          amount: refundAmount,
          status: "pending",
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      transaction.update(db.collection("bookingHolds").doc(bookingId), {
        status: "expired",
        updatedAt: FieldValue.serverTimestamp(),
      });
      if (holdExpired || datesUnavailable) {
        inventory.forEach((day) => {
          if (
            String(day.data()?.bookingId) === bookingId &&
            String(day.data()?.status) === "held"
          ) {
            transaction.set(
              day.ref,
              { status: "available", bookingId: null, updatedAt: FieldValue.serverTimestamp() },
              { merge: true },
            );
          }
        });
      }
      return { bookingId, status };
    }

    const split = calculateCommissionSplit(
      booking.totalAmount,
      resolveCommissionPercent(
        booking.commissionPercent,
        null,
        DEFAULT_PLATFORM_COMMISSION_PERCENT,
      ),
    );
    transaction.update(bookingRef, {
      status: "confirmed",
      paymentStatus: "paid",
      razorpayPaymentId: paymentId,
      commissionPercent: split.commissionPercent,
      commissionAmount: split.commissionAmount,
      hostNetAmount: split.hostNetAmount,
      confirmedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    createCheckInCode(transaction, bookingId, String(booking.guestId), db);
    transaction.set(
      db.collection("payments").doc(bookingId),
      {
        bookingId,
        guestId: booking.guestId,
        status: "paid",
        amount: Math.round(asNumber(booking.totalAmount) * 100),
        amountRupees: booking.totalAmount,
        commissionPercent: split.commissionPercent,
        commissionAmount: split.commissionAmount,
        hostNetAmount: split.hostNetAmount,
        currency: "INR",
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        verifiedBy: source,
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    transaction.update(db.collection("bookingHolds").doc(bookingId), {
      status: "confirmed",
      updatedAt: FieldValue.serverTimestamp(),
    });
    dates.forEach((date) =>
      transaction.set(
        inventoryReference(String(booking.propertyId), date),
        {
          status: "booked",
          bookingId,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      ),
    );
    return { bookingId, status: "confirmed" as const };
  });

  const booking = (await bookingRef.get()).data() ?? {};
  if (outcome.status === "confirmed") {
    await event(
      db,
      bookingId,
      booking,
      "payment_processing",
      "confirmed",
      "system",
      "payment_verified",
      { source, paymentId },
    );
    await Promise.all([
      notify(
        booking.guestId,
        "Booking confirmed",
        "Your payment was verified and your stay is confirmed.",
      ),
      notify(
        booking.ownerId,
        "Booking confirmed",
        "A guest payment was verified for one of your stays.",
      ),
    ]);
    try {
      await enqueueBookingNotifications(db, bookingId, `direct_${bookingId}_${Date.now()}`);
    } catch (err) {
      warn("Recoverable booking notification outbox enqueue failure", {
        bookingId,
        error: String(err),
      });
    }
  } else if (outcome.status === "refund_pending") {
    await event(
      db,
      bookingId,
      booking,
      "payment_processing",
      "refund_pending",
      "system",
      "hold_expired_refund_queued",
      { source, paymentId },
    );
    await notify(
      booking.guestId,
      "Payment received - refund initiated",
      "Your payment arrived after the hold window expired. A full refund has been initiated.",
    );
  }
  return outcome;
}

async function assertCapturedPayment(bookingId: string, orderId: string, paymentId: string) {
  const booking = await getFirestore().collection("bookings").doc(bookingId).get();
  const payment = (await razorpay().payments.fetch(paymentId)) as unknown as RazorpayPaymentFetch;
  if (
    !booking.exists ||
    payment.order_id !== orderId ||
    payment.amount !== Math.round(asNumber(booking.data()?.totalAmount) * 100) ||
    payment.currency !== "INR" ||
    payment.status !== "captured"
  )
    throw new HttpsError("failed-precondition", "Payment is not captured for this booking.");
}

export const verifyBookingPayment = onCall(
  {
    region: "asia-south1",
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    secrets: [...paymentSecrets, ...allNotificationSecrets],
  },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Please sign in to continue.");
    const parsed = paymentVerificationSchema.safeParse(request.data);
    if (!parsed.success)
      throw new HttpsError("invalid-argument", "Invalid payment verification data.");
    const booking = await getFirestore().collection("bookings").doc(parsed.data.bookingId).get();
    if (!booking.exists || booking.data()?.guestId !== request.auth.uid)
      throw new HttpsError("permission-denied", "Booking access denied.");
    if (
      !paymentSignatureIsValid(
        parsed.data.razorpayOrderId,
        parsed.data.razorpayPaymentId,
        parsed.data.razorpaySignature,
      )
    )
      throw new HttpsError("permission-denied", "Payment signature could not be verified.");
    if (booking.get("inventoryVersion") === 2) {
      const user = await getAuth().getUser(request.auth.uid);
      if (
        user.disabled ||
        !request.auth.token.auth_time ||
        request.auth.token.auth_time * 1000 < Date.parse(user.tokensValidAfterTime ?? "1970-01-01")
      )
        throw new HttpsError("permission-denied", "An active session is required.");
      return unitBookingService({
        uid: user.uid,
        role: String(user.customClaims?.role ?? "guest"),
      }).confirm(parsed.data.bookingId, parsed.data.razorpayOrderId, parsed.data.razorpayPaymentId);
    }
    await assertCapturedPayment(
      parsed.data.bookingId,
      parsed.data.razorpayOrderId,
      parsed.data.razorpayPaymentId,
    );
    const outcome = await confirmPayment(
      parsed.data.bookingId,
      parsed.data.razorpayOrderId,
      parsed.data.razorpayPaymentId,
      "checkout_callback",
    );
    return { bookingId: parsed.data.bookingId, status: outcome.status };
  },
);

export const startBookingPayment = onCall(
  {
    region: "asia-south1",
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    secrets: paymentSecrets,
  },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Please sign in to continue.");
    const parsed = z.object({ bookingId: z.string().min(1) }).safeParse(request.data);
    if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid booking ID.");
    const snap = await getFirestore().collection("bookings").doc(parsed.data.bookingId).get();
    if (!snap.exists || snap.data()?.guestId !== request.auth.uid)
      throw new HttpsError("permission-denied", "Booking access denied.");
    if (snap.get("inventoryVersion") === 2) {
      return {
        ...(await unitBookingService({
          uid: request.auth.uid,
          role: String(request.auth.token.role ?? "guest"),
        }).startPayment(parsed.data.bookingId)),
        keyId: process.env.RAZORPAY_KEY_ID ?? "",
        mode: "instant" as const,
      };
    }
    return { ...(await startPayment(parsed.data.bookingId)), mode: "instant" as const };
  },
);

export const razorpayWebhook = onRequest(
  {
    region: "asia-south1",
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    secrets: [...webhookSecrets, ...allNotificationSecrets],
  },
  async (request, response) => {
    if (
      request.method !== "POST" ||
      !webhookSignatureIsValid(request.rawBody, request.header("x-razorpay-signature"))
    ) {
      response.status(400).send("Invalid webhook signature.");
      return;
    }
    const payload = request.body as RazorpayWebhookPayload & {
      payload?: {
        payment?: { entity?: RazorpayPaymentEntity };
        refund?: {
          entity?: { id?: string; payment_id?: string; amount?: number; status?: string };
        };
      };
    };
    const eventType = payload.event ?? "";
    const payment = payload.payload?.payment?.entity;
    const refund = payload.payload?.refund?.entity;
    const paymentId = payment?.id ?? refund?.payment_id;
    const orderId = payment?.order_id;

    if (!paymentId && !orderId) {
      response.status(200).send("Ignored.");
      return;
    }

    const db = getFirestore();
    const webhookMarkerRef = db
      .collection("paymentWebhooks")
      .doc(`${eventType}_${paymentId ?? orderId}`);

    // Atomic idempotency claim: prevents concurrent duplicate webhook execution
    const webhookClaim = await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(webhookMarkerRef);
      if (existing.exists && existing.data()?.status === "completed") {
        return "duplicate" as const;
      }
      transaction.set(
        webhookMarkerRef,
        {
          event: eventType,
          paymentId: paymentId ?? null,
          orderId: orderId ?? null,
          status: "processing",
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      return "process" as const;
    });
    if (webhookClaim === "duplicate") {
      response.status(200).send("Duplicate.");
      return;
    }

    // Handle refund events
    if (eventType === "refund.processed" || eventType === "refund.created") {
      if (refund?.payment_id) {
        const refundPayments = await db
          .collection("payments")
          .where("razorpayPaymentId", "==", refund.payment_id)
          .limit(1)
          .get();
        if (!refundPayments.empty) {
          const bId = refundPayments.docs[0].id;
          if (eventType === "refund.processed") {
            await db.runTransaction(async (transaction) => {
              const bRef = db.collection("bookings").doc(bId);
              const bSnap = await transaction.get(bRef);
              const totalPaise = Math.round(asNumber(bSnap.data()?.totalAmount) * 100);
              const refundedPaise = Number(refund.amount ?? totalPaise);
              const paymentStatus =
                totalPaise > 0 && refundedPaise < totalPaise ? "partially_refunded" : "refunded";
              transaction.update(bRef, {
                status: "refunded",
                paymentStatus,
                updatedAt: FieldValue.serverTimestamp(),
              });
              transaction.update(db.collection("payments").doc(bId), {
                status: paymentStatus,
                updatedAt: FieldValue.serverTimestamp(),
              });
              transaction.set(
                db.collection("unitRefunds").doc(bId),
                {
                  status: "processed",
                  refundId: refund.id ?? null,
                  providerStatus: refund.status ?? "processed",
                  updatedAt: FieldValue.serverTimestamp(),
                },
                { merge: true },
              );
            });
          }
        }
      }
      await webhookMarkerRef.set(
        {
          event: eventType,
          paymentId: paymentId ?? null,
          refundId: refund?.id ?? null,
          status: "completed",
          createdAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      response.status(200).send("OK");
      return;
    }

    if (!orderId || !paymentId) {
      response.status(200).send("Ignored.");
      return;
    }

    const unitPayment = await db
      .collection("payments")
      .where("razorpayOrderId", "==", orderId)
      .limit(1)
      .get();
    if (unitPayment.empty) {
      response.status(503).send("Order is not recorded yet. Retry.");
      return;
    }

    const bookingId = unitPayment.docs[0].id;
    const isV2 = unitPayment.docs[0].get("inventoryVersion") === 2;

    if (eventType === "payment.captured" || eventType === "order.paid") {
      if (isV2) {
        await unitBookingWorker().confirm(bookingId, orderId, paymentId);
      } else {
        await assertCapturedPayment(bookingId, orderId, paymentId);
        await confirmPayment(bookingId, orderId, paymentId, "webhook");
      }
    } else if (eventType === "payment.failed") {
      // Never downgrade confirmed, paid, or refunded bookings on out-of-order failed events
      await db.runTransaction(async (transaction) => {
        const bRef = db.collection("bookings").doc(bookingId);
        const bSnap = await transaction.get(bRef);
        const bData = bSnap.data() ?? {};
        const protectedStatuses = new Set([
          "confirmed",
          "checked_in",
          "refund_pending",
          "refunded",
          "cancelled",
          "cancelled_by_owner",
        ]);
        if (
          !bSnap.exists ||
          protectedStatuses.has(String(bData.status)) ||
          bData.paymentStatus === "paid"
        ) {
          return;
        }
        transaction.update(bRef, {
          status: "payment_failed",
          paymentStatus: "failed",
          updatedAt: FieldValue.serverTimestamp(),
        });
        transaction.set(
          db.collection("payments").doc(bookingId),
          { status: "failed", updatedAt: FieldValue.serverTimestamp() },
          { merge: true },
        );
      });
    }

    // Mark webhook processing as completed
    await webhookMarkerRef.set(
      {
        event: eventType,
        paymentId,
        orderId,
        status: "completed",
        createdAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    response.status(200).send("OK");
  },
);

export const expireBookingHolds = onSchedule(
  { region: "asia-south1", schedule: "every 5 minutes" },
  async () => {
    const db = getFirestore();
    const health = db.doc("systemJobHealth/expireBookingHolds");
    await health.set(
      { lastStartedAt: FieldValue.serverTimestamp(), status: "running" },
      { merge: true },
    );
    try {
      const expired = await db
        .collection("bookingHolds")
        .where("status", "==", "held")
        .where("expiresAt", "<=", Timestamp.now())
        .limit(100)
        .get();
      if (expired.size >= 80) {
        warn("High expired bookingHolds backlog detected", {
          alertType: "hold_expiry_high_backlog",
          expiredCount: expired.size,
        });
      }
      await Promise.all(
        expired.docs.map(async (hold) => {
          const value = hold.data();
          if (value.inventoryVersion === 2) {
            await unitBookingWorker().expire(String(value.bookingId));
            return;
          }
          const datesList = dateRange(String(value.checkIn), String(value.checkOut));
          await db.runTransaction(async (transaction) => {
            const bookingRef = db.collection("bookings").doc(String(value.bookingId));
            const dayRefs = datesList.map((date) =>
              inventoryReference(String(value.propertyId), date),
            );
            const [booking, ...daySnaps] = await Promise.all([
              transaction.get(bookingRef),
              ...dayRefs.map((ref) => transaction.get(ref)),
            ]);
            const currentStatus = String(booking.data()?.status ?? "");
            if (
              !booking.exists ||
              !["payment_pending", "payment_processing"].includes(currentStatus)
            ) {
              transaction.update(hold.ref, {
                status: "expired",
                updatedAt: FieldValue.serverTimestamp(),
              });
              return;
            }
            transaction.update(hold.ref, {
              status: "expired",
              updatedAt: FieldValue.serverTimestamp(),
            });
            transaction.update(bookingRef, {
              status: "expired",
              updatedAt: FieldValue.serverTimestamp(),
            });
            daySnaps.forEach((daySnap, i) => {
              if (String(daySnap.data()?.bookingId) === String(value.bookingId)) {
                transaction.set(
                  dayRefs[i],
                  {
                    status: "available",
                    bookingId: null,
                    updatedAt: FieldValue.serverTimestamp(),
                  },
                  { merge: true },
                );
              }
            });
          });
        }),
      );
      await health.set(
        {
          lastCompletedAt: FieldValue.serverTimestamp(),
          status: "completed",
          processedCount: expired.size,
        },
        { merge: true },
      );
    } catch (err) {
      await health
        .set(
          {
            status: "failed",
            lastError: err instanceof Error ? err.message : String(err),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        )
        .catch(() => undefined);
      throw err;
    }
  },
);

export const healthz = onRequest(
  { region: "asia-south1", maxInstances: 2 },
  async (request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.status(405).send("Method Not Allowed");
      return;
    }
    try {
      await getFirestore().doc("settings/commission").get();
      response.status(200).json({
        ok: true,
        region: "asia-south1",
        timestamp: new Date().toISOString(),
      });
    } catch {
      response.status(503).json({ ok: false, region: "asia-south1" });
    }
  },
);

const adminOperationSchema = z.object({
  action: z.enum([
    "property_status",
    "unit_booking_toggle",
    "unit_inventory_setup",
    "property_verify",
    "property_update",
    "block_inventory",
    "commission",
    "role",
    "owner_application_status",
    "owner_application_update",
    "account_status",
    "property_create",
    "owner_manual_create",
    "staff_manual_assign",
    "reconcile_user_directory",
    "directory_list",
    "role_permissions",
    "backfill_business_ids",
    "migrate_public_media",
  ]),
  targetId: z.string().optional(),
  enabled: z.boolean().optional(),
  cancellationPolicy: z.enum(["flexible", "moderate", "strict"]).optional(),
  unitId: z.string().optional(),
  status: z.string().optional(),
  note: z.string().max(1000).optional(),
  propertyId: z.string().optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  commissionPercent: z.number().min(0).max(100).optional(),
  role: roleIdentifierSchema.optional(),
  email: z.string().email().optional(),
  phone: z
    .string()
    .regex(/^\+[1-9]\d{7,14}$/)
    .optional(),
  title: z.string().trim().min(3).max(120).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  state: z.string().trim().min(2).max(80).optional(),
  ownerId: z.string().min(1).optional(),
  migrationReportId: z.string().optional(),
  migrationCursor: z.number().int().nonnegative().optional(),
  migrationBatchSize: z.number().int().min(1).max(5).optional(),
  basePrice: z.number().int().positive().optional(),
  propertyData: z.record(z.string(), z.unknown()).optional(),
  applyPendingChanges: z.boolean().optional(),
  permissionRole: staffRoleIdentifierSchema.optional(),
  permissions: z.array(z.enum(staffPermissions)).max(staffPermissions.length).optional(),
  directory: z.enum(["hosts", "guests", "staff"]).optional(),
});
const propertyTransitions: Record<string, string[]> = {
  draft: ["under_review"],
  submitted: ["under_review", "changes_requested", "approved", "rejected"],
  under_review: ["changes_requested", "approved", "rejected"],
  changes_requested: ["under_review", "rejected"],
  approved: ["published", "suspended", "rejected"],
  published: ["suspended"],
  suspended: ["approved", "published"],
  rejected: ["under_review", "approved"],
};

async function promotePendingPropertyImages(propertyId: string, ownerId: string, images: unknown) {
  if (!Array.isArray(images) || !ownerId) return images;
  const pending = images.filter(
    (image): image is Record<string, unknown> =>
      Boolean(image && typeof image === "object" && typeof image.path === "string") &&
      String((image as Record<string, unknown>).path).startsWith(`user-uploads/${ownerId}/`),
  );
  if (!pending.length) return images;
  const accountId = r2AccountId.value().trim();
  const bucket = process.env.R2_BUCKET?.trim();
  const baseUrl = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/$/, "");
  if (!accountId || !bucket || !baseUrl)
    throw new Error("R2 publishing configuration is incomplete.");
  const { PutObjectCommand, S3Client } = await import("@aws-sdk/client-s3");
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: r2AccessKeyId.value().trim(),
      secretAccessKey: r2SecretAccessKey.value().trim(),
    },
  });
  const sourceBucket = getStorage().bucket();
  const copied: Array<{
    source: ReturnType<typeof sourceBucket.file>;
    target: Record<string, unknown>;
  }> = [];
  for (const image of pending) {
    const sourcePath = String(image.path);
    const file = sourceBucket.file(sourcePath);
    const [contents, metadata] = await Promise.all([file.download(), file.getMetadata()]);
    const fileName = sourcePath.split("/").at(-1) ?? `${randomBytes(16).toString("hex")}.jpg`;
    const key = `property-images/${ownerId}/${propertyId}/${fileName}`;
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: contents[0],
        ContentType: metadata[0].contentType ?? "application/octet-stream",
      }),
    );
    copied.push({
      source: file,
      target: {
        ...image,
        path: key,
        url: `${baseUrl}/${key.split("/").map(encodeURIComponent).join("/")}`,
      },
    });
  }
  await Promise.all(copied.map(({ source }) => source.delete()));
  const replacements = new Map(copied.map(({ source, target }) => [source.name, target]));
  return images.map((image) => {
    const path =
      image && typeof image === "object"
        ? String((image as Record<string, unknown>).path ?? "")
        : "";
    return replacements.get(sourceBucket.file(path).name) ?? image;
  });
}

/** Audited administrative changes; clients cannot write operational records directly. */
export const adminOperation = onCall(
  {
    region: "asia-south1",
    timeoutSeconds: 540,
    secrets: [r2AccountId, r2AccessKeyId, r2SecretAccessKey],
  },
  async (request) => {
    const parsed = adminOperationSchema.safeParse(request.data);
    if (!parsed.success) throw new HttpsError("invalid-argument", "Invalid administrative action.");
    const input = parsed.data;
    if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to continue.");
    const caller = await getAuth().getUser(request.auth.uid);
    const callerClaimRoles = Array.isArray(caller.customClaims?.roles)
      ? (caller.customClaims!.roles as unknown[]).map(String)
      : [];
    const callerRole =
      callerClaimRoles.find((r) => isStaffRoleName(r)) ?? String(caller.customClaims?.role ?? "");
    if (
      caller.disabled ||
      !isStaffRoleName(callerRole) ||
      !Number.isFinite(Number(request.auth.token.auth_time)) ||
      Number(request.auth.token.auth_time) * 1000 <
        Date.parse(caller.tokensValidAfterTime ?? "1970-01-01")
    )
      throw new HttpsError(
        "permission-denied",
        "Your staff session is no longer active. Sign in again.",
      );
    const db = getFirestore();
    const roleDefinition = await db.collection("roleDefinitions").doc(callerRole).get();
    const configured = roleDefinition.data()?.permissions;
    const effectivePermissions = new Set(
      Array.isArray(configured)
        ? configured.filter((permission): permission is string => typeof permission === "string")
        : (defaultRolePermissions[callerRole] ?? []),
    );
    const can = (permission: string) =>
      callerRole === "super_admin" || effectivePermissions.has(permission);
    if (input.action === "migrate_public_media") {
      if (callerRole !== "super_admin")
        throw new HttpsError("permission-denied", "Only a Super Admin can migrate public media.");
      const { migratePublicMediaBatch } = await import("./mediaMigration.js");
      return migratePublicMediaBatch(db, caller.uid, {
        reportId: input.migrationReportId,
        cursor: input.migrationCursor,
        batchSize: input.migrationBatchSize,
      });
    }
    if (input.action === "unit_inventory_setup") {
      if (!can("properties.review"))
        throw new HttpsError("permission-denied", "Property review access is required.");
      if (!input.targetId || !input.cancellationPolicy)
        throw new HttpsError("invalid-argument", "Property and cancellation policy are required.");
      return setupUnitInventory(db, caller.uid, input.targetId, input.cancellationPolicy);
    }
    if (input.action === "unit_booking_toggle") {
      if (!can("properties.review"))
        throw new HttpsError("permission-denied", "Property review access is required.");
      if (!input.targetId || typeof input.enabled !== "boolean")
        throw new HttpsError("invalid-argument", "Property and booking state are required.");
      return setUnitBookingEnabled(
        db,
        caller.uid,
        input.targetId,
        input.enabled,
        false,
        input.unitId,
      );
    }
    if (
      ["property_status", "property_verify", "property_update"].includes(input.action) &&
      !can("properties.review")
    )
      throw new HttpsError("permission-denied", "Property review access is required.");
    if (input.action === "block_inventory" && !can("properties.review"))
      throw new HttpsError("permission-denied", "Operations access is required.");
    if (
      ["owner_application_status", "owner_application_update"].includes(input.action) &&
      !can("owners.verify")
    )
      throw new HttpsError("permission-denied", "Operations access is required.");
    if (input.action === "account_status" && !can("guests.suspend"))
      throw new HttpsError("permission-denied", "Guest account access is required.");
    if (
      ["property_create", "owner_manual_create", "staff_manual_assign"].includes(input.action) &&
      callerRole !== "super_admin"
    )
      throw new HttpsError("permission-denied", "Super Admin access is required.");
    if (input.action === "reconcile_user_directory" && callerRole !== "super_admin")
      throw new HttpsError("permission-denied", "Super Admin access is required.");
    if (input.action === "backfill_business_ids" && callerRole !== "super_admin")
      throw new HttpsError("permission-denied", "Super Admin access is required.");
    if (input.action === "directory_list") {
      const requiredPermission =
        input.directory === "hosts"
          ? "owners.read"
          : input.directory === "staff"
            ? "staff.manage"
            : "guests.read";
      if (!can(requiredPermission))
        throw new HttpsError("permission-denied", "Directory access is required.");
    }
    if (input.action === "commission" && !can("payouts.manage"))
      throw new HttpsError("permission-denied", "Finance access is required.");
    if (["role", "role_permissions"].includes(input.action) && callerRole !== "super_admin")
      throw new HttpsError("permission-denied", "Super Admin access is required.");
    if (input.action === "directory_list") {
      if (!input.directory) throw new HttpsError("invalid-argument", "Choose a user directory.");
      const [users, properties, applications, guestBookings] = await Promise.all([
        db.collection("users").get(),
        db.collection("properties").select("ownerId", "name", "title").get(),
        db.collection("ownerApplications").where("status", "==", "approved").get(),
        input.directory === "guests"
          ? db
              .collection("bookings")
              .select(
                "guestId",
                "bookingReference",
                "reference",
                "propertyId",
                "propertyName",
                "totalAmount",
                "status",
                "paymentStatus",
                "checkIn",
                "checkOut",
                "createdAt",
              )
              .get()
          : Promise.resolve(null),
      ]);
      const authUsers: UserRecord[] = [];
      let pageToken: string | undefined;
      do {
        const page = await getAuth().listUsers(1000, pageToken);
        authUsers.push(...page.users);
        pageToken = page.pageToken;
      } while (pageToken);
      const profiles = new Map(users.docs.map((user) => [user.id, user.data()]));
      const propertyCounts = new Map<string, number>();
      const propertyNames = new Map<string, string>();
      for (const property of properties.docs) {
        const pData = property.data();
        const ownerId = pData.ownerId;
        if (typeof ownerId === "string")
          propertyCounts.set(ownerId, (propertyCounts.get(ownerId) ?? 0) + 1);
        const pName = String(pData.name ?? pData.title ?? "").trim();
        if (pName) propertyNames.set(property.id, pName);
      }

      type GuestBookingSummary = {
        id: string;
        reference: string;
        propertyId: string | null;
        propertyName: string;
        checkIn: string;
        checkOut: string;
        status: string;
        paymentStatus: string;
        totalAmount: number;
        sortAt: number;
      };
      const guestBookingMap = new Map<
        string,
        {
          bookingCount: number;
          confirmedBookingCount: number;
          totalSpent: number;
          items: GuestBookingSummary[];
        }
      >();
      if (guestBookings) {
        for (const bDoc of guestBookings.docs) {
          const b = bDoc.data();
          const gId = typeof b.guestId === "string" ? b.guestId : "";
          if (!gId) continue;
          const propId = typeof b.propertyId === "string" ? b.propertyId : null;
          const pName =
            String(b.propertyName ?? "").trim() ||
            (propId ? propertyNames.get(propId) : undefined) ||
            "StayCo Property";
          const amount = Number(b.totalAmount ?? 0) || 0;
          const bStatus = String(b.status ?? "pending");
          const pStatus = String(b.paymentStatus ?? "pending");
          const isConfirmedOrPaid =
            ["confirmed", "checked_in", "completed"].includes(bStatus) || pStatus === "paid";
          const sortAt =
            b.createdAt instanceof Timestamp
              ? b.createdAt.toMillis()
              : typeof b.checkIn === "string" && b.checkIn
                ? Date.parse(`${b.checkIn}T00:00:00Z`) || 0
                : 0;
          const bucket = guestBookingMap.get(gId) ?? {
            bookingCount: 0,
            confirmedBookingCount: 0,
            totalSpent: 0,
            items: [],
          };
          bucket.bookingCount += 1;
          if (isConfirmedOrPaid) {
            bucket.confirmedBookingCount += 1;
            bucket.totalSpent += amount;
          }
          bucket.items.push({
            id: bDoc.id,
            reference: String(b.bookingReference ?? b.reference ?? bDoc.id),
            propertyId: propId,
            propertyName: pName,
            checkIn: String(b.checkIn ?? ""),
            checkOut: String(b.checkOut ?? ""),
            status: bStatus,
            paymentStatus: pStatus,
            totalAmount: amount,
            sortAt,
          });
          guestBookingMap.set(gId, bucket);
        }
        for (const bucket of guestBookingMap.values()) {
          bucket.items.sort((a, b) => b.sortAt - a.sortAt);
        }
      }

      const approvedApplicants = new Set(
        applications.docs
          .map((application) => application.data().userId)
          .filter((userId): userId is string => typeof userId === "string"),
      );
      const records = authUsers
        .map((account) => {
          const profile = profiles.get(account.uid) ?? {};
          const claimedRole = String(account.customClaims?.role ?? "");
          const storedRole = String(profile.role ?? "guest");
          const role = isKnownRole(claimedRole) ? claimedRole : storedRole;
          const staff = isStaffRoleName(role);
          const propertyCount = propertyCounts.get(account.uid) ?? 0;
          const host =
            !staff &&
            (role === "owner" || propertyCount > 0 || approvedApplicants.has(account.uid));
          const included =
            input.directory === "staff" ? staff : input.directory === "hosts" ? host : !staff;
          const gSummary = guestBookingMap.get(account.uid);
          const recentBookings = gSummary
            ? gSummary.items.slice(0, 25).map(({ sortAt: _, ...rest }) => rest)
            : [];
          return {
            included,
            id: account.uid,
            displayName:
              account.displayName?.trim() ||
              String(profile.displayName ?? account.email?.split("@")[0] ?? "Guest"),
            email: account.email ?? String(profile.email ?? ""),
            phone:
              account.phoneNumber ??
              String(profile.mobileNumber ?? profile.phone ?? profile.phoneNumber ?? ""),
            status: account.disabled ? "suspended" : String(profile.status ?? "active"),
            role: host ? "owner" : staff ? role : "guest",
            propertyCount,
            ...(input.directory === "guests"
              ? {
                  bookingCount: gSummary?.bookingCount ?? 0,
                  confirmedBookingCount: gSummary?.confirmedBookingCount ?? 0,
                  totalSpent: gSummary?.totalSpent ?? 0,
                  lastBooking: recentBookings[0] ?? null,
                  recentBookings,
                }
              : {}),
          };
        })
        .filter((record) => record.included)
        .map(({ included: _, ...record }) => record)
        .sort((left, right) => {
          const countDiff = Number(right.bookingCount ?? 0) - Number(left.bookingCount ?? 0);
          if (countDiff !== 0) return countDiff;
          return left.email.localeCompare(right.email);
        });
      return { ok: true, records };
    }
    let auditSummary: Record<string, string> = {};
    if (input.action === "backfill_business_ids") {
      const [bookings, guests] = await Promise.all([
        db.collection("bookings").get(),
        db.collection("users").where("role", "==", "guest").get(),
      ]);
      for (const booking of bookings.docs) await ensureCustomerReference(booking.ref, "booking");
      for (const guest of guests.docs) await ensureCustomerReference(guest.ref, "guest");
      const [properties, owners] = await Promise.all([
        db.collection("properties").get(),
        db.collection("users").where("role", "==", "owner").get(),
      ]);
      let assignedProperties = 0;
      let assignedOwners = 0;
      for (const owner of owners.docs) {
        if (typeof owner.data().ownerRecordId !== "string") {
          await ensureOwnerRecordId(owner.id);
          assignedOwners += 1;
        }
      }
      for (const property of properties.docs) {
        if (typeof property.data().propertyRecordId !== "string") {
          const name = String(property.data().name ?? property.data().title ?? "").trim();
          if (name) {
            await ensurePropertyRecordId(property.ref, name);
            assignedProperties += 1;
          }
        }
      }
      auditSummary = {
        assignedProperties: String(assignedProperties),
        assignedOwners: String(assignedOwners),
      };
    }
    if (input.action === "property_verify") {
      if (!input.targetId) throw new HttpsError("invalid-argument", "Property is required.");
      const propertyRef = db.collection("properties").doc(input.targetId);
      const property = await propertyRef.get();
      if (!property.exists) throw new HttpsError("not-found", "Property not found.");
      const verificationStatus = input.status === "unverified" ? "unverified" : "verified";
      await propertyRef.update({
        verificationStatus,
        verifiedBy: request.auth.uid,
        verifiedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      await notify(
        property.data()?.ownerId,
        verificationStatus === "verified"
          ? "Property marked verified"
          : "Property verification removed",
        `${String(property.data()?.name ?? "Your property")} has been ${verificationStatus}.`,
      );
      auditSummary = { verificationStatus };
    }
    if (input.action === "property_update") {
      if (!input.targetId) throw new HttpsError("invalid-argument", "Property is required.");
      const propertyRef = db.collection("properties").doc(input.targetId);
      const property = await propertyRef.get();
      if (!property.exists) throw new HttpsError("not-found", "Property not found.");
      if (input.applyPendingChanges) {
        const pending = property.data()?.pendingChanges;
        if (!pending || typeof pending !== "object" || Array.isArray(pending))
          throw new HttpsError(
            "failed-precondition",
            "There are no pending property changes to approve.",
          );
        await propertyRef.update({
          ...(pending as Record<string, unknown>),
          pendingChanges: FieldValue.delete(),
          pendingChangeStatus: FieldValue.delete(),
          pendingChangesUpdatedAt: FieldValue.delete(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        auditSummary = { updated: "approved pending property changes" };
      } else {
        const editablePropertyFields = [
          "category",
          "name",
          "tagline",
          "description",
          "address",
          "city",
          "state",
          "postcode",
          "landmark",
          "googleMapsLink",
          "latitude",
          "longitude",
          "guests",
          "bedrooms",
          "beds",
          "bathrooms",
          "amenities",
          "houseRules",
          "checkIn",
          "checkOut",
          "cancellationPolicy",
          "images",
          "basePrice",
          "cleaningFee",
          "serviceFee",
          "serviceFeePercent",
          "taxPercent",
          "weekendPremium",
          "minimumStay",
          "bookingMode",
          "freeCancellation",
          "addOns",
          "currentStep",
        ];
        const propertyChanges = Object.fromEntries(
          Object.entries(input.propertyData ?? {}).filter(([key]) =>
            editablePropertyFields.includes(key),
          ),
        );
        if ("addOns" in propertyChanges) {
          propertyChanges.addOns = normalizePropertyAddOns(propertyChanges.addOns);
        }
        if ("description" in propertyChanges) {
          const descError = validatePropertyDescription(propertyChanges.description);
          if (descError) {
            throw new HttpsError("invalid-argument", descError);
          }
          propertyChanges.description = String(propertyChanges.description).trim();
        }
        if ("latitude" in propertyChanges || "longitude" in propertyChanges) {
          const nextLat =
            "latitude" in propertyChanges ? propertyChanges.latitude : property.data()?.latitude;
          const nextLng =
            "longitude" in propertyChanges ? propertyChanges.longitude : property.data()?.longitude;
          if (
            nextLat !== null &&
            nextLat !== undefined &&
            nextLat !== "" ||
            (nextLng !== null && nextLng !== undefined && nextLng !== "")
          ) {
            const coordCheck = validateIndiaCoordinates(nextLat, nextLng);
            if (!coordCheck.valid) {
              throw new HttpsError("invalid-argument", coordCheck.message);
            }
            propertyChanges.latitude = coordCheck.latitude;
            propertyChanges.longitude = coordCheck.longitude;
          }
        }
        if ("serviceFeePercent" in propertyChanges) {
          const percent = Number(propertyChanges.serviceFeePercent);
          if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
            throw new HttpsError(
              "invalid-argument",
              "Service fee percentage must be between 0 and 100.",
            );
          }
          propertyChanges.serviceFeePercent = percent;
        }
        if ("taxPercent" in propertyChanges) {
          const percent = Number(propertyChanges.taxPercent);
          if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
            throw new HttpsError("invalid-argument", "GST percentage must be between 0 and 100.");
          }
          propertyChanges.taxPercent = percent;
        }
        if (
          input.propertyData &&
          ("units" in input.propertyData || "hasMultipleUnits" in input.propertyData)
        ) {
          if (property.data()?.inventoryVersion === 2 || property.data()?.migrationLock) {
            throw new HttpsError(
              "failed-precondition",
              "Active inventory must be edited through the unit catalogue.",
            );
          }
          try {
            Object.assign(propertyChanges, submittedUnitFields(input.propertyData));
          } catch {
            throw new HttpsError(
              "invalid-argument",
              "Each unit requires a name, valid capacity, room counts and a positive nightly price.",
            );
          }
        }
        const city =
          input.city ??
          (typeof propertyChanges.city === "string"
            ? propertyChanges.city
            : String(property.data()?.city ?? ""));
        const state =
          input.state ??
          (typeof propertyChanges.state === "string"
            ? propertyChanges.state
            : String(property.data()?.state ?? ""));
        const changes = {
          ...propertyChanges,
          ...(input.title ? { name: input.title, title: input.title } : {}),
          city,
          state,
          location: [city, state].filter(Boolean).join(", "),
          ...(input.basePrice ? { basePrice: input.basePrice } : {}),
        };
        await propertyRef.update({
          ...changes,
          adminNote: input.note ?? "",
          updatedAt: FieldValue.serverTimestamp(),
        });
        auditSummary = {
          updated: input.propertyData ? "complete property form" : "property details",
        };
      }
    }
    if (input.action === "property_status") {
      if (
        !input.targetId ||
        ![
          "under_review",
          "approved",
          "published",
          "suspended",
          "rejected",
          "changes_requested",
        ].includes(input.status ?? "")
      )
        throw new HttpsError("invalid-argument", "Invalid property status.");
      const status = input.status!;
      if (status === "approved" && !can("properties.approve"))
        throw new HttpsError("permission-denied", "Property approval access is required.");
      if (status === "published" && !can("properties.publish"))
        throw new HttpsError("permission-denied", "Property publishing access is required.");
      if (status === "suspended" && !can("properties.suspend"))
        throw new HttpsError("permission-denied", "Operations access is required.");
      if (status === "suspended" && !input.note?.trim())
        throw new HttpsError("invalid-argument", "A suspension reason is required.");
      const propertyRef = db.collection("properties").doc(input.targetId);
      const property = await propertyRef.get();
      if (!property.exists) throw new HttpsError("not-found", "Property not found.");
      const currentStatus = String(property.data()?.status ?? "");
      if (!propertyTransitions[currentStatus]?.includes(status))
        throw new HttpsError(
          "failed-precondition",
          "This property status transition is not allowed.",
        );
      const propertyData = property.data() ?? {};
      if (status === "approved" || status === "published") {
        const descError = validatePropertyDescription(propertyData.description);
        if (descError) {
          throw new HttpsError("failed-precondition", descError);
        }
        const latVal = propertyData.latitude;
        const lngVal = propertyData.longitude;
        if (
          (latVal !== null && latVal !== undefined && latVal !== "") ||
          (lngVal !== null && lngVal !== undefined && lngVal !== "")
        ) {
          const coordCheck = validateIndiaCoordinates(latVal, lngVal);
          if (!coordCheck.valid) {
            throw new HttpsError("failed-precondition", coordCheck.message);
          }
        }
      }
      const ownerId = String(propertyData.ownerId ?? "");
      const publishedImages =
        status === "published"
          ? await promotePendingPropertyImages(input.targetId, ownerId, propertyData.images)
          : propertyData.images;
      await propertyRef.update({
        status,
        ...(publishedImages !== undefined ? { images: publishedImages } : {}),
        ...(status === "approved"
          ? {
              approvedBy: caller.uid,
              approvedByName: caller.displayName || caller.email || caller.uid,
              approvedAt: FieldValue.serverTimestamp(),
            }
          : {}),
        approvalStatus:
          status === "approved" || status === "published"
            ? "approved"
            : status === "rejected"
              ? "rejected"
              : "pending",
        publishedAt: status === "published" ? FieldValue.serverTimestamp() : null,
        adminNote: input.note ?? "",
        updatedAt: FieldValue.serverTimestamp(),
      });
      if ((status === "approved" || status === "published") && ownerId) {
        try {
          const selectedPlan = (propertyData.selectedPlanId as any) || "growth";
          const billingCycle = (propertyData.billingCycle as any) || "monthly";
          await activateTrialOnPropertyApproval(
            ownerId,
            input.targetId,
            selectedPlan,
            billingCycle,
          );
        } catch (trialError) {
          console.error("Failed to activate 60-day trial on property approval:", trialError);
        }
      }
      if (status === "published") {
        if (ownerId) {
          const ownerProperties = await db
            .collection("properties")
            .where("ownerId", "==", ownerId)
            .get();
          const publishedProperties = ownerProperties.docs.filter(
            (item) =>
              item.data().status === "published" && item.data().approvalStatus === "approved",
          );
          const hostName = String(property.data()?.hostName ?? "StayCo host");
          await Promise.all(
            publishedProperties.map((item) =>
              item.ref.update({
                hostName,
                hostPropertyCount: publishedProperties.length,
                updatedAt: FieldValue.serverTimestamp(),
              }),
            ),
          );
        }
      }
      const propertyName = String(property.data()?.name ?? "Your property");
      const notificationCopy: Record<string, [string, string]> = {
        under_review: [
          "Property sent for review",
          `${propertyName} is now under review by the StayCo team.`,
        ],
        approved: [
          "Property approved",
          `${propertyName} has been approved and is ready to publish.`,
        ],
        published: ["Property published", `${propertyName} is now visible to guests.`],
        suspended: ["Property suspended", `${propertyName} is no longer visible to guests.`],
        rejected: [
          "Property submission declined",
          `${propertyName} was not approved. Review any note from the StayCo team.`,
        ],
        changes_requested: [
          "Changes requested",
          `The StayCo team requested updates to ${propertyName}.`,
        ],
      };
      const [title, body] = notificationCopy[status];
      await notify(property.data()?.ownerId, title, body);
      auditSummary = { beforeStatus: currentStatus, afterStatus: status };
    }
    if (input.action === "block_inventory") {
      if (!input.propertyId || !input.date)
        throw new HttpsError("invalid-argument", "Property and date are required.");
      await db.runTransaction(async (transaction) => {
        const property = await transaction.get(db.doc(`properties/${input.propertyId}`));
        if (
          property.get("individualUnitBookingEnabled") === true ||
          property.get("inventoryVersion") === 2
        )
          throw new HttpsError(
            "failed-precondition",
            "Choose a specific unit through the inventory service instead of blocking the entire property.",
          );
        transaction.set(
          db.collection("availabilityDays").doc(`${input.propertyId}_${input.date}`),
          {
            propertyId: input.propertyId,
            unitId: "default",
            date: input.date,
            status: "held",
            bookingId: null,
            blockReason: input.note ?? "Administrative block",
            price: null,
            minimumStay: null,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      });
    }
    if (input.action === "commission") {
      if (input.commissionPercent === undefined)
        throw new HttpsError("invalid-argument", "Commission is required.");
      await db.collection("settings").doc("commission").set(
        {
          defaultCommissionPercent: input.commissionPercent,
          updatedBy: request.auth.uid,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }
    if (input.action === "role") {
      if (!input.targetId || !input.role)
        throw new HttpsError("invalid-argument", "User and role are required.");
      const synced = isStaffRoleName(input.role)
        ? await syncUserClaims(input.targetId, { replaceStaffRole: input.role })
        : input.role === "owner"
          ? await syncUserClaims(input.targetId, {
              replaceStaffRole: null,
              addRoles: ["owner", "guest"],
            })
          : await syncUserClaims(input.targetId, {
              replaceStaffRole: null,
              removeRoles: ["owner"],
              addRoles: ["guest"],
            });
      await db.collection("users").doc(input.targetId).set(
        { role: synced.primaryRole, roles: synced.roles, updatedAt: FieldValue.serverTimestamp() },
        {
          merge: true,
        },
      );
    }
    if (input.action === "owner_application_status") {
      if (!input.targetId || !["approved", "rejected"].includes(input.status ?? ""))
        throw new HttpsError("invalid-argument", "Invalid owner application decision.");
      const applicationRef = db.collection("ownerApplications").doc(input.targetId);
      const application = await applicationRef.get();
      if (!application.exists) throw new HttpsError("not-found", "Owner application not found.");
      const applicationData = application.data() ?? {};
      if (applicationData.status === "draft")
        throw new HttpsError(
          "failed-precondition",
          "The host must submit this draft before it can be reviewed.",
        );
      const userId = String(applicationData.userId ?? "");
      if (!userId) throw new HttpsError("failed-precondition", "Owner application has no user.");
      const applicant = await getAuth().getUser(userId);
      if (
        input.status === "approved" &&
        isStaffRoleName(String(applicant.customClaims?.role ?? "guest"))
      )
        throw new HttpsError(
          "failed-precondition",
          "Staff accounts cannot be approved as property hosts.",
        );
      await applicationRef.update({
        status: input.status,
        ...(input.status === "approved"
          ? {
              approvedBy: caller.uid,
              approvedByName: caller.displayName || caller.email || caller.uid,
              approvedAt: FieldValue.serverTimestamp(),
            }
          : {}),
        adminNote: input.note ?? "",
        reviewedBy: request.auth.uid,
        reviewedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      await notify(
        userId,
        input.status === "approved" ? "Host application approved" : "Host application declined",
        input.status === "approved"
          ? "You can now access your Host workspace."
          : "Your application was not approved. Review any note from the StayCo team.",
      );
      if (input.status === "approved") {
        const synced = await syncUserClaims(userId, { addRoles: ["owner", "guest"] });
        const hostName = applicant.displayName?.trim() || "StayCo host";
        const ownerProperties = await db
          .collection("properties")
          .where("ownerId", "==", userId)
          .get();
        const publishedProperties = ownerProperties.docs.filter(
          (property) =>
            property.data().status === "published" && property.data().approvalStatus === "approved",
        );
        const hostPropertyCount = publishedProperties.length;
        await Promise.all(
          publishedProperties.map((property) =>
            property.ref.update({
              hostName,
              hostPropertyCount,
              updatedAt: FieldValue.serverTimestamp(),
            }),
          ),
        );
        await db.collection("users").doc(userId).set(
          {
            role: synced.primaryRole,
            roles: synced.roles,
            accountCategory: "host",
            updatedAt: FieldValue.serverTimestamp(),
          },
          {
            merge: true,
          },
        );
        if (!applicationData.linkedPropertyId) {
          const profile =
            applicationData.propertyProfile && typeof applicationData.propertyProfile === "object"
              ? (applicationData.propertyProfile as Record<string, unknown>)
              : {};
          const city = String(profile.city ?? "");
          const state = String(profile.state ?? "");
          const propertyRef = db.collection("properties").doc();
          await propertyRef.set({
            ownerId: userId,
            hostName,
            hostPropertyCount,
            name: String(profile.name ?? "StayCo property"),
            title: String(profile.name ?? "StayCo property"),
            category: String(profile.category ?? "Other"),
            city,
            state,
            location: [city, state].filter(Boolean).join(", "),
            address: String(profile.address ?? ""),
            postcode: String(profile.postcode ?? ""),
            landmark: String(profile.landmark ?? ""),
            tagline: String(profile.tagline ?? ""),
            description: String(profile.description ?? applicationData.message ?? ""),
            guests: Number(profile.guests ?? 1),
            bedrooms: Number(profile.bedrooms ?? 0),
            beds: Number(profile.bedrooms ?? 1),
            bathrooms: Number(profile.bathrooms ?? 1),
            amenities: Array.isArray(profile.amenities) ? profile.amenities : [],
            houseRules: [],
            images: [],
            basePrice: Number(profile.basePrice ?? 0),
            cleaningFee: 0,
            serviceFee: 0,
            serviceFeePercent: 0,
            taxPercent: Number(profile.taxPercent ?? 0),
            weekendPremium: Number(profile.weekendPremium ?? 0),
            minimumStay: Number(profile.minimumStay ?? 1),
            bookingMode: profile.instantBook ? "instant" : "request",
            freeCancellation: Boolean(profile.freeCancellation),
            checkIn: "14:00",
            checkOut: "11:00",
            cancellationPolicy: profile.freeCancellation
              ? "Free cancellation up to 48 hours before check-in."
              : "Cancellation policy available before booking.",
            status: "submitted",
            approvalStatus: "pending",
            verificationStatus: "unverified",
            ...submittedUnitFields(profile),
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
          await applicationRef.update({ linkedPropertyId: propertyRef.id });
        }
        await getAuth().revokeRefreshTokens(userId);
      }
      auditSummary = { decision: input.status ?? "unknown", userId };
    }
    if (input.action === "owner_application_update") {
      if (!input.targetId || !input.propertyData)
        throw new HttpsError("invalid-argument", "Application and property details are required.");
      const applicationRef = db.collection("ownerApplications").doc(input.targetId);
      const application = await applicationRef.get();
      if (!application.exists) throw new HttpsError("not-found", "Owner application not found.");
      if (["approved", "rejected"].includes(String(application.data()?.status ?? "")))
        throw new HttpsError("failed-precondition", "This application is already closed.");
      const editableFields = [
        "category",
        "name",
        "tagline",
        "description",
        "city",
        "state",
        "address",
        "postcode",
        "landmark",
        "googleMapsLink",
        "latitude",
        "longitude",
        "guests",
        "bedrooms",
        "bathrooms",
        "amenities",
        "houseRules",
        "cancellationPolicy",
        "basePrice",
        "weekendPremium",
        "minimumStay",
        "instantBook",
        "freeCancellation",
        "hasMultipleUnits",
        "units",
        "images",
        "selectedPhotoCount",
      ];
      const changes = Object.fromEntries(
        Object.entries(input.propertyData).filter(([key]) => editableFields.includes(key)),
      );
      await applicationRef.update({
        propertyProfile: { ...(application.data()?.propertyProfile ?? {}), ...changes },
        adminNote: input.note ?? "",
        updatedAt: FieldValue.serverTimestamp(),
      });
      auditSummary = { updated: "owner application" };
    }
    if (input.action === "account_status") {
      if (!input.targetId || !["active", "suspended"].includes(input.status ?? ""))
        throw new HttpsError("invalid-argument", "Invalid account status.");
      if (input.status === "suspended" && !input.note?.trim())
        throw new HttpsError("invalid-argument", "A suspension reason is required.");
      await getAuth().updateUser(input.targetId, {
        disabled: input.status === "suspended",
      });
      if (input.status === "suspended") await getAuth().revokeRefreshTokens(input.targetId);
      await db
        .collection("users")
        .doc(input.targetId)
        .set(
          {
            status: input.status,
            accountStatusReason: input.note ?? "",
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      auditSummary = { accountStatus: input.status ?? "unknown" };
    }
    if (input.action === "property_create") {
      if (
        !input.title ||
        !input.city ||
        !input.state ||
        (!input.ownerId && !input.email) ||
        !input.basePrice
      )
        throw new HttpsError(
          "invalid-argument",
          "Title, owner, city, state, and base price are required.",
        );
      let owner;
      try {
        owner = input.ownerId
          ? await getAuth().getUser(input.ownerId)
          : await getAuth().getUserByEmail(input.email!);
      } catch {
        throw new HttpsError(
          "not-found",
          "No Firebase Authentication account was found for the selected owner.",
        );
      }
      const ownerRole = String(owner.customClaims?.role ?? "guest");
      if (isStaffRoleName(ownerRole))
        throw new HttpsError(
          "failed-precondition",
          "Staff accounts cannot be assigned as property hosts.",
        );
      if (ownerRole !== "owner") {
        const synced = await syncUserClaims(owner.uid, { addRoles: ["owner", "guest"] });
        await db.collection("users").doc(owner.uid).set(
          {
            role: synced.primaryRole,
            roles: synced.roles,
            accountCategory: "host",
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
        await getAuth().revokeRefreshTokens(owner.uid);
      }
      const propertyRef = db.collection("properties").doc();
      const ownerRecordId = await ensureOwnerRecordId(owner.uid);
      const propertyRecordId = await nextBusinessId("property", propertyPrefix(input.title));
      await propertyRef.set({
        ownerId: owner.uid,
        ownerRecordId,
        propertyRecordId,
        title: input.title,
        name: input.title,
        city: input.city,
        state: input.state,
        location: `${input.city}, ${input.state}`,
        basePrice: input.basePrice,
        status: "draft",
        approvalStatus: "pending",
        createdBy: request.auth.uid,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      auditSummary = { title: input.title, ownerId: owner.uid };
      input.targetId = propertyRef.id;
    }
    if (input.action === "owner_manual_create") {
      if (!input.email && !input.phone)
        throw new HttpsError("invalid-argument", "Enter an owner email address or mobile number.");
      let owner;
      try {
        owner = input.email
          ? await getAuth().getUserByEmail(input.email)
          : await getAuth().getUserByPhoneNumber(input.phone!);
      } catch {
        throw new HttpsError(
          "not-found",
          "No Firebase Authentication account was found for those owner details.",
        );
      }
      if (isStaffRoleName(String(owner.customClaims?.role ?? "guest")))
        throw new HttpsError(
          "failed-precondition",
          "Staff accounts cannot be assigned as property hosts.",
        );
      const synced = await syncUserClaims(owner.uid, { addRoles: ["owner", "guest"] });
      await db.collection("users").doc(owner.uid).set(
        {
          role: synced.primaryRole,
          roles: synced.roles,
          accountCategory: "host",
          status: "active",
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      const ownerRecordId = await ensureOwnerRecordId(owner.uid);
      await db
        .collection("ownerApplications")
        .doc()
        .set({
          userId: owner.uid,
          ownerRecordId,
          status: "approved",
          message: input.note ?? "Created by Super Admin.",
          reviewedBy: request.auth.uid,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      await getAuth().revokeRefreshTokens(owner.uid);
      auditSummary = { ownerId: owner.uid };
    }
    if (input.action === "staff_manual_assign") {
      if (!input.email || !input.role)
        throw new HttpsError("invalid-argument", "Enter a staff email and role.");
      if (["guest", "owner"].includes(input.role))
        throw new HttpsError("invalid-argument", "Choose an administrative staff role.");
      if (customStaffRolePattern.test(input.role)) {
        const definition = await db.collection("roleDefinitions").doc(input.role).get();
        if (!definition.exists)
          throw new HttpsError(
            "failed-precondition",
            "Create this custom role before assigning it.",
          );
      }
      let staff;
      let accountCreated = false;
      try {
        staff = await getAuth().getUserByEmail(input.email);
      } catch {
        staff = await getAuth().createUser({
          email: input.email,
          // The staff member sets their own password through the Forgot Password flow.
          password: randomBytes(32).toString("base64url"),
        });
        accountCreated = true;
      }
      const synced = await syncUserClaims(staff.uid, { replaceStaffRole: input.role });
      const staffRecordId = await ensureStaffRecordId(staff.uid);
      await db
        .collection("users")
        .doc(staff.uid)
        .set(
          {
            role: synced.primaryRole,
            roles: synced.roles,
            accountCategory: "staff",
            staffRecordId,
            staffProvisionedAt: FieldValue.serverTimestamp(),
            status: "active",
            email: staff.email ?? input.email,
            displayName: staff.displayName || input.email.split("@")[0],
            emailVerified: staff.emailVerified,
            ...(accountCreated ? { createdAt: FieldValue.serverTimestamp() } : {}),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      await getAuth().revokeRefreshTokens(staff.uid);
      auditSummary = {
        staffId: staff.uid,
        staffRecordId,
        assignedRole: input.role,
        accountCreated: String(accountCreated),
      };
    }
    if (input.action === "reconcile_user_directory") {
      const [users, properties, applications] = await Promise.all([
        db.collection("users").get(),
        db.collection("properties").select("ownerId").get(),
        db.collection("ownerApplications").where("status", "==", "approved").get(),
      ]);
      const authUsers: UserRecord[] = [];
      let pageToken: string | undefined;
      do {
        const page = await getAuth().listUsers(1000, pageToken);
        authUsers.push(...page.users);
        pageToken = page.pageToken;
      } while (pageToken);
      const usersById = new Map(users.docs.map((user) => [user.id, user]));
      const authUsersById = new Map(authUsers.map((user) => [user.uid, user]));
      const propertyOwners = new Set(
        properties.docs
          .map((property) => property.data().ownerId)
          .filter((ownerId): ownerId is string => typeof ownerId === "string"),
      );
      const approvedApplicantIds = new Set(
        applications.docs
          .map((application) => application.data().userId)
          .filter((userId): userId is string => typeof userId === "string"),
      );
      let hosts = 0;
      let guests = 0;
      let staff = 0;
      let promotedHosts = 0;
      const updates: Promise<unknown>[] = [];
      const accountIds = new Set([...usersById.keys(), ...authUsersById.keys()]);
      for (const userId of accountIds) {
        const user = usersById.get(userId);
        const account = authUsersById.get(userId);
        const data = user?.data() ?? {};
        const claimedRole = String(account?.customClaims?.role ?? "");
        const storedRole = String(data.role ?? "guest");
        const role = isKnownRole(claimedRole) ? claimedRole : storedRole;
        const isStaff = isStaffRoleName(role);
        const isHost =
          !isStaff &&
          (role === "owner" || propertyOwners.has(userId) || approvedApplicantIds.has(userId));
        const accountCategory = isStaff ? "staff" : isHost ? "host" : "guest";
        if (isStaff) staff += 1;
        else if (isHost) hosts += 1;
        else guests += 1;
        updates.push(
          (user?.ref ?? db.collection("users").doc(userId)).set(
            {
              email: account?.email ?? String(data.email ?? ""),
              displayName:
                account?.displayName ??
                String(data.displayName ?? account?.email?.split("@")[0] ?? "Guest"),
              photoURL: account?.photoURL ?? data.photoURL ?? null,
              emailVerified: account?.emailVerified ?? Boolean(data.emailVerified),
              status: data.status ?? (account?.disabled ? "suspended" : "active"),
              ...(user ? {} : { createdAt: FieldValue.serverTimestamp(), profileComplete: false }),
              role: isHost ? "owner" : isStaff ? role : "guest",
              accountCategory,
              ...(isStaff
                ? { staffProvisionedAt: data.staffProvisionedAt ?? FieldValue.serverTimestamp() }
                : {}),
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true },
          ),
        );
        if (account && isHost && role !== "owner") {
          promotedHosts += 1;
          updates.push(syncUserClaims(userId, { addRoles: ["owner", "guest"] }));
        }
      }
      await Promise.all(updates);
      auditSummary = {
        hosts: String(hosts),
        guests: String(guests),
        staff: String(staff),
        promotedHosts: String(promotedHosts),
      };
    }
    if (input.action === "role_permissions") {
      if (!input.permissionRole || !input.permissions)
        throw new HttpsError("invalid-argument", "Choose a staff role and its permissions.");
      await db.collection("roleDefinitions").doc(input.permissionRole).set(
        {
          name: input.permissionRole,
          permissions: input.permissions,
          updatedBy: request.auth.uid,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      auditSummary = {
        role: input.permissionRole,
        permissionCount: String(input.permissions.length),
      };
    }
    await db
      .collection("auditLogs")
      .doc()
      .set({
        actorId: request.auth.uid,
        actorName: caller.displayName || caller.email || caller.uid,
        actorEmail: caller.email ?? "",
        staffRole: callerRole,
        action: input.action,
        targetType:
          input.action === "property_status" || input.action === "property_create"
            ? "property"
            : input.action,
        targetId: input.targetId ?? input.propertyId ?? "settings",
        status: "active",
        reason: input.note ?? "",
        summary: auditSummary,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    return { ok: true };
  },
);
