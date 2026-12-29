"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.manageEmailTemplates = exports.sendAdminTestEmail = exports.serviceCities = exports.adminWorkspace = exports.ownerAvailabilityBlock = exports.inventoryCommand = exports.manageUnitCatalogue = exports.mediaUpload = exports.unitDetails = exports.getSupervisorBookings = exports.getSupervisorAssignedProperties = exports.recordSupervisorCheckOut = exports.recordSupervisorCheckIn = exports.reviewBookingApprovalRequest = exports.submitBookingApprovalRequest = exports.getOwnerApprovalRequests = exports.getOwnerStaffMembers = exports.updatePropertyStaffPermissions = exports.updatePropertyStaffStatus = exports.acceptPropertyStaffInvitation = exports.getStaffInvitationDetails = exports.invitePropertyStaff = exports.subscriptionTrialRemindersJob = exports.razorpaySubscriptionWebhook = exports.subscriptionAdminOperation = exports.cancelHostSubscription = exports.verifySubscriptionPayment = exports.subscriptionCheckout = exports.sendTestEmailNotification = exports.sendTestWhatsAppNotification = exports.sendMobilePushOnNotificationCreate = exports.deliverNotificationTask = exports.deliverNotificationOutboxJob = exports.hostPayouts = exports.signOutSession = exports.exchangeAuthHandoff = exports.createAuthHandoff = exports.resolveAuthorizedSession = exports.syncEmailVerificationStatus = exports.verifyMobileOtp = exports.requestMobileOtp = exports.verifyEmailOtp = exports.requestEmailOtp = exports.checkInBooking = exports.couponCommand = exports.processIndividualRefunds = exports.individualBooking = exports.ownerUnitBookingControl = exports.assignGuestRecordId = exports.assignBookingReference = void 0;
exports.adminOperation = exports.healthz = exports.expireBookingHolds = exports.razorpayWebhook = exports.startBookingPayment = exports.verifyBookingPayment = exports.decideBookingRequest = exports.createBooking = exports.quoteStay = exports.setUserRole = exports.createSupportCase = exports.assignOwnerRecordId = exports.assignPropertyRecordId = exports.queueAdminSupportEmails = exports.queueAdminHostEmails = exports.notifyPendingPropertyChanges = exports.queueAdminPropertyEmails = exports.deliverWorkflowEmails = exports.scheduleStayEmails = exports.queuePaymentEmails = exports.queueBookingEmails = exports.queueWelcomeEmails = void 0;
exports.propertyPrefix = propertyPrefix;
const app_1 = require("firebase-admin/app");
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const storage_1 = require("firebase-admin/storage");
const firestore_2 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const firestore_3 = require("firebase-functions/firestore");
const scheduler_1 = require("firebase-functions/scheduler");
const params_1 = require("firebase-functions/params");
const node_crypto_1 = require("node:crypto");
const razorpay_1 = __importDefault(require("razorpay"));
const zod_1 = require("zod");
const logger_1 = require("firebase-functions/logger");
const commission_js_1 = require("./domain/commission.js");
const gst_js_1 = require("./domain/gst.js");
const submittedUnits_js_1 = require("./domain/submittedUnits.js");
const addOns_js_1 = require("./domain/addOns.js");
const propertyValidation_js_1 = require("./domain/propertyValidation.js");
const indiaLocation_js_1 = require("./domain/indiaLocation.js");
const unitBookingControl_js_1 = require("./unitBookingControl.js");
const unitInventorySetup_js_1 = require("./unitInventorySetup.js");
const customerReferences_js_1 = require("./customerReferences.js");
var customerReferences_js_2 = require("./customerReferences.js");
Object.defineProperty(exports, "assignBookingReference", { enumerable: true, get: function () { return customerReferences_js_2.assignBookingReference; } });
Object.defineProperty(exports, "assignGuestRecordId", { enumerable: true, get: function () { return customerReferences_js_2.assignGuestRecordId; } });
var unitBookingControl_js_2 = require("./unitBookingControl.js");
Object.defineProperty(exports, "ownerUnitBookingControl", { enumerable: true, get: function () { return unitBookingControl_js_2.ownerUnitBookingControl; } });
const paymentSecrets_js_1 = require("./paymentSecrets.js");
const individualBookingApi_js_1 = require("./individualBookingApi.js");
const notifications_js_1 = require("./notifications.js");
const index_js_1 = require("./notifications/index.js");
const checkIn_js_1 = require("./checkIn.js");
var individualBookingApi_js_2 = require("./individualBookingApi.js");
Object.defineProperty(exports, "individualBooking", { enumerable: true, get: function () { return individualBookingApi_js_2.individualBooking; } });
Object.defineProperty(exports, "processIndividualRefunds", { enumerable: true, get: function () { return individualBookingApi_js_2.processIndividualRefunds; } });
var coupons_js_1 = require("./coupons.js");
Object.defineProperty(exports, "couponCommand", { enumerable: true, get: function () { return coupons_js_1.couponCommand; } });
const coupons_js_2 = require("./coupons.js");
var checkIn_js_2 = require("./checkIn.js");
Object.defineProperty(exports, "checkInBooking", { enumerable: true, get: function () { return checkIn_js_2.checkInBooking; } });
var authOtp_js_1 = require("./authOtp.js");
Object.defineProperty(exports, "requestEmailOtp", { enumerable: true, get: function () { return authOtp_js_1.requestEmailOtp; } });
Object.defineProperty(exports, "verifyEmailOtp", { enumerable: true, get: function () { return authOtp_js_1.verifyEmailOtp; } });
Object.defineProperty(exports, "requestMobileOtp", { enumerable: true, get: function () { return authOtp_js_1.requestMobileOtp; } });
Object.defineProperty(exports, "verifyMobileOtp", { enumerable: true, get: function () { return authOtp_js_1.verifyMobileOtp; } });
Object.defineProperty(exports, "syncEmailVerificationStatus", { enumerable: true, get: function () { return authOtp_js_1.syncEmailVerificationStatus; } });
var sessionHandoff_js_1 = require("./auth/sessionHandoff.js");
Object.defineProperty(exports, "resolveAuthorizedSession", { enumerable: true, get: function () { return sessionHandoff_js_1.resolveAuthorizedSession; } });
Object.defineProperty(exports, "createAuthHandoff", { enumerable: true, get: function () { return sessionHandoff_js_1.createAuthHandoff; } });
Object.defineProperty(exports, "exchangeAuthHandoff", { enumerable: true, get: function () { return sessionHandoff_js_1.exchangeAuthHandoff; } });
Object.defineProperty(exports, "signOutSession", { enumerable: true, get: function () { return sessionHandoff_js_1.signOutSession; } });
const sessionHandoff_js_2 = require("./auth/sessionHandoff.js");
var payouts_js_1 = require("./payouts.js");
Object.defineProperty(exports, "hostPayouts", { enumerable: true, get: function () { return payouts_js_1.hostPayouts; } });
var index_js_2 = require("./notifications/index.js");
Object.defineProperty(exports, "deliverNotificationOutboxJob", { enumerable: true, get: function () { return index_js_2.deliverNotificationOutboxJob; } });
Object.defineProperty(exports, "deliverNotificationTask", { enumerable: true, get: function () { return index_js_2.deliverNotificationTask; } });
Object.defineProperty(exports, "sendMobilePushOnNotificationCreate", { enumerable: true, get: function () { return index_js_2.sendMobilePushOnNotificationCreate; } });
Object.defineProperty(exports, "sendTestWhatsAppNotification", { enumerable: true, get: function () { return index_js_2.sendTestWhatsAppNotification; } });
Object.defineProperty(exports, "sendTestEmailNotification", { enumerable: true, get: function () { return index_js_2.sendTestEmailNotification; } });
var subscriptionApi_js_1 = require("./subscriptions/subscriptionApi.js");
Object.defineProperty(exports, "subscriptionCheckout", { enumerable: true, get: function () { return subscriptionApi_js_1.subscriptionCheckout; } });
Object.defineProperty(exports, "verifySubscriptionPayment", { enumerable: true, get: function () { return subscriptionApi_js_1.verifySubscriptionPayment; } });
Object.defineProperty(exports, "cancelHostSubscription", { enumerable: true, get: function () { return subscriptionApi_js_1.cancelHostSubscription; } });
Object.defineProperty(exports, "subscriptionAdminOperation", { enumerable: true, get: function () { return subscriptionApi_js_1.subscriptionAdminOperation; } });
Object.defineProperty(exports, "razorpaySubscriptionWebhook", { enumerable: true, get: function () { return subscriptionApi_js_1.razorpaySubscriptionWebhook; } });
Object.defineProperty(exports, "subscriptionTrialRemindersJob", { enumerable: true, get: function () { return subscriptionApi_js_1.subscriptionTrialRemindersJob; } });
var propertyStaffApi_js_1 = require("./propertyStaffApi.js");
Object.defineProperty(exports, "invitePropertyStaff", { enumerable: true, get: function () { return propertyStaffApi_js_1.invitePropertyStaff; } });
Object.defineProperty(exports, "getStaffInvitationDetails", { enumerable: true, get: function () { return propertyStaffApi_js_1.getStaffInvitationDetails; } });
Object.defineProperty(exports, "acceptPropertyStaffInvitation", { enumerable: true, get: function () { return propertyStaffApi_js_1.acceptPropertyStaffInvitation; } });
Object.defineProperty(exports, "updatePropertyStaffStatus", { enumerable: true, get: function () { return propertyStaffApi_js_1.updatePropertyStaffStatus; } });
Object.defineProperty(exports, "updatePropertyStaffPermissions", { enumerable: true, get: function () { return propertyStaffApi_js_1.updatePropertyStaffPermissions; } });
Object.defineProperty(exports, "getOwnerStaffMembers", { enumerable: true, get: function () { return propertyStaffApi_js_1.getOwnerStaffMembers; } });
Object.defineProperty(exports, "getOwnerApprovalRequests", { enumerable: true, get: function () { return propertyStaffApi_js_1.getOwnerApprovalRequests; } });
Object.defineProperty(exports, "submitBookingApprovalRequest", { enumerable: true, get: function () { return propertyStaffApi_js_1.submitBookingApprovalRequest; } });
Object.defineProperty(exports, "reviewBookingApprovalRequest", { enumerable: true, get: function () { return propertyStaffApi_js_1.reviewBookingApprovalRequest; } });
Object.defineProperty(exports, "recordSupervisorCheckIn", { enumerable: true, get: function () { return propertyStaffApi_js_1.recordSupervisorCheckIn; } });
Object.defineProperty(exports, "recordSupervisorCheckOut", { enumerable: true, get: function () { return propertyStaffApi_js_1.recordSupervisorCheckOut; } });
Object.defineProperty(exports, "getSupervisorAssignedProperties", { enumerable: true, get: function () { return propertyStaffApi_js_1.getSupervisorAssignedProperties; } });
Object.defineProperty(exports, "getSupervisorBookings", { enumerable: true, get: function () { return propertyStaffApi_js_1.getSupervisorBookings; } });
const subscriptionEntitlements_js_1 = require("./domain/subscriptionEntitlements.js");
(0, app_1.initializeApp)();
const r2AccountId = (0, params_1.defineSecret)("R2_ACCOUNT_ID");
const r2AccessKeyId = (0, params_1.defineSecret)("R2_ACCESS_KEY_ID");
const r2SecretAccessKey = (0, params_1.defineSecret)("R2_SECRET_ACCESS_KEY");
var unitDetailsApi_js_1 = require("./unitDetailsApi.js");
Object.defineProperty(exports, "unitDetails", { enumerable: true, get: function () { return unitDetailsApi_js_1.unitDetails; } });
var mediaGateway_js_1 = require("./mediaGateway.js");
Object.defineProperty(exports, "mediaUpload", { enumerable: true, get: function () { return mediaGateway_js_1.mediaUpload; } });
var unitCatalogue_js_1 = require("./unitCatalogue.js");
Object.defineProperty(exports, "manageUnitCatalogue", { enumerable: true, get: function () { return unitCatalogue_js_1.manageUnitCatalogue; } });
var inventoryService_js_1 = require("./inventoryService.js");
Object.defineProperty(exports, "inventoryCommand", { enumerable: true, get: function () { return inventoryService_js_1.inventoryCommand; } });
Object.defineProperty(exports, "ownerAvailabilityBlock", { enumerable: true, get: function () { return inventoryService_js_1.ownerAvailabilityBlock; } });
var adminWorkspace_js_1 = require("./adminWorkspace.js");
Object.defineProperty(exports, "adminWorkspace", { enumerable: true, get: function () { return adminWorkspace_js_1.adminWorkspace; } });
var serviceCities_js_1 = require("./serviceCities.js");
Object.defineProperty(exports, "serviceCities", { enumerable: true, get: function () { return serviceCities_js_1.serviceCities; } });
var email_js_1 = require("./email.js");
Object.defineProperty(exports, "sendAdminTestEmail", { enumerable: true, get: function () { return email_js_1.sendAdminTestEmail; } });
var workflowEmails_js_1 = require("./workflowEmails.js");
Object.defineProperty(exports, "manageEmailTemplates", { enumerable: true, get: function () { return workflowEmails_js_1.manageEmailTemplates; } });
Object.defineProperty(exports, "queueWelcomeEmails", { enumerable: true, get: function () { return workflowEmails_js_1.queueWelcomeEmails; } });
Object.defineProperty(exports, "queueBookingEmails", { enumerable: true, get: function () { return workflowEmails_js_1.queueBookingEmails; } });
Object.defineProperty(exports, "queuePaymentEmails", { enumerable: true, get: function () { return workflowEmails_js_1.queuePaymentEmails; } });
Object.defineProperty(exports, "scheduleStayEmails", { enumerable: true, get: function () { return workflowEmails_js_1.scheduleStayEmails; } });
Object.defineProperty(exports, "deliverWorkflowEmails", { enumerable: true, get: function () { return workflowEmails_js_1.deliverWorkflowEmails; } });
var workflowEmails_js_2 = require("./workflowEmails.js");
Object.defineProperty(exports, "queueAdminPropertyEmails", { enumerable: true, get: function () { return workflowEmails_js_2.queueAdminPropertyEmails; } });
Object.defineProperty(exports, "notifyPendingPropertyChanges", { enumerable: true, get: function () { return workflowEmails_js_2.notifyPendingPropertyChanges; } });
Object.defineProperty(exports, "queueAdminHostEmails", { enumerable: true, get: function () { return workflowEmails_js_2.queueAdminHostEmails; } });
Object.defineProperty(exports, "queueAdminSupportEmails", { enumerable: true, get: function () { return workflowEmails_js_2.queueAdminSupportEmails; } });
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
];
const staffRoleNames = [
    "super_admin",
    "operations_admin",
    "property_reviewer",
    "finance_admin",
    "support_agent",
    "content_manager",
    "analyst",
];
const customStaffRolePattern = /^custom_[a-z0-9_]{3,40}$/;
function isStaffRoleName(role) {
    return (staffRoleNames.includes(role) ||
        customStaffRolePattern.test(role));
}
function isKnownRole(role) {
    return role === "guest" || role === "owner" || isStaffRoleName(role);
}
const roleIdentifierSchema = zod_1.z
    .string()
    .refine((role) => assignableRoles.includes(role) ||
    customStaffRolePattern.test(role), "Invalid role identifier.");
const staffRoleIdentifierSchema = zod_1.z
    .string()
    .refine((role) => staffRoleNames.includes(role) ||
    customStaffRolePattern.test(role), "Invalid staff role identifier.");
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
];
const defaultRolePermissions = {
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
const roleSchema = zod_1.z.object({
    uid: zod_1.z.string().min(1),
    role: roleIdentifierSchema,
});
const quoteSchema = zod_1.z.object({
    propertyId: zod_1.z.string().min(1),
    checkIn: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    checkOut: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    guests: zod_1.z.number().int().positive(),
    selectedAddOns: addOns_js_1.selectedAddOnsSchema.optional(),
});
const businessIdCounters = "systemCounters";
function propertyPrefix(name) {
    const words = name
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase()
        .match(/[A-Z]+/g) ?? [];
    return `${words[0]?.[0] ?? "P"}${words[1]?.[0] ?? "X"}`;
}
async function nextBusinessId(kind, prefix = "") {
    const db = (0, firestore_1.getFirestore)();
    return db.runTransaction(async (transaction) => {
        const counterRef = db.collection(businessIdCounters).doc(kind);
        const counter = await transaction.get(counterRef);
        const next = Number(counter.data()?.next ?? 0) + 1;
        if (!Number.isSafeInteger(next) || next < 1 || next > (kind === "property" ? 99999 : 999999))
            throw new https_1.HttpsError("resource-exhausted", "The reference ID sequence needs administrator attention.");
        transaction.set(counterRef, { next, updatedAt: firestore_2.FieldValue.serverTimestamp() }, { merge: true });
        return `${prefix}${String(next).padStart(kind === "property" ? 5 : 6, "0")}`;
    });
}
async function ensureOwnerRecordId(ownerId) {
    const db = (0, firestore_1.getFirestore)();
    return db.runTransaction(async (transaction) => {
        const ownerRef = db.collection("users").doc(ownerId);
        const owner = await transaction.get(ownerRef);
        if (!owner.exists)
            throw new https_1.HttpsError("not-found", "Owner profile not found.");
        const existing = owner.data()?.ownerRecordId;
        if (typeof existing === "string" && /^\d{6}$/.test(existing))
            return existing;
        const counterRef = db.collection(businessIdCounters).doc("owner");
        const counter = await transaction.get(counterRef);
        const next = Number(counter.data()?.next ?? 0) + 1;
        if (!Number.isSafeInteger(next) || next < 1 || next > 999999)
            throw new https_1.HttpsError("resource-exhausted", "The owner reference ID sequence needs administrator attention.");
        const ownerRecordId = String(next).padStart(6, "0");
        transaction.set(counterRef, { next, updatedAt: firestore_2.FieldValue.serverTimestamp() }, { merge: true });
        transaction.set(ownerRef, { ownerRecordId, updatedAt: firestore_2.FieldValue.serverTimestamp() }, { merge: true });
        return ownerRecordId;
    });
}
async function ensureStaffRecordId(staffId) {
    const db = (0, firestore_1.getFirestore)();
    return db.runTransaction(async (transaction) => {
        const staffRef = db.collection("users").doc(staffId);
        const staff = await transaction.get(staffRef);
        if (!staff.exists)
            throw new https_1.HttpsError("not-found", "Staff profile not found.");
        const existing = staff.data()?.staffRecordId;
        if (typeof existing === "string" && /^ST\d{6}$/.test(existing))
            return existing;
        const counterRef = db.collection(businessIdCounters).doc("staff");
        const counter = await transaction.get(counterRef);
        const next = Number(counter.data()?.next ?? 0) + 1;
        if (!Number.isSafeInteger(next) || next < 1 || next > 999999)
            throw new https_1.HttpsError("resource-exhausted", "The staff reference ID sequence needs attention.");
        const staffRecordId = `ST${String(next).padStart(6, "0")}`;
        transaction.set(counterRef, { next, updatedAt: firestore_2.FieldValue.serverTimestamp() }, { merge: true });
        transaction.set(staffRef, { staffRecordId, updatedAt: firestore_2.FieldValue.serverTimestamp() }, { merge: true });
        return staffRecordId;
    });
}
async function ensurePropertyRecordId(propertyRef, name) {
    const property = await propertyRef.get();
    const data = property.data() ?? {};
    if (!property.exists)
        throw new https_1.HttpsError("not-found", "Property not found.");
    const ownerRecordId = typeof data.ownerRecordId === "string"
        ? data.ownerRecordId
        : typeof data.ownerId === "string"
            ? await ensureOwnerRecordId(data.ownerId)
            : null;
    return (0, firestore_1.getFirestore)().runTransaction(async (transaction) => {
        const current = await transaction.get(propertyRef);
        if (!current.exists)
            throw new https_1.HttpsError("not-found", "Property not found.");
        if (current.get("ownerId") !== data.ownerId)
            throw new https_1.HttpsError("aborted", "Property owner changed. Retry assignment.");
        const existing = current.get("propertyRecordId");
        if (typeof existing === "string" && /^[A-Z0-9]{2}\d{5}$/.test(existing)) {
            if (ownerRecordId && current.get("ownerRecordId") !== ownerRecordId)
                transaction.update(propertyRef, { ownerRecordId, updatedAt: firestore_2.FieldValue.serverTimestamp() });
            return existing;
        }
        const counterRef = (0, firestore_1.getFirestore)().collection(businessIdCounters).doc("property");
        const counter = await transaction.get(counterRef);
        const next = Number(counter.get("next") ?? 0) + 1;
        if (!Number.isSafeInteger(next) || next < 1 || next > 99999)
            throw new https_1.HttpsError("resource-exhausted", "The property reference ID sequence needs administrator attention.");
        const propertyRecordId = `${propertyPrefix(name)}${String(next).padStart(5, "0")}`;
        transaction.set(counterRef, { next, updatedAt: firestore_2.FieldValue.serverTimestamp() }, { merge: true });
        transaction.update(propertyRef, {
            propertyRecordId,
            ...(ownerRecordId ? { ownerRecordId } : {}),
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        });
        return propertyRecordId;
    });
}
/** Adds a stable display ID after owner-created drafts receive a property name. */
exports.assignPropertyRecordId = (0, firestore_3.onDocumentWritten)({ document: "properties/{propertyId}", region: "asia-south1" }, async (event) => {
    if (!event.data?.after.exists)
        return;
    const property = event.data.after.data();
    if (!property)
        return;
    if (typeof property.propertyRecordId === "string")
        return;
    const name = String(property.name ?? property.title ?? "").trim();
    if (name)
        await ensurePropertyRecordId(event.data.after.ref, name);
});
/** Firebase UIDs remain internal; this is the staff-facing Owner ID. */
exports.assignOwnerRecordId = (0, firestore_3.onDocumentWritten)({ document: "users/{ownerId}", region: "asia-south1" }, async (event) => {
    if (!event.data?.after.exists)
        return;
    const user = event.data.after.data();
    if (!user)
        return;
    if (user.role === "owner" && typeof user.ownerRecordId !== "string")
        await ensureOwnerRecordId(event.params.ownerId);
});
const contactCaseSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(2).max(80),
    email: zod_1.z.string().trim().email().max(254),
    category: zod_1.z.enum(["question", "suggestion", "hosting", "collaboration", "other"]),
    subject: zod_1.z.string().trim().min(3).max(160),
    message: zod_1.z.string().trim().min(20).max(4000),
});
function dateRange(checkIn, checkOut) {
    const start = new Date(`${checkIn}T00:00:00Z`);
    const end = new Date(`${checkOut}T00:00:00Z`);
    if (end < start)
        throw new https_1.HttpsError("invalid-argument", "Check-out cannot be before check-in.");
    const dates = [];
    for (const current = start; current < end; current.setUTCDate(current.getUTCDate() + 1))
        dates.push(current.toISOString().slice(0, 10));
    if (!dates.length && checkIn === checkOut)
        dates.push(checkIn);
    return dates;
}
function indiaToday() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}
function asNumber(value, fallback = 0) {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
function includeServiceFee(rates, baseAccommodation, serviceFee) {
    let allocated = 0;
    return rates.map((rate, index) => {
        const included = index === rates.length - 1
            ? serviceFee - allocated
            : Math.round((rate / baseAccommodation) * serviceFee);
        allocated += included;
        return rate + included;
    });
}
/** Public contact requests are validated server-side and remain staff-only in Firestore. */
exports.createSupportCase = (0, https_1.onCall)({ region: "asia-south1" }, async (request) => {
    const parsed = contactCaseSchema.safeParse(request.data);
    if (!parsed.success) {
        throw new https_1.HttpsError("invalid-argument", "Please provide your name, a valid email address, subject, and message.");
    }
    const supportCase = (0, firestore_1.getFirestore)().collection("supportCases").doc();
    await supportCase.set({
        ...parsed.data,
        requesterId: request.auth?.uid ?? null,
        source: "contact_form",
        status: "open",
        createdAt: firestore_2.FieldValue.serverTimestamp(),
        updatedAt: firestore_2.FieldValue.serverTimestamp(),
    });
    return { caseId: supportCase.id };
});
/** Role grants are limited to Super Admin. Bootstrap is a one-time, verified-email recovery path. */
exports.setUserRole = (0, https_1.onCall)({ region: "asia-south1" }, async (request) => {
    const result = roleSchema.safeParse(request.data);
    if (!result.success)
        throw new https_1.HttpsError("invalid-argument", "Invalid role request.");
    const db = (0, firestore_1.getFirestore)();
    const configuredBootstrapEmail = (process.env.SUPER_ADMIN_BOOTSTRAP_EMAIL ?? "superadmin@stayco.app")
        .trim()
        .toLowerCase();
    const existingSuperAdmin = await db
        .collection("users")
        .where("role", "==", "super_admin")
        .limit(1)
        .get();
    const canBootstrap = process.env.ALLOW_SUPER_ADMIN_BOOTSTRAP !== "false" &&
        result.data.role === "super_admin" &&
        result.data.uid === request.auth?.uid &&
        request.auth?.token.email_verified === true &&
        Boolean(configuredBootstrapEmail) &&
        String(request.auth?.token.email ?? "").toLowerCase() === configuredBootstrapEmail &&
        existingSuperAdmin.empty;
    const callerRoles = Array.isArray(request.auth?.token.roles)
        ? request.auth.token.roles
        : [String(request.auth?.token.role ?? "")];
    if (!callerRoles.includes("super_admin") && !canBootstrap)
        throw new https_1.HttpsError("permission-denied", "Super Admin access is required.");
    const synced = isStaffRoleName(result.data.role)
        ? await (0, sessionHandoff_js_2.syncUserClaims)(result.data.uid, { replaceStaffRole: result.data.role })
        : result.data.role === "owner"
            ? await (0, sessionHandoff_js_2.syncUserClaims)(result.data.uid, {
                replaceStaffRole: null,
                addRoles: ["owner", "guest"],
            })
            : await (0, sessionHandoff_js_2.syncUserClaims)(result.data.uid, {
                replaceStaffRole: null,
                removeRoles: ["owner"],
                addRoles: ["guest"],
            });
    await db
        .collection("users")
        .doc(result.data.uid)
        .set({
        role: synced.primaryRole,
        roles: synced.roles,
        ...(result.data.role === "super_admin" ? { profileComplete: true } : {}),
        updatedAt: firestore_2.FieldValue.serverTimestamp(),
    }, { merge: true });
    return { ok: true };
});
/** Recalculates a quote from Firestore data. The browser must never authorise a total. */
exports.quoteStay = (0, https_1.onCall)({ region: "asia-south1" }, async (request) => {
    const parsed = quoteSchema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Invalid quote request.");
    const input = parsed.data;
    const propertySnapshot = await (0, firestore_1.getFirestore)()
        .collection("properties")
        .doc(input.propertyId)
        .get();
    if (!propertySnapshot.exists)
        throw new https_1.HttpsError("not-found", "Property not found.");
    const property = propertySnapshot.data() ?? {};
    if (property.status !== "published" || property.approvalStatus !== "approved")
        throw new https_1.HttpsError("failed-precondition", "This property is not bookable.");
    if (input.guests > asNumber(property.guests))
        throw new https_1.HttpsError("invalid-argument", "This stay cannot accommodate that many guests.");
    const dates = dateRange(input.checkIn, input.checkOut);
    if (input.checkIn !== input.checkOut && dates.length < asNumber(property.minimumStay, 1))
        throw new https_1.HttpsError("invalid-argument", "This stay does not meet the minimum-night requirement.");
    if (input.checkIn < indiaToday())
        throw new https_1.HttpsError("failed-precondition", "These dates cannot be booked.");
    const advanceBookingDays = asNumber(property.advanceBookingDays);
    if (advanceBookingDays) {
        const latest = new Date(`${indiaToday()}T00:00:00Z`);
        latest.setUTCDate(latest.getUTCDate() + advanceBookingDays);
        if (input.checkIn > latest.toISOString().slice(0, 10))
            throw new https_1.HttpsError("failed-precondition", "These dates are outside the advance-booking window.");
    }
    const inventory = await Promise.all(dates.map((date) => (0, firestore_1.getFirestore)().collection("availabilityDays").doc(`${input.propertyId}_${date}`).get()));
    if (inventory.some((day) => ["held", "booked"].includes(String(day.data()?.status))))
        throw new https_1.HttpsError("failed-precondition", "One or more nights are no longer available.");
    const holds = await (0, firestore_1.getFirestore)()
        .collection("bookingHolds")
        .where("propertyId", "==", input.propertyId)
        .where("status", "==", "held")
        .where("expiresAt", ">", new Date())
        .get();
    if (holds.docs.some((hold) => {
        const value = hold.data();
        return dateRange(String(value.checkIn), String(value.checkOut)).some((date) => dates.includes(date));
    }))
        throw new https_1.HttpsError("failed-precondition", "One or more nights are temporarily held.");
    const dateRates = property.dateRates && typeof property.dateRates === "object"
        ? property.dateRates
        : {};
    const baseNightlyRates = dates.map((date) => {
        const override = asNumber(dateRates[date], -1);
        if (override >= 0)
            return override;
        const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
        return weekday === 0 || weekday === 6
            ? asNumber(property.weekendNightlyRate, Math.round(asNumber(property.basePrice) * (1 + asNumber(property.weekendPremium) / 100)))
            : asNumber(property.basePrice);
    });
    const baseAccommodation = baseNightlyRates.reduce((sum, rate) => sum + rate, 0);
    const extraGuestFee = Math.max(0, input.guests - asNumber(property.includedGuests, asNumber(property.guests))) *
        asNumber(property.extraGuestFee) *
        dates.length;
    const cleaningFee = asNumber(property.cleaningFee);
    const serviceFee = 0;
    const nightlyRates = baseNightlyRates;
    const accommodation = nightlyRates.reduce((sum, rate) => sum + rate, 0);
    const discount = asNumber(property.discountAmount);
    const nightsCount = Math.max(1, dates.length);
    const taxableStayAmount = Math.max(0, accommodation + extraGuestFee - discount);
    const taxPercent = (0, gst_js_1.resolveGstSlabPercent)(taxableStayAmount / nightsCount);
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
    idempotencyKey: zod_1.z.string().trim().min(12).max(128).optional(),
    couponCode: zod_1.z.string().trim().max(32).optional(),
    specialRequests: zod_1.z.string().trim().max(2000).optional(),
    estimatedArrivalTime: zod_1.z.string().trim().max(64).optional(),
    guestDetails: zod_1.z.object({
        fullName: zod_1.z.string().trim().min(2),
        email: zod_1.z.string().email(),
        phone: zod_1.z.string().trim().min(8).max(20),
    }),
    acceptedTerms: zod_1.z.literal(true),
    acceptedCancellation: zod_1.z.literal(true),
});
const ownerDecisionSchema = zod_1.z.object({
    bookingId: zod_1.z.string().min(1),
    decision: zod_1.z.enum(["accept", "reject"]),
});
const paymentVerificationSchema = zod_1.z.object({
    bookingId: zod_1.z.string().min(1),
    razorpayOrderId: zod_1.z.string().min(1),
    razorpayPaymentId: zod_1.z.string().min(1),
    razorpaySignature: zod_1.z.string().min(1),
});
const holdMinutes = 15;
let cachedRootRazorpay = null;
function razorpay() {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret)
        throw new https_1.HttpsError("failed-precondition", "Payments are not configured.");
    if (cachedRootRazorpay &&
        cachedRootRazorpay.keyId === keyId &&
        cachedRootRazorpay.keySecret === keySecret) {
        return cachedRootRazorpay.instance;
    }
    const instance = new razorpay_1.default({ key_id: keyId, key_secret: keySecret });
    cachedRootRazorpay = { keyId, keySecret, instance };
    return instance;
}
function paymentSignatureIsValid(orderId, paymentId, signature) {
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret || !orderId || !paymentId || !signature)
        return false;
    try {
        const expected = (0, node_crypto_1.createHmac)("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
        const a = Buffer.from(expected, "utf8");
        const b = Buffer.from(signature, "utf8");
        return a.length === b.length && (0, node_crypto_1.timingSafeEqual)(a, b);
    }
    catch {
        return false;
    }
}
function webhookSignatureIsValid(rawBody, signature) {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret || !rawBody || !signature)
        return false;
    try {
        const bodyBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, "utf8");
        const expected = (0, node_crypto_1.createHmac)("sha256", secret).update(bodyBuffer).digest("hex");
        const a = Buffer.from(expected, "utf8");
        const b = Buffer.from(signature, "utf8");
        return a.length === b.length && (0, node_crypto_1.timingSafeEqual)(a, b);
    }
    catch {
        return false;
    }
}
function event(db, bookingId, booking, fromStatus, toStatus, actorId, eventType, metadata = {}) {
    return db.collection("bookingEvents").doc().set({
        bookingId,
        propertyId: booking.propertyId,
        guestId: booking.guestId,
        fromStatus,
        toStatus,
        actorId,
        eventType,
        metadata,
        createdAt: firestore_2.FieldValue.serverTimestamp(),
        updatedAt: firestore_2.FieldValue.serverTimestamp(),
    });
}
function inventoryReference(propertyId, date) {
    return (0, firestore_1.getFirestore)().collection("availabilityDays").doc(`${propertyId}_${date}`);
}
async function calculateBookingQuote(property, input, transaction, propertyId) {
    if (input.guests > asNumber(property.guests))
        throw new https_1.HttpsError("invalid-argument", "This stay cannot accommodate that many guests.");
    const dates = dateRange(input.checkIn, input.checkOut);
    if (input.checkIn !== input.checkOut && dates.length < asNumber(property.minimumStay, 1))
        throw new https_1.HttpsError("invalid-argument", "This stay does not meet the minimum-night requirement.");
    if (input.checkIn < indiaToday() ||
        (property.allowSameDayBooking === false && input.checkIn === indiaToday()))
        throw new https_1.HttpsError("failed-precondition", "These dates cannot be booked.");
    const dateRates = property.dateRates && typeof property.dateRates === "object"
        ? property.dateRates
        : {};
    const baseNightlyRates = dates.map((date) => {
        const override = asNumber(dateRates[date], -1);
        if (override >= 0)
            return override;
        const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
        return weekday === 0 || weekday === 6
            ? asNumber(property.weekendNightlyRate, Math.round(asNumber(property.basePrice) * (1 + asNumber(property.weekendPremium) / 100)))
            : asNumber(property.basePrice);
    });
    const baseAccommodation = baseNightlyRates.reduce((total, rate) => total + rate, 0);
    const extraGuestFee = Math.max(0, input.guests - asNumber(property.includedGuests, asNumber(property.guests))) *
        asNumber(property.extraGuestFee) *
        dates.length;
    const cleaningFee = asNumber(property.cleaningFee);
    const serviceFee = 0;
    const nightlyRates = baseNightlyRates;
    const accommodation = nightlyRates.reduce((total, rate) => total + rate, 0);
    const propertyDiscount = asNumber(property.discountAmount);
    const addOnResult = (0, addOns_js_1.calculateSelectedAddOns)(property.addOns, input.selectedAddOns, {
        nights: dates.length,
        guests: input.guests,
    });
    const nightsCount = Math.max(1, dates.length);
    const nightlyTariffPerUnit = Math.max(0, accommodation + extraGuestFee - propertyDiscount) / nightsCount;
    const taxPercent = (0, gst_js_1.resolveGstSlabPercent)(nightlyTariffPerUnit);
    const taxes = Math.round((Math.max(0, accommodation + extraGuestFee + addOnResult.addOnsTotal - propertyDiscount) *
        taxPercent) /
        100);
    const preCouponSubtotal = Math.max(0, accommodation +
        cleaningFee +
        extraGuestFee +
        addOnResult.addOnsTotal +
        taxes -
        propertyDiscount);
    let couponCode = "";
    let couponDiscount = 0;
    if (input.couponCode && transaction && propertyId) {
        couponCode = (0, coupons_js_2.normalizeCouponCode)(input.couponCode);
        const couponSnap = await transaction.get((0, firestore_1.getFirestore)().doc(`coupons/${couponCode}`));
        const coupon = couponSnap.data();
        if (!couponSnap.exists ||
            !coupon?.active ||
            !(coupon.expiresAt instanceof firestore_2.Timestamp) ||
            coupon.expiresAt.toMillis() <= Date.now()) {
            throw new https_1.HttpsError("failed-precondition", "This coupon is invalid or expired.");
        }
        if (coupon.scope === "host" &&
            (coupon.ownerId !== property.ownerId || coupon.propertyId !== propertyId)) {
            throw new https_1.HttpsError("failed-precondition", "This coupon is not valid for this property.");
        }
        const percent = zod_1.z.number().int().min(1).max(100).parse(coupon.discountPercent);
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
async function createPaymentOrder(bookingId, amount) {
    const order = await razorpay().orders.create({
        amount: Math.round(amount * 100),
        currency: "INR",
        receipt: bookingId,
        notes: { bookingId },
    });
    return { id: order.id, amount: order.amount, currency: order.currency };
}
async function startPayment(bookingId) {
    const db = (0, firestore_1.getFirestore)();
    const bookingRef = db.collection("bookings").doc(bookingId);
    const claim = await db.runTransaction(async (transaction) => {
        const bookingSnapshot = await transaction.get(bookingRef);
        if (!bookingSnapshot.exists)
            throw new https_1.HttpsError("not-found", "Booking not found.");
        const booking = bookingSnapshot.data() ?? {};
        if (!["payment_pending", "owner_accepted", "payment_processing"].includes(String(booking.status)))
            throw new https_1.HttpsError("failed-precondition", "This booking cannot be paid for.");
        if (String(booking.paymentStatus) === "paid")
            throw new https_1.HttpsError("failed-precondition", "This booking is already paid.");
        if (booking.holdExpiresAt instanceof firestore_2.Timestamp &&
            booking.holdExpiresAt.toMillis() <= Date.now())
            throw new https_1.HttpsError("failed-precondition", "This payment window has expired.");
        if (typeof booking.razorpayOrderId === "string" && booking.razorpayOrderId) {
            return {
                mode: "existing",
                booking,
                orderId: booking.razorpayOrderId,
                amount: Math.round(asNumber(booking.totalAmount) * 100),
            };
        }
        if (booking.orderState === "creating") {
            throw new https_1.HttpsError("aborted", "Payment preparation is already in progress. Please wait a moment and retry.");
        }
        transaction.update(bookingRef, {
            orderState: "creating",
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        });
        return {
            mode: "create",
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
    let order;
    try {
        order = await createPaymentOrder(bookingId, asNumber(booking.totalAmount));
    }
    catch (err) {
        await bookingRef
            .update({ orderState: firestore_2.FieldValue.delete(), updatedAt: firestore_2.FieldValue.serverTimestamp() })
            .catch(() => undefined);
        throw err;
    }
    const batch = db.batch();
    batch.update(bookingRef, {
        status: "payment_processing",
        orderState: "ready",
        razorpayOrderId: order.id,
        updatedAt: firestore_2.FieldValue.serverTimestamp(),
    });
    batch.set(db.collection("payments").doc(bookingId), {
        bookingId,
        guestId: booking.guestId,
        status: "pending",
        amount: order.amount,
        amountRupees: booking.totalAmount,
        currency: "INR",
        razorpayOrderId: order.id,
        createdAt: firestore_2.FieldValue.serverTimestamp(),
        updatedAt: firestore_2.FieldValue.serverTimestamp(),
    }, { merge: true });
    batch.set(db.collection("bookingEvents").doc(), {
        bookingId,
        propertyId: booking.propertyId,
        guestId: booking.guestId,
        fromStatus: String(booking.status),
        toStatus: "payment_processing",
        actorId: "system",
        eventType: "payment_order_created",
        metadata: { razorpayOrderId: order.id },
        createdAt: firestore_2.FieldValue.serverTimestamp(),
        updatedAt: firestore_2.FieldValue.serverTimestamp(),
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
exports.createBooking = (0, https_1.onCall)({
    region: "asia-south1",
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    secrets: paymentSecrets_js_1.paymentSecrets,
}, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Please sign in to continue.");
    const parsed = bookingSchema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Please check the booking details.");
    const input = parsed.data;
    const db = (0, firestore_1.getFirestore)();
    const propertyRef = db.collection("properties").doc(input.propertyId);
    const deterministicId = input.idempotencyKey
        ? `v1_${(0, node_crypto_1.createHash)("sha256").update(`${request.auth.uid}:${input.idempotencyKey}`).digest("hex").slice(0, 32)}`
        : null;
    const bookingRef = deterministicId
        ? db.collection("bookings").doc(deterministicId)
        : db.collection("bookings").doc();
    const holdRef = db.collection("bookingHolds").doc(bookingRef.id);
    let bookingMode = "request";
    let reusedExisting = false;
    let createdBooking = null;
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
        if (!propertySnapshot.exists)
            throw new https_1.HttpsError("not-found", "Property not found.");
        const property = propertySnapshot.data() ?? {};
        if (property.individualUnitBookingEnabled === true || property.inventoryVersion === 2)
            throw new https_1.HttpsError("failed-precondition", "Select an individual unit before booking this property.");
        if (property.subscriptionRestrictionActive === true)
            throw new https_1.HttpsError("failed-precondition", "This property is currently unavailable for new bookings due to an expired subscription.");
        if (property.status !== "published" || property.approvalStatus !== "approved")
            throw new https_1.HttpsError("failed-precondition", "This property is not bookable.");
        if (property.bookingMode !== "instant") {
            const dupRequests = await transaction.get(db
                .collection("bookings")
                .where("propertyId", "==", input.propertyId)
                .where("guestId", "==", request.auth.uid)
                .where("status", "==", "requested")
                .limit(10));
            if ((dupRequests?.docs ?? []).some((d) => {
                const b = d.data();
                return String(b.checkIn) < input.checkOut && String(b.checkOut) > input.checkIn;
            })) {
                throw new https_1.HttpsError("already-exists", "You already have a pending booking request for these dates.");
            }
        }
        const quote = await calculateBookingQuote(property, input, transaction, input.propertyId);
        const inventory = await Promise.all(quote.dates.map((date) => transaction.get(inventoryReference(input.propertyId, date))));
        if (inventory.some((day) => ["held", "booked"].includes(String(day.data()?.status))))
            throw new https_1.HttpsError("aborted", "One or more nights were just booked. Please choose different dates.");
        bookingMode = property.bookingMode === "instant" ? "instant" : "request";
        const status = bookingMode === "instant" ? "payment_pending" : "requested";
        const holdExpiresAt = bookingMode === "instant" ? firestore_2.Timestamp.fromMillis(Date.now() + holdMinutes * 60000) : null;
        const booking = {
            guestId: request.auth.uid,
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
            createdAt: firestore_2.FieldValue.serverTimestamp(),
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        };
        createdBooking = booking;
        transaction.set(bookingRef, booking);
        if (bookingMode === "instant") {
            transaction.set(holdRef, {
                bookingId: bookingRef.id,
                bookingRequestId: bookingRef.id,
                guestId: request.auth.uid,
                propertyId: input.propertyId,
                unitId: "default",
                checkIn: input.checkIn,
                checkOut: input.checkOut,
                status: "held",
                expiresAt: holdExpiresAt,
                createdAt: firestore_2.FieldValue.serverTimestamp(),
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
            });
            quote.dates.forEach((date) => transaction.set(inventoryReference(input.propertyId, date), {
                propertyId: input.propertyId,
                unitId: "default",
                date,
                status: "held",
                bookingId: bookingRef.id,
                price: null,
                minimumStay: null,
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
                createdAt: firestore_2.FieldValue.serverTimestamp(),
            }, { merge: true }));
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
        createdAt: firestore_2.FieldValue.serverTimestamp(),
        updatedAt: firestore_2.FieldValue.serverTimestamp(),
    });
    logBatch.set(db.collection("auditLogs").doc(), {
        actorId: request.auth.uid,
        action: "booking_created",
        targetType: "booking",
        targetId: bookingRef.id,
        status: "active",
        createdAt: firestore_2.FieldValue.serverTimestamp(),
        updatedAt: firestore_2.FieldValue.serverTimestamp(),
    });
    if (bookingMode === "request") {
        await Promise.all([
            logBatch.commit(),
            (0, notifications_js_1.notify)(String(booking.ownerId ?? ""), "New booking request", "A guest has requested dates for your property."),
        ]);
        return { bookingId: bookingRef.id, mode: bookingMode };
    }
    // Instant booking fast path: create Razorpay order in parallel with event/audit batch
    // (orderState="creating" was already claimed atomically in Transaction #1).
    const logCommitPromise = logBatch.commit();
    let order;
    try {
        order = await createPaymentOrder(bookingRef.id, asNumber(booking.totalAmount));
    }
    catch (err) {
        await Promise.allSettled([
            logCommitPromise,
            bookingRef.update({
                orderState: firestore_2.FieldValue.delete(),
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
            }),
        ]);
        throw err;
    }
    const finalBatch = db.batch();
    finalBatch.update(bookingRef, {
        status: "payment_processing",
        orderState: "ready",
        razorpayOrderId: order.id,
        updatedAt: firestore_2.FieldValue.serverTimestamp(),
    });
    finalBatch.set(db.collection("payments").doc(bookingRef.id), {
        bookingId: bookingRef.id,
        guestId: booking.guestId,
        status: "pending",
        amount: order.amount,
        amountRupees: booking.totalAmount,
        currency: "INR",
        razorpayOrderId: order.id,
        createdAt: firestore_2.FieldValue.serverTimestamp(),
        updatedAt: firestore_2.FieldValue.serverTimestamp(),
    }, { merge: true });
    finalBatch.set(db.collection("bookingEvents").doc(), {
        bookingId: bookingRef.id,
        propertyId: booking.propertyId,
        guestId: booking.guestId,
        fromStatus: String(booking.status),
        toStatus: "payment_processing",
        actorId: "system",
        eventType: "payment_order_created",
        metadata: { razorpayOrderId: order.id },
        createdAt: firestore_2.FieldValue.serverTimestamp(),
        updatedAt: firestore_2.FieldValue.serverTimestamp(),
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
});
exports.decideBookingRequest = (0, https_1.onCall)({ region: "asia-south1", secrets: paymentSecrets_js_1.paymentSecrets }, async (request) => {
    const callerClaimedRoles = Array.isArray(request.auth?.token.roles)
        ? request.auth.token.roles.map(String)
        : [String(request.auth?.token.role ?? "")];
    const callerRole = callerClaimedRoles.find((r) => ["super_admin", "operations_admin", "owner"].includes(r)) ??
        String(request.auth?.token.role ?? "");
    if (!request.auth || !["owner", "super_admin", "operations_admin"].includes(callerRole))
        throw new https_1.HttpsError("permission-denied", "Owner access is required.");
    const parsed = ownerDecisionSchema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Invalid booking decision.");
    const db = (0, firestore_1.getFirestore)();
    const bookingRef = db.collection("bookings").doc(parsed.data.bookingId);
    const snapshot = await bookingRef.get();
    if (!snapshot.exists)
        throw new https_1.HttpsError("not-found", "Booking not found.");
    const booking = snapshot.data() ?? {};
    if (callerRole === "owner" && booking.ownerId !== request.auth.uid)
        throw new https_1.HttpsError("permission-denied", "This request belongs to another owner.");
    if (booking.status !== "requested")
        throw new https_1.HttpsError("failed-precondition", "This request has already been handled.");
    if (parsed.data.decision === "reject") {
        await bookingRef.update({
            status: "owner_rejected",
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        });
        await event(db, bookingRef.id, booking, "requested", "owner_rejected", request.auth.uid, "owner_rejected");
        await (0, notifications_js_1.notify)(booking.guestId, "Booking request declined", "The host declined your booking request.");
        return { bookingId: bookingRef.id, status: "owner_rejected" };
    }
    const expiresAt = firestore_2.Timestamp.fromMillis(Date.now() + holdMinutes * 60000);
    await db.runTransaction(async (transaction) => {
        const property = await transaction.get(db.doc(`properties/${booking.propertyId}`));
        if (property.get("individualUnitBookingEnabled") === true ||
            property.get("inventoryVersion") === 2)
            throw new https_1.HttpsError("failed-precondition", "Legacy requests must be resolved before enabling individual bookings.");
        const dates = dateRange(String(booking.checkIn), String(booking.checkOut));
        const inventory = await Promise.all(dates.map((date) => transaction.get(inventoryReference(String(booking.propertyId), date))));
        if (inventory.some((day) => ["held", "booked"].includes(String(day.data()?.status))))
            throw new https_1.HttpsError("aborted", "These dates are no longer available.");
        transaction.update(bookingRef, {
            status: "owner_accepted",
            holdExpiresAt: expiresAt,
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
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
            createdAt: firestore_2.FieldValue.serverTimestamp(),
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        });
        dates.forEach((date) => transaction.set(inventoryReference(String(booking.propertyId), date), {
            propertyId: booking.propertyId,
            unitId: "default",
            date,
            status: "held",
            bookingId: bookingRef.id,
            price: null,
            minimumStay: null,
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
            createdAt: firestore_2.FieldValue.serverTimestamp(),
        }, { merge: true }));
    });
    const payment = await startPayment(bookingRef.id);
    await event(db, bookingRef.id, booking, "requested", "owner_accepted", request.auth.uid, "owner_accepted");
    await (0, notifications_js_1.notify)(booking.guestId, "Booking request accepted", "Your payment window is now open to confirm this stay.");
    return { ...payment, status: "payment_processing" };
});
async function confirmPayment(bookingId, orderId, paymentId, source) {
    const db = (0, firestore_1.getFirestore)();
    const bookingRef = db.collection("bookings").doc(bookingId);
    const outcome = await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(bookingRef);
        if (!snapshot.exists)
            throw new https_1.HttpsError("not-found", "Booking not found.");
        const booking = snapshot.data() ?? {};
        if (booking.status === "confirmed")
            return { bookingId, status: "confirmed" };
        if (["cancelled", "refund_pending", "refunded"].includes(booking.status))
            return { bookingId, status: "refund_pending" };
        if (booking.razorpayOrderId !== orderId)
            throw new https_1.HttpsError("permission-denied", "Payment order does not match this booking.");
        const holdExpired = booking.holdExpiresAt instanceof firestore_2.Timestamp && booking.holdExpiresAt.toMillis() <= Date.now();
        const dates = dateRange(String(booking.checkIn), String(booking.checkOut));
        const inventory = await Promise.all(dates.map((date) => transaction.get(inventoryReference(String(booking.propertyId), date))));
        const datesUnavailable = inventory.some((day) => String(day.data()?.bookingId) !== bookingId &&
            ["held", "booked"].includes(String(day.data()?.status)));
        if (holdExpired || datesUnavailable) {
            const status = "refund_pending";
            const refundAmount = Math.round(asNumber(booking.totalAmount) * 100);
            transaction.update(bookingRef, {
                status,
                paymentStatus: "paid",
                razorpayPaymentId: paymentId,
                refundAmount,
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
            });
            transaction.set(db.collection("payments").doc(bookingId), {
                bookingId,
                guestId: booking.guestId,
                status: "refund_pending",
                amount: refundAmount,
                amountRupees: booking.totalAmount,
                currency: "INR",
                razorpayOrderId: orderId,
                razorpayPaymentId: paymentId,
                verifiedBy: source,
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
                createdAt: firestore_2.FieldValue.serverTimestamp(),
            }, { merge: true });
            transaction.set(db.collection("unitRefunds").doc(bookingId), {
                bookingId,
                guestId: booking.guestId,
                paymentId,
                amount: refundAmount,
                status: "pending",
                createdAt: firestore_2.FieldValue.serverTimestamp(),
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
            }, { merge: true });
            transaction.update(db.collection("bookingHolds").doc(bookingId), {
                status: "expired",
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
            });
            if (holdExpired || datesUnavailable) {
                inventory.forEach((day) => {
                    if (String(day.data()?.bookingId) === bookingId &&
                        String(day.data()?.status) === "held") {
                        transaction.set(day.ref, { status: "available", bookingId: null, updatedAt: firestore_2.FieldValue.serverTimestamp() }, { merge: true });
                    }
                });
            }
            return { bookingId, status };
        }
        const split = (0, commission_js_1.calculateCommissionSplit)(booking.totalAmount, (0, commission_js_1.resolveCommissionPercent)(booking.commissionPercent, null, commission_js_1.DEFAULT_PLATFORM_COMMISSION_PERCENT));
        transaction.update(bookingRef, {
            status: "confirmed",
            paymentStatus: "paid",
            razorpayPaymentId: paymentId,
            commissionPercent: split.commissionPercent,
            commissionAmount: split.commissionAmount,
            hostNetAmount: split.hostNetAmount,
            confirmedAt: firestore_2.FieldValue.serverTimestamp(),
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        });
        (0, checkIn_js_1.createCheckInCode)(transaction, bookingId, String(booking.guestId), db);
        transaction.set(db.collection("payments").doc(bookingId), {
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
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
            createdAt: firestore_2.FieldValue.serverTimestamp(),
        }, { merge: true });
        transaction.update(db.collection("bookingHolds").doc(bookingId), {
            status: "confirmed",
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        });
        dates.forEach((date) => transaction.set(inventoryReference(String(booking.propertyId), date), {
            status: "booked",
            bookingId,
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        }, { merge: true }));
        return { bookingId, status: "confirmed" };
    });
    const booking = (await bookingRef.get()).data() ?? {};
    if (outcome.status === "confirmed") {
        await event(db, bookingId, booking, "payment_processing", "confirmed", "system", "payment_verified", { source, paymentId });
        await Promise.all([
            (0, notifications_js_1.notify)(booking.guestId, "Booking confirmed", "Your payment was verified and your stay is confirmed."),
            (0, notifications_js_1.notify)(booking.ownerId, "Booking confirmed", "A guest payment was verified for one of your stays."),
        ]);
        try {
            await (0, index_js_1.enqueueBookingNotifications)(db, bookingId, `direct_${bookingId}_${Date.now()}`);
        }
        catch (err) {
            (0, logger_1.warn)("Recoverable booking notification outbox enqueue failure", {
                bookingId,
                error: String(err),
            });
        }
    }
    else if (outcome.status === "refund_pending") {
        await event(db, bookingId, booking, "payment_processing", "refund_pending", "system", "hold_expired_refund_queued", { source, paymentId });
        await (0, notifications_js_1.notify)(booking.guestId, "Payment received - refund initiated", "Your payment arrived after the hold window expired. A full refund has been initiated.");
    }
    return outcome;
}
async function assertCapturedPayment(bookingId, orderId, paymentId) {
    const booking = await (0, firestore_1.getFirestore)().collection("bookings").doc(bookingId).get();
    const payment = (await razorpay().payments.fetch(paymentId));
    if (!booking.exists ||
        payment.order_id !== orderId ||
        payment.amount !== Math.round(asNumber(booking.data()?.totalAmount) * 100) ||
        payment.currency !== "INR" ||
        payment.status !== "captured")
        throw new https_1.HttpsError("failed-precondition", "Payment is not captured for this booking.");
}
exports.verifyBookingPayment = (0, https_1.onCall)({
    region: "asia-south1",
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    secrets: [...paymentSecrets_js_1.paymentSecrets, ...index_js_1.allNotificationSecrets],
}, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Please sign in to continue.");
    const parsed = paymentVerificationSchema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Invalid payment verification data.");
    const booking = await (0, firestore_1.getFirestore)().collection("bookings").doc(parsed.data.bookingId).get();
    if (!booking.exists || booking.data()?.guestId !== request.auth.uid)
        throw new https_1.HttpsError("permission-denied", "Booking access denied.");
    if (!paymentSignatureIsValid(parsed.data.razorpayOrderId, parsed.data.razorpayPaymentId, parsed.data.razorpaySignature))
        throw new https_1.HttpsError("permission-denied", "Payment signature could not be verified.");
    if (booking.get("inventoryVersion") === 2) {
        const user = await (0, auth_1.getAuth)().getUser(request.auth.uid);
        if (user.disabled ||
            !request.auth.token.auth_time ||
            request.auth.token.auth_time * 1000 < Date.parse(user.tokensValidAfterTime ?? "1970-01-01"))
            throw new https_1.HttpsError("permission-denied", "An active session is required.");
        return (0, individualBookingApi_js_1.unitBookingService)({
            uid: user.uid,
            role: String(user.customClaims?.role ?? "guest"),
        }).confirm(parsed.data.bookingId, parsed.data.razorpayOrderId, parsed.data.razorpayPaymentId);
    }
    await assertCapturedPayment(parsed.data.bookingId, parsed.data.razorpayOrderId, parsed.data.razorpayPaymentId);
    const outcome = await confirmPayment(parsed.data.bookingId, parsed.data.razorpayOrderId, parsed.data.razorpayPaymentId, "checkout_callback");
    return { bookingId: parsed.data.bookingId, status: outcome.status };
});
exports.startBookingPayment = (0, https_1.onCall)({
    region: "asia-south1",
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    secrets: paymentSecrets_js_1.paymentSecrets,
}, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Please sign in to continue.");
    const parsed = zod_1.z.object({ bookingId: zod_1.z.string().min(1) }).safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Invalid booking ID.");
    const snap = await (0, firestore_1.getFirestore)().collection("bookings").doc(parsed.data.bookingId).get();
    if (!snap.exists || snap.data()?.guestId !== request.auth.uid)
        throw new https_1.HttpsError("permission-denied", "Booking access denied.");
    if (snap.get("inventoryVersion") === 2) {
        return {
            ...(await (0, individualBookingApi_js_1.unitBookingService)({
                uid: request.auth.uid,
                role: String(request.auth.token.role ?? "guest"),
            }).startPayment(parsed.data.bookingId)),
            keyId: process.env.RAZORPAY_KEY_ID ?? "",
            mode: "instant",
        };
    }
    return { ...(await startPayment(parsed.data.bookingId)), mode: "instant" };
});
exports.razorpayWebhook = (0, https_1.onRequest)({
    region: "asia-south1",
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    secrets: [...paymentSecrets_js_1.webhookSecrets, ...index_js_1.allNotificationSecrets],
}, async (request, response) => {
    if (request.method !== "POST" ||
        !webhookSignatureIsValid(request.rawBody, request.header("x-razorpay-signature"))) {
        response.status(400).send("Invalid webhook signature.");
        return;
    }
    const payload = request.body;
    const eventType = payload.event ?? "";
    const payment = payload.payload?.payment?.entity;
    const refund = payload.payload?.refund?.entity;
    const paymentId = payment?.id ?? refund?.payment_id;
    const orderId = payment?.order_id;
    if (!paymentId && !orderId) {
        response.status(200).send("Ignored.");
        return;
    }
    const db = (0, firestore_1.getFirestore)();
    const webhookMarkerRef = db
        .collection("paymentWebhooks")
        .doc(`${eventType}_${paymentId ?? orderId}`);
    // Atomic idempotency claim: prevents concurrent duplicate webhook execution
    const webhookClaim = await db.runTransaction(async (transaction) => {
        const existing = await transaction.get(webhookMarkerRef);
        if (existing.exists && existing.data()?.status === "completed") {
            return "duplicate";
        }
        transaction.set(webhookMarkerRef, {
            event: eventType,
            paymentId: paymentId ?? null,
            orderId: orderId ?? null,
            status: "processing",
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        }, { merge: true });
        return "process";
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
                        const paymentStatus = totalPaise > 0 && refundedPaise < totalPaise ? "partially_refunded" : "refunded";
                        transaction.update(bRef, {
                            status: "refunded",
                            paymentStatus,
                            updatedAt: firestore_2.FieldValue.serverTimestamp(),
                        });
                        transaction.update(db.collection("payments").doc(bId), {
                            status: paymentStatus,
                            updatedAt: firestore_2.FieldValue.serverTimestamp(),
                        });
                        transaction.set(db.collection("unitRefunds").doc(bId), {
                            status: "processed",
                            refundId: refund.id ?? null,
                            providerStatus: refund.status ?? "processed",
                            updatedAt: firestore_2.FieldValue.serverTimestamp(),
                        }, { merge: true });
                    });
                }
            }
        }
        await webhookMarkerRef.set({
            event: eventType,
            paymentId: paymentId ?? null,
            refundId: refund?.id ?? null,
            status: "completed",
            createdAt: firestore_2.FieldValue.serverTimestamp(),
        }, { merge: true });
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
            await (0, individualBookingApi_js_1.unitBookingWorker)().confirm(bookingId, orderId, paymentId);
        }
        else {
            await assertCapturedPayment(bookingId, orderId, paymentId);
            await confirmPayment(bookingId, orderId, paymentId, "webhook");
        }
    }
    else if (eventType === "payment.failed") {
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
            if (!bSnap.exists ||
                protectedStatuses.has(String(bData.status)) ||
                bData.paymentStatus === "paid") {
                return;
            }
            transaction.update(bRef, {
                status: "payment_failed",
                paymentStatus: "failed",
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
            });
            transaction.set(db.collection("payments").doc(bookingId), { status: "failed", updatedAt: firestore_2.FieldValue.serverTimestamp() }, { merge: true });
        });
    }
    // Mark webhook processing as completed
    await webhookMarkerRef.set({
        event: eventType,
        paymentId,
        orderId,
        status: "completed",
        createdAt: firestore_2.FieldValue.serverTimestamp(),
    }, { merge: true });
    response.status(200).send("OK");
});
exports.expireBookingHolds = (0, scheduler_1.onSchedule)({ region: "asia-south1", schedule: "every 5 minutes" }, async () => {
    const db = (0, firestore_1.getFirestore)();
    const health = db.doc("systemJobHealth/expireBookingHolds");
    await health.set({ lastStartedAt: firestore_2.FieldValue.serverTimestamp(), status: "running" }, { merge: true });
    try {
        const expired = await db
            .collection("bookingHolds")
            .where("status", "==", "held")
            .where("expiresAt", "<=", firestore_2.Timestamp.now())
            .limit(100)
            .get();
        if (expired.size >= 80) {
            (0, logger_1.warn)("High expired bookingHolds backlog detected", {
                alertType: "hold_expiry_high_backlog",
                expiredCount: expired.size,
            });
        }
        await Promise.all(expired.docs.map(async (hold) => {
            const value = hold.data();
            if (value.inventoryVersion === 2) {
                await (0, individualBookingApi_js_1.unitBookingWorker)().expire(String(value.bookingId));
                return;
            }
            const datesList = dateRange(String(value.checkIn), String(value.checkOut));
            await db.runTransaction(async (transaction) => {
                const bookingRef = db.collection("bookings").doc(String(value.bookingId));
                const dayRefs = datesList.map((date) => inventoryReference(String(value.propertyId), date));
                const [booking, ...daySnaps] = await Promise.all([
                    transaction.get(bookingRef),
                    ...dayRefs.map((ref) => transaction.get(ref)),
                ]);
                const currentStatus = String(booking.data()?.status ?? "");
                if (!booking.exists ||
                    !["payment_pending", "payment_processing"].includes(currentStatus)) {
                    transaction.update(hold.ref, {
                        status: "expired",
                        updatedAt: firestore_2.FieldValue.serverTimestamp(),
                    });
                    return;
                }
                transaction.update(hold.ref, {
                    status: "expired",
                    updatedAt: firestore_2.FieldValue.serverTimestamp(),
                });
                transaction.update(bookingRef, {
                    status: "expired",
                    updatedAt: firestore_2.FieldValue.serverTimestamp(),
                });
                daySnaps.forEach((daySnap, i) => {
                    if (String(daySnap.data()?.bookingId) === String(value.bookingId)) {
                        transaction.set(dayRefs[i], {
                            status: "available",
                            bookingId: null,
                            updatedAt: firestore_2.FieldValue.serverTimestamp(),
                        }, { merge: true });
                    }
                });
            });
        }));
        await health.set({
            lastCompletedAt: firestore_2.FieldValue.serverTimestamp(),
            status: "completed",
            processedCount: expired.size,
        }, { merge: true });
    }
    catch (err) {
        await health
            .set({
            status: "failed",
            lastError: err instanceof Error ? err.message : String(err),
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        }, { merge: true })
            .catch(() => undefined);
        throw err;
    }
});
exports.healthz = (0, https_1.onRequest)({ region: "asia-south1", maxInstances: 2 }, async (request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
        response.status(405).send("Method Not Allowed");
        return;
    }
    try {
        await (0, firestore_1.getFirestore)().doc("settings/commission").get();
        response.status(200).json({
            ok: true,
            region: "asia-south1",
            timestamp: new Date().toISOString(),
        });
    }
    catch {
        response.status(503).json({ ok: false, region: "asia-south1" });
    }
});
const adminOperationSchema = zod_1.z.object({
    action: zod_1.z.enum([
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
    targetId: zod_1.z.string().optional(),
    enabled: zod_1.z.boolean().optional(),
    cancellationPolicy: zod_1.z.enum(["flexible", "moderate", "strict"]).optional(),
    unitId: zod_1.z.string().optional(),
    status: zod_1.z.string().optional(),
    note: zod_1.z.string().max(1000).optional(),
    propertyId: zod_1.z.string().optional(),
    date: zod_1.z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    commissionPercent: zod_1.z.number().min(0).max(100).optional(),
    role: roleIdentifierSchema.optional(),
    email: zod_1.z.string().email().optional(),
    phone: zod_1.z
        .string()
        .regex(/^\+[1-9]\d{7,14}$/)
        .optional(),
    title: zod_1.z.string().trim().min(3).max(120).optional(),
    city: zod_1.z.string().trim().min(2).max(80).optional(),
    state: zod_1.z.string().trim().min(2).max(80).optional(),
    ownerId: zod_1.z.string().min(1).optional(),
    migrationReportId: zod_1.z.string().optional(),
    migrationCursor: zod_1.z.number().int().nonnegative().optional(),
    migrationBatchSize: zod_1.z.number().int().min(1).max(5).optional(),
    basePrice: zod_1.z.number().int().positive().optional(),
    propertyData: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()).optional(),
    applyPendingChanges: zod_1.z.boolean().optional(),
    permissionRole: staffRoleIdentifierSchema.optional(),
    permissions: zod_1.z.array(zod_1.z.enum(staffPermissions)).max(staffPermissions.length).optional(),
    directory: zod_1.z.enum(["hosts", "guests", "staff"]).optional(),
});
const propertyTransitions = {
    draft: ["under_review"],
    submitted: ["under_review", "changes_requested", "approved", "rejected"],
    under_review: ["changes_requested", "approved", "rejected"],
    changes_requested: ["under_review", "rejected"],
    approved: ["published", "suspended", "rejected"],
    published: ["suspended"],
    suspended: ["approved", "published"],
    rejected: ["under_review", "approved"],
};
async function promotePendingPropertyImages(propertyId, ownerId, images) {
    if (!Array.isArray(images) || !ownerId)
        return images;
    const pending = images.filter((image) => Boolean(image && typeof image === "object" && typeof image.path === "string") &&
        String(image.path).startsWith(`user-uploads/${ownerId}/`));
    if (!pending.length)
        return images;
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
    const sourceBucket = (0, storage_1.getStorage)().bucket();
    const copied = [];
    for (const image of pending) {
        const sourcePath = String(image.path);
        const file = sourceBucket.file(sourcePath);
        const [contents, metadata] = await Promise.all([file.download(), file.getMetadata()]);
        const fileName = sourcePath.split("/").at(-1) ?? `${(0, node_crypto_1.randomBytes)(16).toString("hex")}.jpg`;
        const key = `property-images/${ownerId}/${propertyId}/${fileName}`;
        await client.send(new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: contents[0],
            ContentType: metadata[0].contentType ?? "application/octet-stream",
        }));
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
        const path = image && typeof image === "object"
            ? String(image.path ?? "")
            : "";
        return replacements.get(sourceBucket.file(path).name) ?? image;
    });
}
/** Audited administrative changes; clients cannot write operational records directly. */
exports.adminOperation = (0, https_1.onCall)({
    region: "asia-south1",
    timeoutSeconds: 540,
    secrets: [r2AccountId, r2AccessKeyId, r2SecretAccessKey],
}, async (request) => {
    const parsed = adminOperationSchema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Invalid administrative action.");
    const input = parsed.data;
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in to continue.");
    const caller = await (0, auth_1.getAuth)().getUser(request.auth.uid);
    const callerClaimRoles = Array.isArray(caller.customClaims?.roles)
        ? caller.customClaims.roles.map(String)
        : [];
    const callerRole = callerClaimRoles.find((r) => isStaffRoleName(r)) ?? String(caller.customClaims?.role ?? "");
    if (caller.disabled ||
        !isStaffRoleName(callerRole) ||
        !Number.isFinite(Number(request.auth.token.auth_time)) ||
        Number(request.auth.token.auth_time) * 1000 <
            Date.parse(caller.tokensValidAfterTime ?? "1970-01-01"))
        throw new https_1.HttpsError("permission-denied", "Your staff session is no longer active. Sign in again.");
    const db = (0, firestore_1.getFirestore)();
    const roleDefinition = await db.collection("roleDefinitions").doc(callerRole).get();
    const configured = roleDefinition.data()?.permissions;
    const effectivePermissions = new Set(Array.isArray(configured)
        ? configured.filter((permission) => typeof permission === "string")
        : (defaultRolePermissions[callerRole] ?? []));
    const can = (permission) => callerRole === "super_admin" || effectivePermissions.has(permission);
    if (input.action === "migrate_public_media") {
        if (callerRole !== "super_admin")
            throw new https_1.HttpsError("permission-denied", "Only a Super Admin can migrate public media.");
        const { migratePublicMediaBatch } = await import("./mediaMigration.js");
        return migratePublicMediaBatch(db, caller.uid, {
            reportId: input.migrationReportId,
            cursor: input.migrationCursor,
            batchSize: input.migrationBatchSize,
        });
    }
    if (input.action === "unit_inventory_setup") {
        if (!can("properties.review"))
            throw new https_1.HttpsError("permission-denied", "Property review access is required.");
        if (!input.targetId || !input.cancellationPolicy)
            throw new https_1.HttpsError("invalid-argument", "Property and cancellation policy are required.");
        return (0, unitInventorySetup_js_1.setupUnitInventory)(db, caller.uid, input.targetId, input.cancellationPolicy);
    }
    if (input.action === "unit_booking_toggle") {
        if (!can("properties.review"))
            throw new https_1.HttpsError("permission-denied", "Property review access is required.");
        if (!input.targetId || typeof input.enabled !== "boolean")
            throw new https_1.HttpsError("invalid-argument", "Property and booking state are required.");
        return (0, unitBookingControl_js_1.setUnitBookingEnabled)(db, caller.uid, input.targetId, input.enabled, false, input.unitId);
    }
    if (["property_status", "property_verify", "property_update"].includes(input.action) &&
        !can("properties.review"))
        throw new https_1.HttpsError("permission-denied", "Property review access is required.");
    if (input.action === "block_inventory" && !can("properties.review"))
        throw new https_1.HttpsError("permission-denied", "Operations access is required.");
    if (["owner_application_status", "owner_application_update"].includes(input.action) &&
        !can("owners.verify"))
        throw new https_1.HttpsError("permission-denied", "Operations access is required.");
    if (input.action === "account_status" && !can("guests.suspend"))
        throw new https_1.HttpsError("permission-denied", "Guest account access is required.");
    if (["property_create", "owner_manual_create", "staff_manual_assign"].includes(input.action) &&
        callerRole !== "super_admin")
        throw new https_1.HttpsError("permission-denied", "Super Admin access is required.");
    if (input.action === "reconcile_user_directory" && callerRole !== "super_admin")
        throw new https_1.HttpsError("permission-denied", "Super Admin access is required.");
    if (input.action === "backfill_business_ids" && callerRole !== "super_admin")
        throw new https_1.HttpsError("permission-denied", "Super Admin access is required.");
    if (input.action === "directory_list") {
        const requiredPermission = input.directory === "hosts"
            ? "owners.read"
            : input.directory === "staff"
                ? "staff.manage"
                : "guests.read";
        if (!can(requiredPermission))
            throw new https_1.HttpsError("permission-denied", "Directory access is required.");
    }
    if (input.action === "commission" && !can("payouts.manage"))
        throw new https_1.HttpsError("permission-denied", "Finance access is required.");
    if (["role", "role_permissions"].includes(input.action) && callerRole !== "super_admin")
        throw new https_1.HttpsError("permission-denied", "Super Admin access is required.");
    if (input.action === "directory_list") {
        if (!input.directory)
            throw new https_1.HttpsError("invalid-argument", "Choose a user directory.");
        const [users, properties, applications, guestBookings] = await Promise.all([
            db.collection("users").get(),
            db.collection("properties").select("ownerId", "name", "title").get(),
            db.collection("ownerApplications").where("status", "==", "approved").get(),
            input.directory === "guests"
                ? db
                    .collection("bookings")
                    .select("guestId", "bookingReference", "reference", "propertyId", "propertyName", "totalAmount", "status", "paymentStatus", "checkIn", "checkOut", "createdAt")
                    .get()
                : Promise.resolve(null),
        ]);
        const authUsers = [];
        let pageToken;
        do {
            const page = await (0, auth_1.getAuth)().listUsers(1000, pageToken);
            authUsers.push(...page.users);
            pageToken = page.pageToken;
        } while (pageToken);
        const profiles = new Map(users.docs.map((user) => [user.id, user.data()]));
        const propertyCounts = new Map();
        const propertyNames = new Map();
        for (const property of properties.docs) {
            const pData = property.data();
            const ownerId = pData.ownerId;
            if (typeof ownerId === "string")
                propertyCounts.set(ownerId, (propertyCounts.get(ownerId) ?? 0) + 1);
            const pName = String(pData.name ?? pData.title ?? "").trim();
            if (pName)
                propertyNames.set(property.id, pName);
        }
        const guestBookingMap = new Map();
        if (guestBookings) {
            for (const bDoc of guestBookings.docs) {
                const b = bDoc.data();
                const gId = typeof b.guestId === "string" ? b.guestId : "";
                if (!gId)
                    continue;
                const propId = typeof b.propertyId === "string" ? b.propertyId : null;
                const pName = String(b.propertyName ?? "").trim() ||
                    (propId ? propertyNames.get(propId) : undefined) ||
                    "StayCo Property";
                const amount = Number(b.totalAmount ?? 0) || 0;
                const bStatus = String(b.status ?? "pending");
                const pStatus = String(b.paymentStatus ?? "pending");
                const isConfirmedOrPaid = ["confirmed", "checked_in", "completed"].includes(bStatus) || pStatus === "paid";
                const sortAt = b.createdAt instanceof firestore_2.Timestamp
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
        const approvedApplicants = new Set(applications.docs
            .map((application) => application.data().userId)
            .filter((userId) => typeof userId === "string"));
        const records = authUsers
            .map((account) => {
            const profile = profiles.get(account.uid) ?? {};
            const claimedRole = String(account.customClaims?.role ?? "");
            const storedRole = String(profile.role ?? "guest");
            const role = isKnownRole(claimedRole) ? claimedRole : storedRole;
            const staff = isStaffRoleName(role);
            const propertyCount = propertyCounts.get(account.uid) ?? 0;
            const host = !staff &&
                (role === "owner" || propertyCount > 0 || approvedApplicants.has(account.uid));
            const included = input.directory === "staff" ? staff : input.directory === "hosts" ? host : !staff;
            const gSummary = guestBookingMap.get(account.uid);
            const recentBookings = gSummary
                ? gSummary.items.slice(0, 25).map(({ sortAt: _, ...rest }) => rest)
                : [];
            return {
                included,
                id: account.uid,
                displayName: account.displayName?.trim() ||
                    String(profile.displayName ?? account.email?.split("@")[0] ?? "Guest"),
                email: account.email ?? String(profile.email ?? ""),
                phone: account.phoneNumber ??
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
            if (countDiff !== 0)
                return countDiff;
            return left.email.localeCompare(right.email);
        });
        return { ok: true, records };
    }
    let auditSummary = {};
    if (input.action === "backfill_business_ids") {
        const [bookings, guests] = await Promise.all([
            db.collection("bookings").get(),
            db.collection("users").where("role", "==", "guest").get(),
        ]);
        for (const booking of bookings.docs)
            await (0, customerReferences_js_1.ensureCustomerReference)(booking.ref, "booking");
        for (const guest of guests.docs)
            await (0, customerReferences_js_1.ensureCustomerReference)(guest.ref, "guest");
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
        if (!input.targetId)
            throw new https_1.HttpsError("invalid-argument", "Property is required.");
        const propertyRef = db.collection("properties").doc(input.targetId);
        const property = await propertyRef.get();
        if (!property.exists)
            throw new https_1.HttpsError("not-found", "Property not found.");
        const verificationStatus = input.status === "unverified" ? "unverified" : "verified";
        await propertyRef.update({
            verificationStatus,
            verifiedBy: request.auth.uid,
            verifiedAt: firestore_2.FieldValue.serverTimestamp(),
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        });
        await (0, notifications_js_1.notify)(property.data()?.ownerId, verificationStatus === "verified"
            ? "Property marked verified"
            : "Property verification removed", `${String(property.data()?.name ?? "Your property")} has been ${verificationStatus}.`);
        auditSummary = { verificationStatus };
    }
    if (input.action === "property_update") {
        if (!input.targetId)
            throw new https_1.HttpsError("invalid-argument", "Property is required.");
        const propertyRef = db.collection("properties").doc(input.targetId);
        const property = await propertyRef.get();
        if (!property.exists)
            throw new https_1.HttpsError("not-found", "Property not found.");
        if (input.applyPendingChanges) {
            const pending = property.data()?.pendingChanges;
            if (!pending || typeof pending !== "object" || Array.isArray(pending))
                throw new https_1.HttpsError("failed-precondition", "There are no pending property changes to approve.");
            await propertyRef.update({
                ...pending,
                pendingChanges: firestore_2.FieldValue.delete(),
                pendingChangeStatus: firestore_2.FieldValue.delete(),
                pendingChangesUpdatedAt: firestore_2.FieldValue.delete(),
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
            });
            auditSummary = { updated: "approved pending property changes" };
        }
        else {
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
            const propertyChanges = Object.fromEntries(Object.entries(input.propertyData ?? {}).filter(([key]) => editablePropertyFields.includes(key)));
            if ("addOns" in propertyChanges) {
                propertyChanges.addOns = (0, addOns_js_1.normalizePropertyAddOns)(propertyChanges.addOns);
            }
            if ("description" in propertyChanges) {
                const descError = (0, propertyValidation_js_1.validatePropertyDescription)(propertyChanges.description);
                if (descError) {
                    throw new https_1.HttpsError("invalid-argument", descError);
                }
                propertyChanges.description = String(propertyChanges.description).trim();
            }
            if ("latitude" in propertyChanges || "longitude" in propertyChanges) {
                const nextLat = "latitude" in propertyChanges ? propertyChanges.latitude : property.data()?.latitude;
                const nextLng = "longitude" in propertyChanges ? propertyChanges.longitude : property.data()?.longitude;
                if (nextLat !== null &&
                    nextLat !== undefined &&
                    nextLat !== "" ||
                    (nextLng !== null && nextLng !== undefined && nextLng !== "")) {
                    const coordCheck = (0, indiaLocation_js_1.validateIndiaCoordinates)(nextLat, nextLng);
                    if (!coordCheck.valid) {
                        throw new https_1.HttpsError("invalid-argument", coordCheck.message);
                    }
                    propertyChanges.latitude = coordCheck.latitude;
                    propertyChanges.longitude = coordCheck.longitude;
                }
            }
            if ("serviceFeePercent" in propertyChanges) {
                const percent = Number(propertyChanges.serviceFeePercent);
                if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
                    throw new https_1.HttpsError("invalid-argument", "Service fee percentage must be between 0 and 100.");
                }
                propertyChanges.serviceFeePercent = percent;
            }
            if ("taxPercent" in propertyChanges) {
                const percent = Number(propertyChanges.taxPercent);
                if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
                    throw new https_1.HttpsError("invalid-argument", "GST percentage must be between 0 and 100.");
                }
                propertyChanges.taxPercent = percent;
            }
            if (input.propertyData &&
                ("units" in input.propertyData || "hasMultipleUnits" in input.propertyData)) {
                if (property.data()?.inventoryVersion === 2 || property.data()?.migrationLock) {
                    throw new https_1.HttpsError("failed-precondition", "Active inventory must be edited through the unit catalogue.");
                }
                try {
                    Object.assign(propertyChanges, (0, submittedUnits_js_1.submittedUnitFields)(input.propertyData));
                }
                catch {
                    throw new https_1.HttpsError("invalid-argument", "Each unit requires a name, valid capacity, room counts and a positive nightly price.");
                }
            }
            const city = input.city ??
                (typeof propertyChanges.city === "string"
                    ? propertyChanges.city
                    : String(property.data()?.city ?? ""));
            const state = input.state ??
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
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
            });
            auditSummary = {
                updated: input.propertyData ? "complete property form" : "property details",
            };
        }
    }
    if (input.action === "property_status") {
        if (!input.targetId ||
            ![
                "under_review",
                "approved",
                "published",
                "suspended",
                "rejected",
                "changes_requested",
            ].includes(input.status ?? ""))
            throw new https_1.HttpsError("invalid-argument", "Invalid property status.");
        const status = input.status;
        if (status === "approved" && !can("properties.approve"))
            throw new https_1.HttpsError("permission-denied", "Property approval access is required.");
        if (status === "published" && !can("properties.publish"))
            throw new https_1.HttpsError("permission-denied", "Property publishing access is required.");
        if (status === "suspended" && !can("properties.suspend"))
            throw new https_1.HttpsError("permission-denied", "Operations access is required.");
        if (status === "suspended" && !input.note?.trim())
            throw new https_1.HttpsError("invalid-argument", "A suspension reason is required.");
        const propertyRef = db.collection("properties").doc(input.targetId);
        const property = await propertyRef.get();
        if (!property.exists)
            throw new https_1.HttpsError("not-found", "Property not found.");
        const currentStatus = String(property.data()?.status ?? "");
        if (!propertyTransitions[currentStatus]?.includes(status))
            throw new https_1.HttpsError("failed-precondition", "This property status transition is not allowed.");
        const propertyData = property.data() ?? {};
        if (status === "approved" || status === "published") {
            const descError = (0, propertyValidation_js_1.validatePropertyDescription)(propertyData.description);
            if (descError) {
                throw new https_1.HttpsError("failed-precondition", descError);
            }
            const latVal = propertyData.latitude;
            const lngVal = propertyData.longitude;
            if ((latVal !== null && latVal !== undefined && latVal !== "") ||
                (lngVal !== null && lngVal !== undefined && lngVal !== "")) {
                const coordCheck = (0, indiaLocation_js_1.validateIndiaCoordinates)(latVal, lngVal);
                if (!coordCheck.valid) {
                    throw new https_1.HttpsError("failed-precondition", coordCheck.message);
                }
            }
        }
        const ownerId = String(propertyData.ownerId ?? "");
        const publishedImages = status === "published"
            ? await promotePendingPropertyImages(input.targetId, ownerId, propertyData.images)
            : propertyData.images;
        await propertyRef.update({
            status,
            ...(publishedImages !== undefined ? { images: publishedImages } : {}),
            ...(status === "approved"
                ? {
                    approvedBy: caller.uid,
                    approvedByName: caller.displayName || caller.email || caller.uid,
                    approvedAt: firestore_2.FieldValue.serverTimestamp(),
                }
                : {}),
            approvalStatus: status === "approved" || status === "published"
                ? "approved"
                : status === "rejected"
                    ? "rejected"
                    : "pending",
            publishedAt: status === "published" ? firestore_2.FieldValue.serverTimestamp() : null,
            adminNote: input.note ?? "",
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        });
        if ((status === "approved" || status === "published") && ownerId) {
            try {
                const selectedPlan = propertyData.selectedPlanId || "growth";
                const billingCycle = propertyData.billingCycle || "monthly";
                await (0, subscriptionEntitlements_js_1.activateTrialOnPropertyApproval)(ownerId, input.targetId, selectedPlan, billingCycle);
            }
            catch (trialError) {
                console.error("Failed to activate 60-day trial on property approval:", trialError);
            }
        }
        if (status === "published") {
            if (ownerId) {
                const ownerProperties = await db
                    .collection("properties")
                    .where("ownerId", "==", ownerId)
                    .get();
                const publishedProperties = ownerProperties.docs.filter((item) => item.data().status === "published" && item.data().approvalStatus === "approved");
                const hostName = String(property.data()?.hostName ?? "StayCo host");
                await Promise.all(publishedProperties.map((item) => item.ref.update({
                    hostName,
                    hostPropertyCount: publishedProperties.length,
                    updatedAt: firestore_2.FieldValue.serverTimestamp(),
                })));
            }
        }
        const propertyName = String(property.data()?.name ?? "Your property");
        const notificationCopy = {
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
        await (0, notifications_js_1.notify)(property.data()?.ownerId, title, body);
        auditSummary = { beforeStatus: currentStatus, afterStatus: status };
    }
    if (input.action === "block_inventory") {
        if (!input.propertyId || !input.date)
            throw new https_1.HttpsError("invalid-argument", "Property and date are required.");
        await db.runTransaction(async (transaction) => {
            const property = await transaction.get(db.doc(`properties/${input.propertyId}`));
            if (property.get("individualUnitBookingEnabled") === true ||
                property.get("inventoryVersion") === 2)
                throw new https_1.HttpsError("failed-precondition", "Choose a specific unit through the inventory service instead of blocking the entire property.");
            transaction.set(db.collection("availabilityDays").doc(`${input.propertyId}_${input.date}`), {
                propertyId: input.propertyId,
                unitId: "default",
                date: input.date,
                status: "held",
                bookingId: null,
                blockReason: input.note ?? "Administrative block",
                price: null,
                minimumStay: null,
                createdAt: firestore_2.FieldValue.serverTimestamp(),
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
            }, { merge: true });
        });
    }
    if (input.action === "commission") {
        if (input.commissionPercent === undefined)
            throw new https_1.HttpsError("invalid-argument", "Commission is required.");
        await db.collection("settings").doc("commission").set({
            defaultCommissionPercent: input.commissionPercent,
            updatedBy: request.auth.uid,
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        }, { merge: true });
    }
    if (input.action === "role") {
        if (!input.targetId || !input.role)
            throw new https_1.HttpsError("invalid-argument", "User and role are required.");
        const synced = isStaffRoleName(input.role)
            ? await (0, sessionHandoff_js_2.syncUserClaims)(input.targetId, { replaceStaffRole: input.role })
            : input.role === "owner"
                ? await (0, sessionHandoff_js_2.syncUserClaims)(input.targetId, {
                    replaceStaffRole: null,
                    addRoles: ["owner", "guest"],
                })
                : await (0, sessionHandoff_js_2.syncUserClaims)(input.targetId, {
                    replaceStaffRole: null,
                    removeRoles: ["owner"],
                    addRoles: ["guest"],
                });
        await db.collection("users").doc(input.targetId).set({ role: synced.primaryRole, roles: synced.roles, updatedAt: firestore_2.FieldValue.serverTimestamp() }, {
            merge: true,
        });
    }
    if (input.action === "owner_application_status") {
        if (!input.targetId || !["approved", "rejected"].includes(input.status ?? ""))
            throw new https_1.HttpsError("invalid-argument", "Invalid owner application decision.");
        const applicationRef = db.collection("ownerApplications").doc(input.targetId);
        const application = await applicationRef.get();
        if (!application.exists)
            throw new https_1.HttpsError("not-found", "Owner application not found.");
        const applicationData = application.data() ?? {};
        if (applicationData.status === "draft")
            throw new https_1.HttpsError("failed-precondition", "The host must submit this draft before it can be reviewed.");
        const userId = String(applicationData.userId ?? "");
        if (!userId)
            throw new https_1.HttpsError("failed-precondition", "Owner application has no user.");
        const applicant = await (0, auth_1.getAuth)().getUser(userId);
        if (input.status === "approved" &&
            isStaffRoleName(String(applicant.customClaims?.role ?? "guest")))
            throw new https_1.HttpsError("failed-precondition", "Staff accounts cannot be approved as property hosts.");
        await applicationRef.update({
            status: input.status,
            ...(input.status === "approved"
                ? {
                    approvedBy: caller.uid,
                    approvedByName: caller.displayName || caller.email || caller.uid,
                    approvedAt: firestore_2.FieldValue.serverTimestamp(),
                }
                : {}),
            adminNote: input.note ?? "",
            reviewedBy: request.auth.uid,
            reviewedAt: firestore_2.FieldValue.serverTimestamp(),
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        });
        await (0, notifications_js_1.notify)(userId, input.status === "approved" ? "Host application approved" : "Host application declined", input.status === "approved"
            ? "You can now access your Host workspace."
            : "Your application was not approved. Review any note from the StayCo team.");
        if (input.status === "approved") {
            const synced = await (0, sessionHandoff_js_2.syncUserClaims)(userId, { addRoles: ["owner", "guest"] });
            const hostName = applicant.displayName?.trim() || "StayCo host";
            const ownerProperties = await db
                .collection("properties")
                .where("ownerId", "==", userId)
                .get();
            const publishedProperties = ownerProperties.docs.filter((property) => property.data().status === "published" && property.data().approvalStatus === "approved");
            const hostPropertyCount = publishedProperties.length;
            await Promise.all(publishedProperties.map((property) => property.ref.update({
                hostName,
                hostPropertyCount,
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
            })));
            await db.collection("users").doc(userId).set({
                role: synced.primaryRole,
                roles: synced.roles,
                accountCategory: "host",
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
            }, {
                merge: true,
            });
            if (!applicationData.linkedPropertyId) {
                const profile = applicationData.propertyProfile && typeof applicationData.propertyProfile === "object"
                    ? applicationData.propertyProfile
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
                    ...(0, submittedUnits_js_1.submittedUnitFields)(profile),
                    createdAt: firestore_2.FieldValue.serverTimestamp(),
                    updatedAt: firestore_2.FieldValue.serverTimestamp(),
                });
                await applicationRef.update({ linkedPropertyId: propertyRef.id });
            }
            await (0, auth_1.getAuth)().revokeRefreshTokens(userId);
        }
        auditSummary = { decision: input.status ?? "unknown", userId };
    }
    if (input.action === "owner_application_update") {
        if (!input.targetId || !input.propertyData)
            throw new https_1.HttpsError("invalid-argument", "Application and property details are required.");
        const applicationRef = db.collection("ownerApplications").doc(input.targetId);
        const application = await applicationRef.get();
        if (!application.exists)
            throw new https_1.HttpsError("not-found", "Owner application not found.");
        if (["approved", "rejected"].includes(String(application.data()?.status ?? "")))
            throw new https_1.HttpsError("failed-precondition", "This application is already closed.");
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
        const changes = Object.fromEntries(Object.entries(input.propertyData).filter(([key]) => editableFields.includes(key)));
        await applicationRef.update({
            propertyProfile: { ...(application.data()?.propertyProfile ?? {}), ...changes },
            adminNote: input.note ?? "",
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        });
        auditSummary = { updated: "owner application" };
    }
    if (input.action === "account_status") {
        if (!input.targetId || !["active", "suspended"].includes(input.status ?? ""))
            throw new https_1.HttpsError("invalid-argument", "Invalid account status.");
        if (input.status === "suspended" && !input.note?.trim())
            throw new https_1.HttpsError("invalid-argument", "A suspension reason is required.");
        await (0, auth_1.getAuth)().updateUser(input.targetId, {
            disabled: input.status === "suspended",
        });
        if (input.status === "suspended")
            await (0, auth_1.getAuth)().revokeRefreshTokens(input.targetId);
        await db
            .collection("users")
            .doc(input.targetId)
            .set({
            status: input.status,
            accountStatusReason: input.note ?? "",
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        }, { merge: true });
        auditSummary = { accountStatus: input.status ?? "unknown" };
    }
    if (input.action === "property_create") {
        if (!input.title ||
            !input.city ||
            !input.state ||
            (!input.ownerId && !input.email) ||
            !input.basePrice)
            throw new https_1.HttpsError("invalid-argument", "Title, owner, city, state, and base price are required.");
        let owner;
        try {
            owner = input.ownerId
                ? await (0, auth_1.getAuth)().getUser(input.ownerId)
                : await (0, auth_1.getAuth)().getUserByEmail(input.email);
        }
        catch {
            throw new https_1.HttpsError("not-found", "No Firebase Authentication account was found for the selected owner.");
        }
        const ownerRole = String(owner.customClaims?.role ?? "guest");
        if (isStaffRoleName(ownerRole))
            throw new https_1.HttpsError("failed-precondition", "Staff accounts cannot be assigned as property hosts.");
        if (ownerRole !== "owner") {
            const synced = await (0, sessionHandoff_js_2.syncUserClaims)(owner.uid, { addRoles: ["owner", "guest"] });
            await db.collection("users").doc(owner.uid).set({
                role: synced.primaryRole,
                roles: synced.roles,
                accountCategory: "host",
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
            }, { merge: true });
            await (0, auth_1.getAuth)().revokeRefreshTokens(owner.uid);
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
            createdAt: firestore_2.FieldValue.serverTimestamp(),
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        });
        auditSummary = { title: input.title, ownerId: owner.uid };
        input.targetId = propertyRef.id;
    }
    if (input.action === "owner_manual_create") {
        if (!input.email && !input.phone)
            throw new https_1.HttpsError("invalid-argument", "Enter an owner email address or mobile number.");
        let owner;
        try {
            owner = input.email
                ? await (0, auth_1.getAuth)().getUserByEmail(input.email)
                : await (0, auth_1.getAuth)().getUserByPhoneNumber(input.phone);
        }
        catch {
            throw new https_1.HttpsError("not-found", "No Firebase Authentication account was found for those owner details.");
        }
        if (isStaffRoleName(String(owner.customClaims?.role ?? "guest")))
            throw new https_1.HttpsError("failed-precondition", "Staff accounts cannot be assigned as property hosts.");
        const synced = await (0, sessionHandoff_js_2.syncUserClaims)(owner.uid, { addRoles: ["owner", "guest"] });
        await db.collection("users").doc(owner.uid).set({
            role: synced.primaryRole,
            roles: synced.roles,
            accountCategory: "host",
            status: "active",
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        }, { merge: true });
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
            createdAt: firestore_2.FieldValue.serverTimestamp(),
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        });
        await (0, auth_1.getAuth)().revokeRefreshTokens(owner.uid);
        auditSummary = { ownerId: owner.uid };
    }
    if (input.action === "staff_manual_assign") {
        if (!input.email || !input.role)
            throw new https_1.HttpsError("invalid-argument", "Enter a staff email and role.");
        if (["guest", "owner"].includes(input.role))
            throw new https_1.HttpsError("invalid-argument", "Choose an administrative staff role.");
        if (customStaffRolePattern.test(input.role)) {
            const definition = await db.collection("roleDefinitions").doc(input.role).get();
            if (!definition.exists)
                throw new https_1.HttpsError("failed-precondition", "Create this custom role before assigning it.");
        }
        let staff;
        let accountCreated = false;
        try {
            staff = await (0, auth_1.getAuth)().getUserByEmail(input.email);
        }
        catch {
            staff = await (0, auth_1.getAuth)().createUser({
                email: input.email,
                // The staff member sets their own password through the Forgot Password flow.
                password: (0, node_crypto_1.randomBytes)(32).toString("base64url"),
            });
            accountCreated = true;
        }
        const synced = await (0, sessionHandoff_js_2.syncUserClaims)(staff.uid, { replaceStaffRole: input.role });
        const staffRecordId = await ensureStaffRecordId(staff.uid);
        await db
            .collection("users")
            .doc(staff.uid)
            .set({
            role: synced.primaryRole,
            roles: synced.roles,
            accountCategory: "staff",
            staffRecordId,
            staffProvisionedAt: firestore_2.FieldValue.serverTimestamp(),
            status: "active",
            email: staff.email ?? input.email,
            displayName: staff.displayName || input.email.split("@")[0],
            emailVerified: staff.emailVerified,
            ...(accountCreated ? { createdAt: firestore_2.FieldValue.serverTimestamp() } : {}),
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        }, { merge: true });
        await (0, auth_1.getAuth)().revokeRefreshTokens(staff.uid);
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
        const authUsers = [];
        let pageToken;
        do {
            const page = await (0, auth_1.getAuth)().listUsers(1000, pageToken);
            authUsers.push(...page.users);
            pageToken = page.pageToken;
        } while (pageToken);
        const usersById = new Map(users.docs.map((user) => [user.id, user]));
        const authUsersById = new Map(authUsers.map((user) => [user.uid, user]));
        const propertyOwners = new Set(properties.docs
            .map((property) => property.data().ownerId)
            .filter((ownerId) => typeof ownerId === "string"));
        const approvedApplicantIds = new Set(applications.docs
            .map((application) => application.data().userId)
            .filter((userId) => typeof userId === "string"));
        let hosts = 0;
        let guests = 0;
        let staff = 0;
        let promotedHosts = 0;
        const updates = [];
        const accountIds = new Set([...usersById.keys(), ...authUsersById.keys()]);
        for (const userId of accountIds) {
            const user = usersById.get(userId);
            const account = authUsersById.get(userId);
            const data = user?.data() ?? {};
            const claimedRole = String(account?.customClaims?.role ?? "");
            const storedRole = String(data.role ?? "guest");
            const role = isKnownRole(claimedRole) ? claimedRole : storedRole;
            const isStaff = isStaffRoleName(role);
            const isHost = !isStaff &&
                (role === "owner" || propertyOwners.has(userId) || approvedApplicantIds.has(userId));
            const accountCategory = isStaff ? "staff" : isHost ? "host" : "guest";
            if (isStaff)
                staff += 1;
            else if (isHost)
                hosts += 1;
            else
                guests += 1;
            updates.push((user?.ref ?? db.collection("users").doc(userId)).set({
                email: account?.email ?? String(data.email ?? ""),
                displayName: account?.displayName ??
                    String(data.displayName ?? account?.email?.split("@")[0] ?? "Guest"),
                photoURL: account?.photoURL ?? data.photoURL ?? null,
                emailVerified: account?.emailVerified ?? Boolean(data.emailVerified),
                status: data.status ?? (account?.disabled ? "suspended" : "active"),
                ...(user ? {} : { createdAt: firestore_2.FieldValue.serverTimestamp(), profileComplete: false }),
                role: isHost ? "owner" : isStaff ? role : "guest",
                accountCategory,
                ...(isStaff
                    ? { staffProvisionedAt: data.staffProvisionedAt ?? firestore_2.FieldValue.serverTimestamp() }
                    : {}),
                updatedAt: firestore_2.FieldValue.serverTimestamp(),
            }, { merge: true }));
            if (account && isHost && role !== "owner") {
                promotedHosts += 1;
                updates.push((0, sessionHandoff_js_2.syncUserClaims)(userId, { addRoles: ["owner", "guest"] }));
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
            throw new https_1.HttpsError("invalid-argument", "Choose a staff role and its permissions.");
        await db.collection("roleDefinitions").doc(input.permissionRole).set({
            name: input.permissionRole,
            permissions: input.permissions,
            updatedBy: request.auth.uid,
            updatedAt: firestore_2.FieldValue.serverTimestamp(),
        }, { merge: true });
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
        targetType: input.action === "property_status" || input.action === "property_create"
            ? "property"
            : input.action,
        targetId: input.targetId ?? input.propertyId ?? "settings",
        status: "active",
        reason: input.note ?? "",
        summary: auditSummary,
        createdAt: firestore_2.FieldValue.serverTimestamp(),
        updatedAt: firestore_2.FieldValue.serverTimestamp(),
    });
    return { ok: true };
});
