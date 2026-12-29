"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processIndividualRefunds = exports.individualBooking = void 0;
exports.unitBookingService = unitBookingService;
exports.unitBookingWorker = unitBookingWorker;
exports.loadAuthorizedBookingInvoice = loadAuthorizedBookingInvoice;
exports.loadAuthorizedBookingDetails = loadAuthorizedBookingDetails;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const logger_1 = require("firebase-functions/logger");
const scheduler_1 = require("firebase-functions/scheduler");
const razorpay_1 = __importDefault(require("razorpay"));
const paymentSecrets_js_1 = require("./paymentSecrets.js");
const secrets_js_1 = require("./notifications/secrets.js");
const zod_1 = require("zod");
const individualBooking_js_1 = require("./individualBooking.js");
const validation_js_1 = require("./domain/validation.js");
let cachedClient = null;
function client() {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret)
        throw new https_1.HttpsError("failed-precondition", "Payments are not configured.");
    if (cachedClient && cachedClient.keyId === keyId && cachedClient.keySecret === keySecret) {
        return cachedClient.instance;
    }
    const instance = new razorpay_1.default({
        key_id: keyId,
        key_secret: keySecret,
    });
    cachedClient = { keyId, keySecret, instance };
    return instance;
}
const gateway = {
    async createOrder(bookingId, amount) {
        try {
            const order = await client().orders.create({
                amount,
                currency: "INR",
                receipt: bookingId,
                notes: { bookingId },
            });
            return { id: order.id, amount: Number(order.amount), currency: order.currency };
        }
        catch (err) {
            const rzpErr = err;
            const statusCode = Number(rzpErr?.statusCode ?? 0);
            const description = rzpErr?.error?.description ||
                rzpErr?.message ||
                "Payment gateway could not create an order.";
            (0, logger_1.warn)("individualBooking.createOrder.failed", {
                bookingId,
                amount,
                statusCode,
                code: rzpErr?.error?.code,
                description,
            });
            if (statusCode === 401 || statusCode === 403) {
                throw new https_1.HttpsError("failed-precondition", `Razorpay authentication failed: ${description}`);
            }
            if (statusCode >= 400 && statusCode < 500) {
                throw new https_1.HttpsError("invalid-argument", `Razorpay rejected order: ${description}`);
            }
            throw err;
        }
    },
    async findOrderByReceipt(bookingId) {
        const response = await client().orders.all({ receipt: bookingId, count: 10 });
        const items = Array.isArray(response?.items)
            ? response.items
            : [];
        const match = items.find((item) => item?.receipt === bookingId && typeof item?.id === "string");
        return match
            ? {
                id: String(match.id),
                amount: Number(match.amount),
                currency: String(match.currency || "INR"),
            }
            : null;
    },
    async fetchPayment(id) {
        const payment = await client().payments.fetch(id);
        return {
            id: payment.id,
            order_id: payment.order_id,
            status: payment.status,
            amount: Number(payment.amount),
            currency: payment.currency,
        };
    },
    async refund(paymentId, amount, receipt) {
        const refund = await client().payments.refund(paymentId, {
            amount,
            receipt,
            notes: { bookingId: receipt },
        });
        return { id: refund.id, status: refund.status };
    },
    async fetchRefund(paymentId, refundId) {
        const refund = await client().payments.fetchRefund(paymentId, refundId);
        return { id: refund.id, status: refund.status };
    },
};
function unitBookingService(actor) {
    return new individualBooking_js_1.IndividualBookingService((0, firestore_1.getFirestore)(), actor, gateway);
}
function unitBookingWorker() {
    return unitBookingService({ uid: "individual-booking-worker", role: "super_admin" });
}
const propertyAvailabilityCache = new Map();
const availabilityListCache = new Map();
const availabilitySearchCache = new Map();
async function getCachedProperty(propertyId) {
    const cached = propertyAvailabilityCache.get(propertyId);
    if (cached && cached.expiresAt > Date.now())
        return cached.data;
    let snapshot = await (0, firestore_1.getFirestore)().doc(`properties/${propertyId}`).get();
    let resolvedId = propertyId;
    if (!snapshot.exists) {
        const slugQuery = await (0, firestore_1.getFirestore)()
            .collection("properties")
            .where("slug", "==", propertyId)
            .limit(1)
            .get();
        if (!slugQuery.empty) {
            snapshot = slugQuery.docs[0];
            resolvedId = snapshot.id;
        }
    }
    const data = snapshot.exists
        ? { ...snapshot.data(), _resolvedId: resolvedId }
        : {};
    propertyAvailabilityCache.set(propertyId, { data, expiresAt: Date.now() + 30000 });
    return data;
}
const STAFF_INVOICE_ROLES = new Set([
    "super_admin",
    "admin",
    "support",
    "supervisor",
    "finance_admin",
    "ops_admin",
]);
function serializeTimestampIso(value) {
    if (!value)
        return null;
    if (typeof value === "string") {
        const parsed = Date.parse(value);
        return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
    }
    if (typeof value === "object" && value !== null) {
        if ("toDate" in value && typeof value.toDate === "function") {
            return value.toDate().toISOString();
        }
        if ("seconds" in value && typeof value.seconds === "number") {
            return new Date(value.seconds * 1000).toISOString();
        }
        if (value instanceof Date)
            return value.toISOString();
    }
    return null;
}
async function loadAuthorizedBookingInvoice(db, actor, bookingId) {
    validation_js_1.documentIdSchema.parse(bookingId);
    if (!actor.uid)
        throw new https_1.HttpsError("unauthenticated", "Sign in to view this invoice.");
    const bookingRef = db.doc(`bookings/${bookingId}`);
    const bookingSnap = await bookingRef.get();
    if (!bookingSnap.exists)
        throw new https_1.HttpsError("not-found", "Booking not found.");
    const bookingData = bookingSnap.data() ?? {};
    const isStaff = STAFF_INVOICE_ROLES.has(actor.role);
    if (bookingData.guestId !== actor.uid && bookingData.ownerId !== actor.uid && !isStaff) {
        throw new https_1.HttpsError("permission-denied", "Not authorized to view this booking invoice.");
    }
    const propertyId = typeof bookingData.propertyId === "string" ? bookingData.propertyId : "";
    const guestId = typeof bookingData.guestId === "string" ? bookingData.guestId : "";
    const [propSnap, paymentSnap, refundSnap, invoiceSnap, guestSnap] = await Promise.all([
        propertyId ? db.doc(`properties/${propertyId}`).get() : Promise.resolve(null),
        db.doc(`payments/${bookingId}`).get(),
        db.doc(`unitRefunds/${bookingId}`).get(),
        db.doc(`invoices/${bookingId}`).get(),
        guestId ? db.doc(`users/${guestId}`).get() : Promise.resolve(null),
    ]);
    const propData = propSnap?.exists ? (propSnap.data() ?? {}) : {};
    const paymentData = paymentSnap.exists ? (paymentSnap.data() ?? {}) : null;
    const refundData = refundSnap.exists ? (refundSnap.data() ?? {}) : null;
    const invoiceData = invoiceSnap.exists ? (invoiceSnap.data() ?? {}) : null;
    const guestData = guestSnap?.exists ? (guestSnap.data() ?? {}) : {};
    const bookingStatus = String(bookingData.status ?? "");
    const effectivePaymentStatus = String(paymentData?.status ?? bookingData.paymentStatus ?? "pending");
    const isInvoiceEligible = ["paid", "partially_refunded", "refunded"].includes(effectivePaymentStatus) ||
        ["confirmed", "completed", "refund_pending", "refunded"].includes(bookingStatus);
    let invoiceNumber = typeof bookingData.invoiceNumber === "string" && bookingData.invoiceNumber.trim()
        ? bookingData.invoiceNumber.trim()
        : typeof invoiceData?.invoiceNumber === "string" && invoiceData.invoiceNumber.trim()
            ? invoiceData.invoiceNumber.trim()
            : null;
    let invoiceIssuedAt = serializeTimestampIso(bookingData.invoiceIssuedAt) ??
        serializeTimestampIso(invoiceData?.issuedAt) ??
        serializeTimestampIso(bookingData.confirmedAt);
    if (isInvoiceEligible && !invoiceNumber) {
        const issued = await db.runTransaction(async (tx) => {
            const freshBookingSnap = await tx.get(bookingRef);
            const freshBooking = freshBookingSnap.data() ?? {};
            const existingInvSnap = await tx.get(db.doc(`invoices/${bookingId}`));
            const existingInv = existingInvSnap.data() ?? {};
            const existingNo = typeof freshBooking.invoiceNumber === "string" && freshBooking.invoiceNumber.trim()
                ? freshBooking.invoiceNumber.trim()
                : typeof existingInv.invoiceNumber === "string" && existingInv.invoiceNumber.trim()
                    ? existingInv.invoiceNumber.trim()
                    : null;
            if (existingNo) {
                return {
                    invoiceNumber: existingNo,
                    invoiceIssuedAt: serializeTimestampIso(freshBooking.invoiceIssuedAt) ??
                        serializeTimestampIso(existingInv.issuedAt) ??
                        serializeTimestampIso(freshBooking.confirmedAt) ??
                        new Date().toISOString(),
                };
            }
            const issuedDateIso = serializeTimestampIso(freshBooking.confirmedAt) ??
                serializeTimestampIso(paymentData?.updatedAt) ??
                serializeTimestampIso(freshBooking.createdAt) ??
                new Date().toISOString();
            const year = new Date(issuedDateIso).getUTCFullYear();
            const suffixSource = String(freshBooking.bookingReference || bookingId)
                .replace(/[^A-Za-z0-9]/g, "")
                .slice(-8)
                .toUpperCase();
            const generatedNumber = `STAYCO-INV-${year}-${suffixSource}`;
            const issuedTimestamp = firestore_1.Timestamp.fromDate(new Date(issuedDateIso));
            tx.set(db.doc(`invoices/${bookingId}`), {
                invoiceNumber: generatedNumber,
                bookingId,
                bookingReference: freshBooking.bookingReference ?? bookingId,
                guestId: freshBooking.guestId ?? guestId,
                propertyId: freshBooking.propertyId ?? propertyId,
                totalAmount: Number(freshBooking.totalAmount ?? 0),
                currency: String(freshBooking.currency ?? "INR"),
                issuedAt: issuedTimestamp,
                createdAt: firestore_1.FieldValue.serverTimestamp(),
            }, { merge: true });
            tx.set(bookingRef, {
                invoiceNumber: generatedNumber,
                invoiceIssuedAt: issuedTimestamp,
            }, { merge: true });
            return { invoiceNumber: generatedNumber, invoiceIssuedAt: issuedDateIso };
        });
        invoiceNumber = issued.invoiceNumber;
        invoiceIssuedAt = issued.invoiceIssuedAt;
    }
    const bookingGuest = bookingData.guestDetails && typeof bookingData.guestDetails === "object"
        ? bookingData.guestDetails
        : {};
    return {
        booking: {
            id: bookingId,
            bookingReference: typeof bookingData.bookingReference === "string" ? bookingData.bookingReference : undefined,
            status: bookingStatus,
            paymentStatus: effectivePaymentStatus,
            checkIn: String(bookingData.checkIn ?? ""),
            checkOut: String(bookingData.checkOut ?? ""),
            checkOutTime: typeof bookingData.checkOutTime === "string" ? bookingData.checkOutTime : undefined,
            createdAt: serializeTimestampIso(bookingData.createdAt),
            confirmedAt: serializeTimestampIso(bookingData.confirmedAt),
            cancelledAt: serializeTimestampIso(bookingData.cancelledAt),
            currency: String(bookingData.currency ?? "INR"),
            totalAmount: Number(bookingData.totalAmount ?? 0),
            bookingMode: typeof bookingData.bookingMode === "string" ? bookingData.bookingMode : undefined,
            guestCount: bookingData.guestCount ?? null,
            adults: typeof bookingData.adults === "number" ? bookingData.adults : undefined,
            children: typeof bookingData.children === "number" ? bookingData.children : undefined,
            infants: typeof bookingData.infants === "number" ? bookingData.infants : undefined,
            childAges: Array.isArray(bookingData.childAges) ? bookingData.childAges : undefined,
            guestBreakdown: bookingData.guestBreakdown && typeof bookingData.guestBreakdown === "object"
                ? bookingData.guestBreakdown
                : undefined,
            guestDetails: {
                fullName: String(bookingGuest.fullName || guestData.displayName || "").trim() || undefined,
                email: String(bookingGuest.email || guestData.email || "").trim() || undefined,
                phone: String(bookingGuest.phone || guestData.mobileNumber || guestData.phoneNumber || "").trim() || undefined,
                billingAddress: String(bookingGuest.billingAddress ||
                    bookingData.billingAddress ||
                    guestData.billingAddress ||
                    "").trim() || undefined,
            },
            propertyId,
            propertyName: typeof bookingData.propertyName === "string"
                ? bookingData.propertyName
                : String(propData.title || propData.name || "").trim() || undefined,
            unitId: typeof bookingData.unitId === "string" ? bookingData.unitId : undefined,
            unitTypeId: typeof bookingData.unitTypeId === "string" ? bookingData.unitTypeId : undefined,
            unitName: typeof bookingData.unitName === "string" ? bookingData.unitName : undefined,
            quantity: typeof bookingData.quantity === "number" ? bookingData.quantity : undefined,
            unitSelections: Array.isArray(bookingData.unitSelections)
                ? bookingData.unitSelections
                : undefined,
            quote: bookingData.quote ?? undefined,
            selectedAddOns: Array.isArray(bookingData.selectedAddOns)
                ? bookingData.selectedAddOns
                : undefined,
            addOnsTotal: typeof bookingData.addOnsTotal === "number" ? bookingData.addOnsTotal : undefined,
            couponCode: typeof bookingData.couponCode === "string" ? bookingData.couponCode : undefined,
            cancellationPolicySnapshot: bookingData.cancellationPolicySnapshot &&
                typeof bookingData.cancellationPolicySnapshot === "object"
                ? bookingData.cancellationPolicySnapshot
                : undefined,
            refundAmount: typeof bookingData.refundAmount === "number" ? bookingData.refundAmount : undefined,
            razorpayOrderId: typeof bookingData.razorpayOrderId === "string" ? bookingData.razorpayOrderId : undefined,
            razorpayPaymentId: typeof bookingData.razorpayPaymentId === "string"
                ? bookingData.razorpayPaymentId
                : undefined,
            invoiceNumber,
            invoiceIssuedAt,
        },
        property: propSnap?.exists
            ? {
                id: propSnap.id,
                propertyRecordId: typeof propData.propertyRecordId === "string" ? propData.propertyRecordId : undefined,
                title: typeof propData.title === "string" ? propData.title : undefined,
                name: typeof propData.name === "string" ? propData.name : undefined,
                address: typeof propData.address === "string" ? propData.address : undefined,
                addressDetails: propData.addressDetails && typeof propData.addressDetails === "object"
                    ? propData.addressDetails
                    : undefined,
                city: typeof propData.city === "string" ? propData.city : undefined,
                state: typeof propData.state === "string" ? propData.state : undefined,
                postcode: typeof propData.postcode === "string"
                    ? propData.postcode
                    : typeof propData.postalCode === "string"
                        ? propData.postalCode
                        : undefined,
                country: typeof propData.country === "string" ? propData.country : undefined,
                location: typeof propData.location === "string" ? propData.location : undefined,
                checkIn: typeof propData.checkIn === "string" ? propData.checkIn : undefined,
                checkOut: typeof propData.checkOut === "string" ? propData.checkOut : undefined,
            }
            : null,
        payment: paymentData
            ? {
                status: typeof paymentData.status === "string" ? paymentData.status : undefined,
                method: typeof paymentData.method === "string" ? paymentData.method : undefined,
                provider: "Razorpay",
                amount: typeof paymentData.amount === "number" ? paymentData.amount : undefined,
                amountRupees: typeof paymentData.amountRupees === "number" ? paymentData.amountRupees : undefined,
                currency: typeof paymentData.currency === "string" ? paymentData.currency : "INR",
                razorpayOrderId: typeof paymentData.razorpayOrderId === "string"
                    ? paymentData.razorpayOrderId
                    : undefined,
                razorpayPaymentId: typeof paymentData.razorpayPaymentId === "string"
                    ? paymentData.razorpayPaymentId
                    : typeof paymentData.paymentId === "string"
                        ? paymentData.paymentId
                        : undefined,
                refundId: typeof paymentData.refundId === "string" ? paymentData.refundId : undefined,
                createdAt: serializeTimestampIso(paymentData.createdAt),
                updatedAt: serializeTimestampIso(paymentData.updatedAt),
            }
            : null,
        refund: refundData
            ? {
                status: typeof refundData.status === "string" ? refundData.status : undefined,
                amountPaise: typeof refundData.amount === "number" ? refundData.amount : undefined,
                refundId: typeof refundData.refundId === "string" ? refundData.refundId : undefined,
                providerStatus: typeof refundData.providerStatus === "string" ? refundData.providerStatus : undefined,
                requiresReconciliation: Boolean(refundData.requiresReconciliation),
                createdAt: serializeTimestampIso(refundData.createdAt),
                updatedAt: serializeTimestampIso(refundData.updatedAt),
            }
            : null,
    };
}
function formatBookingEventLabel(type, data) {
    if (typeof data.label === "string" && data.label.trim())
        return data.label.trim();
    const labels = {
        booking_created: "Booking request created",
        booking_held: "Inventory hold placed",
        hold_created: "Inventory hold placed",
        payment_initiated: "Payment checkout initiated",
        payment_processing: "Payment submitted for verification",
        payment_captured: "Payment verified & captured",
        payment_failed: "Payment attempt failed",
        booking_confirmed: "Reservation confirmed",
        booking_cancelled: "Reservation cancelled",
        cancelled_by_guest: "Cancelled by guest",
        checked_in: "Guest checked in",
        checked_out: "Guest checked out",
        stay_completed: "Stay completed",
        refund_queued: "Refund queued",
        refund_submitted: "Refund submitted to payment gateway",
        refund_processed: "Refund completed",
        refund_failed: "Refund requires reconciliation",
        booking_expired: "Booking hold expired",
    };
    return labels[type] ?? type.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
async function loadAuthorizedBookingDetails(db, actor, bookingId) {
    validation_js_1.documentIdSchema.parse(bookingId);
    if (!actor.uid)
        throw new https_1.HttpsError("unauthenticated", "Sign in to view this booking.");
    const bookingRef = db.doc(`bookings/${bookingId}`);
    const bookingSnap = await bookingRef.get();
    if (!bookingSnap.exists)
        throw new https_1.HttpsError("not-found", "Booking not found.");
    const bookingData = bookingSnap.data() ?? {};
    const isStaff = STAFF_INVOICE_ROLES.has(actor.role);
    if (bookingData.guestId !== actor.uid && bookingData.ownerId !== actor.uid && !isStaff) {
        throw new https_1.HttpsError("permission-denied", "Not authorized to view this booking.");
    }
    const propertyId = typeof bookingData.propertyId === "string" ? bookingData.propertyId : "";
    const guestId = typeof bookingData.guestId === "string" ? bookingData.guestId : "";
    const [initialPropSnap, paymentSnap, refundSnap, guestSnap, eventsSnap] = await Promise.all([
        propertyId ? db.doc(`properties/${propertyId}`).get() : Promise.resolve(null),
        db.doc(`payments/${bookingId}`).get(),
        db.doc(`unitRefunds/${bookingId}`).get(),
        guestId ? db.doc(`users/${guestId}`).get() : Promise.resolve(null),
        db
            .collection("bookingEvents")
            .where("bookingId", "==", bookingId)
            .limit(40)
            .get()
            .catch(() => null),
    ]);
    let propSnap = initialPropSnap;
    if ((!propSnap || !propSnap.exists) && propertyId) {
        const slugQuery = await db
            .collection("properties")
            .where("slug", "==", propertyId)
            .limit(1)
            .get()
            .catch(() => null);
        if (slugQuery && !slugQuery.empty) {
            propSnap = slugQuery.docs[0];
        }
    }
    const propData = propSnap?.exists ? (propSnap.data() ?? {}) : {};
    const resolvedOwnerId = typeof bookingData.ownerId === "string" && bookingData.ownerId
        ? bookingData.ownerId
        : typeof propData.ownerId === "string"
            ? propData.ownerId
            : "";
    const ownerSnap = resolvedOwnerId
        ? await db
            .doc(`users/${resolvedOwnerId}`)
            .get()
            .catch(() => null)
        : null;
    const ownerData = ownerSnap?.exists ? (ownerSnap.data() ?? {}) : {};
    const paymentData = paymentSnap.exists ? (paymentSnap.data() ?? {}) : null;
    const refundData = refundSnap.exists ? (refundSnap.data() ?? {}) : null;
    const guestData = guestSnap?.exists ? (guestSnap.data() ?? {}) : {};
    const propHost = propData.host && typeof propData.host === "object"
        ? propData.host
        : undefined;
    const propContact = propData.contact && typeof propData.contact === "object"
        ? propData.contact
        : undefined;
    const propOwner = propData.owner && typeof propData.owner === "object"
        ? propData.owner
        : undefined;
    const propertyPhone = String(propData.contactPhone ||
        propData.phone ||
        propData.hostPhone ||
        propHost?.phone ||
        propHost?.mobile ||
        propHost?.mobileNumber ||
        propContact?.phone ||
        propContact?.mobile ||
        propContact?.mobileNumber ||
        propOwner?.phone ||
        propOwner?.mobileNumber ||
        propData.caretakerPhone ||
        propData.managerPhone ||
        propData.mobile ||
        propData.mobileNumber ||
        propData.whatsappNumber ||
        ownerData.mobileNumber ||
        ownerData.phoneNumber ||
        ownerData.alternateMobileNumber ||
        ownerData.phone ||
        ownerData.mobile ||
        ownerData.whatsappNumber ||
        ownerData.contactPhone ||
        bookingData.propertyPhone ||
        bookingData.hostPhone ||
        bookingData.ownerPhone ||
        "").trim();
    const propertyEmail = String(propData.contactEmail ||
        propData.email ||
        propData.hostEmail ||
        propHost?.email ||
        propContact?.email ||
        propOwner?.email ||
        ownerData.email ||
        bookingData.propertyEmail ||
        bookingData.ownerEmail ||
        "").trim();
    const bookingStatus = String(bookingData.status ?? "");
    const effectivePaymentStatus = String(paymentData?.status ?? bookingData.paymentStatus ?? "pending");
    const bookingGuest = bookingData.guestDetails && typeof bookingData.guestDetails === "object"
        ? bookingData.guestDetails
        : {};
    const rawEvents = (eventsSnap?.docs ?? [])
        .map((eventDoc) => {
        const data = eventDoc.data() ?? {};
        const type = String(data.type ?? data.eventType ?? data.status ?? "event");
        const timestamp = serializeTimestampIso(data.createdAt) ??
            serializeTimestampIso(data.timestamp) ??
            serializeTimestampIso(data.at);
        if (!timestamp)
            return null;
        return {
            id: eventDoc.id,
            type,
            label: formatBookingEventLabel(type, data),
            timestamp,
            actorRole: typeof data.actorRole === "string" ? data.actorRole : undefined,
        };
    })
        .filter((item) => Boolean(item))
        .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
    const parsedLat = Number(propData.latitude);
    const parsedLng = Number(propData.longitude);
    return {
        booking: {
            id: bookingId,
            bookingReference: typeof bookingData.bookingReference === "string" ? bookingData.bookingReference : undefined,
            status: bookingStatus,
            paymentStatus: effectivePaymentStatus,
            checkIn: String(bookingData.checkIn ?? ""),
            checkOut: String(bookingData.checkOut ?? ""),
            checkOutTime: typeof bookingData.checkOutTime === "string" ? bookingData.checkOutTime : undefined,
            createdAt: serializeTimestampIso(bookingData.createdAt),
            confirmedAt: serializeTimestampIso(bookingData.confirmedAt),
            cancelledAt: serializeTimestampIso(bookingData.cancelledAt),
            cancelledBy: typeof bookingData.cancelledBy === "string" ? bookingData.cancelledBy : undefined,
            cancellationReason: typeof bookingData.cancellationReason === "string"
                ? bookingData.cancellationReason
                : undefined,
            checkedIn: Boolean(bookingData.checkedIn),
            checkedInAt: serializeTimestampIso(bookingData.checkedInAt),
            checkedOut: Boolean(bookingData.checkedOut),
            checkedOutAt: serializeTimestampIso(bookingData.checkedOutAt),
            completedAt: serializeTimestampIso(bookingData.completedAt),
            holdExpiresAt: serializeTimestampIso(bookingData.holdExpiresAt),
            currency: String(bookingData.currency ?? "INR"),
            totalAmount: Number(bookingData.totalAmount ?? 0),
            bookingMode: typeof bookingData.bookingMode === "string" ? bookingData.bookingMode : "instant",
            bookingSource: typeof bookingData.bookingSource === "string"
                ? bookingData.bookingSource
                : typeof bookingData.source === "string"
                    ? bookingData.source
                    : undefined,
            guestCount: bookingData.guestCount ?? null,
            adults: typeof bookingData.adults === "number" ? bookingData.adults : undefined,
            children: typeof bookingData.children === "number" ? bookingData.children : undefined,
            infants: typeof bookingData.infants === "number" ? bookingData.infants : undefined,
            childAges: Array.isArray(bookingData.childAges) ? bookingData.childAges : undefined,
            guestBreakdown: bookingData.guestBreakdown && typeof bookingData.guestBreakdown === "object"
                ? bookingData.guestBreakdown
                : undefined,
            guestDetails: {
                fullName: String(bookingGuest.fullName || guestData.displayName || "").trim() || undefined,
                email: String(bookingGuest.email || guestData.email || "").trim() || undefined,
                phone: String(bookingGuest.phone || guestData.mobileNumber || guestData.phoneNumber || "").trim() || undefined,
                billingAddress: String(bookingGuest.billingAddress ||
                    bookingData.billingAddress ||
                    guestData.billingAddress ||
                    "").trim() || undefined,
            },
            propertyId,
            propertyName: typeof bookingData.propertyName === "string"
                ? bookingData.propertyName
                : String(propData.title || propData.name || "").trim() || undefined,
            unitId: typeof bookingData.unitId === "string" ? bookingData.unitId : undefined,
            unitTypeId: typeof bookingData.unitTypeId === "string" ? bookingData.unitTypeId : undefined,
            unitName: typeof bookingData.unitName === "string" ? bookingData.unitName : undefined,
            quantity: typeof bookingData.quantity === "number" ? bookingData.quantity : undefined,
            unitSelections: Array.isArray(bookingData.unitSelections)
                ? bookingData.unitSelections
                : undefined,
            quote: bookingData.quote ?? undefined,
            selectedAddOns: Array.isArray(bookingData.selectedAddOns)
                ? bookingData.selectedAddOns
                : undefined,
            addOnsTotal: typeof bookingData.addOnsTotal === "number" ? bookingData.addOnsTotal : undefined,
            couponCode: typeof bookingData.couponCode === "string" ? bookingData.couponCode : undefined,
            cancellationPolicySnapshot: bookingData.cancellationPolicySnapshot &&
                typeof bookingData.cancellationPolicySnapshot === "object"
                ? bookingData.cancellationPolicySnapshot
                : undefined,
            cancellationFee: typeof bookingData.cancellationFee === "number" ? bookingData.cancellationFee : undefined,
            refundAmount: typeof bookingData.refundAmount === "number" ? bookingData.refundAmount : undefined,
            estimatedArrivalTime: typeof bookingData.estimatedArrivalTime === "string"
                ? bookingData.estimatedArrivalTime
                : undefined,
            specialRequests: typeof bookingData.specialRequests === "string" ? bookingData.specialRequests : undefined,
            transportDetails: bookingData.transportDetails && typeof bookingData.transportDetails === "object"
                ? bookingData.transportDetails
                : undefined,
            razorpayOrderId: typeof bookingData.razorpayOrderId === "string" ? bookingData.razorpayOrderId : undefined,
            razorpayPaymentId: typeof bookingData.razorpayPaymentId === "string"
                ? bookingData.razorpayPaymentId
                : undefined,
            invoiceNumber: typeof bookingData.invoiceNumber === "string" ? bookingData.invoiceNumber : undefined,
            invoiceIssuedAt: serializeTimestampIso(bookingData.invoiceIssuedAt),
        },
        property: propSnap?.exists
            ? {
                id: propSnap.id,
                slug: typeof propData.slug === "string" ? propData.slug : undefined,
                propertyRecordId: typeof propData.propertyRecordId === "string" ? propData.propertyRecordId : undefined,
                title: typeof propData.title === "string" ? propData.title : undefined,
                name: typeof propData.name === "string" ? propData.name : undefined,
                propertyType: typeof propData.propertyType === "string"
                    ? propData.propertyType
                    : typeof propData.type === "string"
                        ? propData.type
                        : typeof propData.category === "string"
                            ? propData.category
                            : undefined,
                address: typeof propData.address === "string" ? propData.address : undefined,
                addressDetails: propData.addressDetails && typeof propData.addressDetails === "object"
                    ? propData.addressDetails
                    : undefined,
                city: typeof propData.city === "string" ? propData.city : undefined,
                state: typeof propData.state === "string" ? propData.state : undefined,
                postcode: typeof propData.postcode === "string"
                    ? propData.postcode
                    : typeof propData.postalCode === "string"
                        ? propData.postalCode
                        : undefined,
                country: typeof propData.country === "string" ? propData.country : undefined,
                location: typeof propData.location === "string" ? propData.location : undefined,
                publicLocation: typeof propData.publicLocation === "string" ? propData.publicLocation : undefined,
                checkIn: typeof propData.checkIn === "string" ? propData.checkIn : undefined,
                checkOut: typeof propData.checkOut === "string" ? propData.checkOut : undefined,
                checkInInstructions: typeof propData.checkInInstructions === "string"
                    ? propData.checkInInstructions
                    : undefined,
                checkOutInstructions: typeof propData.checkOutInstructions === "string"
                    ? propData.checkOutInstructions
                    : undefined,
                houseRules: Array.isArray(propData.houseRules)
                    ? propData.houseRules
                    : typeof propData.houseRules === "string"
                        ? propData.houseRules
                        : undefined,
                amenities: Array.isArray(propData.amenities) ? propData.amenities : undefined,
                images: Array.isArray(propData.images) ? propData.images : undefined,
                latitude: Number.isFinite(parsedLat) &&
                    propData.latitude !== null &&
                    propData.latitude !== undefined
                    ? parsedLat
                    : undefined,
                longitude: Number.isFinite(parsedLng) &&
                    propData.longitude !== null &&
                    propData.longitude !== undefined
                    ? parsedLng
                    : undefined,
                googleMapsLink: typeof propData.googleMapsLink === "string" ? propData.googleMapsLink : undefined,
                cancellationPolicy: typeof propData.cancellationPolicy === "string"
                    ? propData.cancellationPolicy
                    : undefined,
            }
            : null,
        contact: { propertyPhone, propertyEmail },
        payment: paymentData
            ? {
                status: typeof paymentData.status === "string" ? paymentData.status : undefined,
                method: typeof paymentData.method === "string" ? paymentData.method : undefined,
                provider: "Razorpay",
                amount: typeof paymentData.amount === "number" ? paymentData.amount : undefined,
                amountRupees: typeof paymentData.amountRupees === "number" ? paymentData.amountRupees : undefined,
                currency: typeof paymentData.currency === "string" ? paymentData.currency : "INR",
                razorpayOrderId: typeof paymentData.razorpayOrderId === "string"
                    ? paymentData.razorpayOrderId
                    : undefined,
                razorpayPaymentId: typeof paymentData.razorpayPaymentId === "string"
                    ? paymentData.razorpayPaymentId
                    : typeof paymentData.paymentId === "string"
                        ? paymentData.paymentId
                        : undefined,
                refundId: typeof paymentData.refundId === "string" ? paymentData.refundId : undefined,
                createdAt: serializeTimestampIso(paymentData.createdAt),
                updatedAt: serializeTimestampIso(paymentData.updatedAt),
            }
            : null,
        refund: refundData
            ? {
                status: typeof refundData.status === "string" ? refundData.status : undefined,
                amountPaise: typeof refundData.amount === "number" ? refundData.amount : undefined,
                refundId: typeof refundData.refundId === "string" ? refundData.refundId : undefined,
                providerStatus: typeof refundData.providerStatus === "string" ? refundData.providerStatus : undefined,
                requiresReconciliation: Boolean(refundData.requiresReconciliation),
                createdAt: serializeTimestampIso(refundData.createdAt),
                updatedAt: serializeTimestampIso(refundData.updatedAt),
            }
            : null,
        events: rawEvents,
    };
}
exports.individualBooking = (0, https_1.onCall)({
    region: "asia-south1",
    secrets: [...paymentSecrets_js_1.paymentSecrets, ...secrets_js_1.allNotificationSecrets],
    minInstances: process.env.GCLOUD_PROJECT === "stayco-37344" ? 1 : 0,
    memory: "512MiB",
    timeoutSeconds: 30,
}, async (request) => {
    let command;
    try {
        command = zod_1.z
            .object({
            action: zod_1.z.enum([
                "list",
                "search",
                "availability",
                "create",
                "startPayment",
                "cancelPreview",
                "cancel",
                "bookingContact",
                "getInvoice",
                "getBookingDetails",
            ]),
            input: zod_1.z.unknown(),
        })
            .strict()
            .parse(request.data);
        if (!request.auth && !["list", "search"].includes(command.action))
            throw new https_1.HttpsError("unauthenticated", "Sign in to book a unit.");
        const tokenClaims = request.auth?.token;
        const tokenRole = tokenClaims?.role ?? tokenClaims?.customClaims?.role;
        const actor = request.auth
            ? { uid: request.auth.uid, role: String(tokenRole ?? "guest") }
            : { uid: "public-availability", role: "guest" };
        const service = unitBookingService(actor);
        if (command.action === "search") {
            const input = zod_1.z
                .object({
                propertyIds: zod_1.z.array(validation_js_1.documentIdSchema).min(1).max(30),
                checkIn: zod_1.z.string(),
                checkOut: zod_1.z.string(),
                guests: zod_1.z.number().int().positive(),
                minBathrooms: zod_1.z.number().int().positive().nullable().optional(),
                minBedrooms: zod_1.z.number().int().positive().nullable().optional(),
                minPrice: zod_1.z.number().nonnegative().nullable().optional(),
                maxPrice: zod_1.z.number().nonnegative().nullable().optional(),
            })
                .strict()
                .parse(command.input);
            validation_js_1.dateRangeSchema.parse(input);
            const propertyIds = [...new Set(input.propertyIds)];
            const searchCacheKey = [
                propertyIds.slice().sort().join(","),
                input.checkIn,
                input.checkOut,
                input.guests,
                input.minBathrooms ?? "",
                input.minBedrooms ?? "",
                input.minPrice ?? "",
                input.maxPrice ?? "",
            ].join(":");
            const cachedSearch = availabilitySearchCache.get(searchCacheKey);
            if (cachedSearch && cachedSearch.expiresAt > Date.now())
                return cachedSearch.data;
            const eligibleProperties = new Set((await Promise.all(propertyIds.map(async (propertyId) => {
                const property = await getCachedProperty(propertyId);
                return (property.individualUnitBookingEnabled === true ||
                    property.inventoryVersion === 2) &&
                    property.status === "published" &&
                    property.approvalStatus === "approved"
                    ? String(property._resolvedId || propertyId)
                    : null;
            }))).filter((id) => Boolean(id)));
            if (!eligibleProperties.size) {
                const data = { propertyIds: [] };
                availabilitySearchCache.set(searchCacheKey, { data, expiresAt: Date.now() + 2000 });
                return data;
            }
            const units = await (0, firestore_1.getFirestore)()
                .collection("propertyUnits")
                .where("propertyId", "in", [...eligibleProperties])
                .limit(500)
                .get();
            const candidates = units.docs.filter((unit) => unit.get("status") === "available");
            const selections = candidates.map((unit) => ({
                propertyId: String(unit.get("propertyId")),
                checkIn: input.checkIn,
                checkOut: input.checkOut,
                guests: input.guests,
                unitId: unit.id,
                unitTypeId: String(unit.get("unitTypeId")),
            }));
            const { flags, documents } = await service.availabilityResolution(selections);
            const availablePropertyIds = new Set();
            flags.forEach((available, index) => {
                if (!available)
                    return;
                const sel = selections[index];
                const propData = documents.get(`properties/${sel.propertyId}`)?.data() ?? {};
                const typeData = documents.get(`unitTypes/${sel.unitTypeId}`)?.data() ?? {};
                const unitData = documents.get(`propertyUnits/${sel.unitId}`)?.data() ?? {};
                // Enforce unit-level bathroom filter against the actual available bookable unit
                if (typeof input.minBathrooms === "number" && input.minBathrooms > 0) {
                    const unitBathrooms = Number(unitData.bathrooms ?? typeData.bathrooms ?? propData.bathrooms ?? 0);
                    if (!Number.isFinite(unitBathrooms) || unitBathrooms < input.minBathrooms)
                        return;
                }
                // Enforce unit-level bedroom filter against the actual available bookable unit
                if (typeof input.minBedrooms === "number" && input.minBedrooms > 0) {
                    const unitBedrooms = Number(unitData.bedrooms ?? typeData.bedrooms ?? propData.bedrooms ?? 0);
                    if (!Number.isFinite(unitBedrooms) || unitBedrooms < input.minBedrooms)
                        return;
                }
                // Enforce price filter against the actual available bookable unit's nightly rate
                if ((typeof input.minPrice === "number" && input.minPrice > 0) ||
                    (typeof input.maxPrice === "number" && input.maxPrice > 0)) {
                    const baseUnitPrice = Number(unitData.priceOverride ??
                        unitData.pricePerNight ??
                        typeData.pricePerNight ??
                        propData.basePrice ??
                        0);
                    if (typeof input.minPrice === "number" && baseUnitPrice < input.minPrice)
                        return;
                    if (typeof input.maxPrice === "number" && baseUnitPrice > input.maxPrice)
                        return;
                }
                availablePropertyIds.add(sel.propertyId);
            });
            const data = { propertyIds: [...availablePropertyIds] };
            availabilitySearchCache.set(searchCacheKey, { data, expiresAt: Date.now() + 2000 });
            return data;
        }
        if (command.action === "availability")
            return await service.availability(command.input);
        if (command.action === "create") {
            const startedAt = Date.now();
            let timings;
            try {
                const result = await service.createWithPayment(command.input, (measured) => {
                    timings = measured;
                });
                // Invalidate in-memory availability caches immediately when inventory is held
                availabilitySearchCache.clear();
                availabilityListCache.clear();
                (0, logger_1.info)("individualBooking.hold", {
                    durationMs: Date.now() - startedAt,
                    ...(timings ?? {}),
                    success: true,
                });
                return {
                    ...result,
                    ...(result.orderId
                        ? {
                            keyId: (process.env.RAZORPAY_KEY_ID ?? "").trim(),
                        }
                        : {}),
                };
            }
            catch (error) {
                (0, logger_1.info)("individualBooking.hold", {
                    durationMs: Date.now() - startedAt,
                    ...(timings ?? {}),
                    success: false,
                    errorCode: error instanceof https_1.HttpsError ? error.code : "internal",
                });
                throw error;
            }
        }
        if (command.action === "list") {
            const input = zod_1.z
                .object({
                propertyId: validation_js_1.documentIdSchema,
                checkIn: zod_1.z.string(),
                checkOut: zod_1.z.string(),
                guests: zod_1.z.number().int().positive(),
            })
                .strict()
                .parse(command.input);
            validation_js_1.dateRangeSchema.parse(input);
            const cacheKey = [input.propertyId, input.checkIn, input.checkOut, input.guests].join(":");
            const cached = availabilityListCache.get(cacheKey);
            if (cached && cached.expiresAt > Date.now())
                return cached.data;
            const db = (0, firestore_1.getFirestore)();
            const property = await getCachedProperty(input.propertyId);
            const resolvedPropertyId = String(property._resolvedId || input.propertyId);
            if ((property.individualUnitBookingEnabled !== true && property.inventoryVersion !== 2) ||
                property.status !== "published" ||
                property.approvalStatus !== "approved")
                throw new https_1.HttpsError("failed-precondition", "Individual booking is not enabled.");
            const units = await db
                .collection("propertyUnits")
                .where("propertyId", "==", resolvedPropertyId)
                .limit(100)
                .get();
            const candidates = units.docs.filter((unit) => unit.get("status") === "available");
            const startedAt = Date.now();
            const selections = candidates.map((unit) => ({
                ...input,
                propertyId: resolvedPropertyId,
                unitId: unit.id,
                unitTypeId: String(unit.get("unitTypeId")),
            }));
            const { flags, documents } = await service.availabilityResolution(selections);
            const eligible = selections.filter((_, index) => flags[index]);
            const result = await service.availabilityBatch(eligible, documents);
            (0, logger_1.info)("individualBooking.availability", {
                durationMs: Date.now() - startedAt,
                candidateUnits: candidates.length,
                returnedUnits: result.length,
                catalogueQueries: 2,
                availabilityBatches: Math.ceil(candidates.length / 8),
            });
            const response = {
                units: result
                    .map((item, index) => {
                    if (!item || !item.available)
                        return null;
                    return {
                        ...item,
                        unitId: item.unitId || eligible[index].unitId,
                        unitTypeId: item.unitTypeId || eligible[index].unitTypeId,
                        propertyId: item.propertyId || eligible[index].propertyId,
                    };
                })
                    .filter((unit) => Boolean(unit)),
            };
            // This cache is only for fast display. The create operation still
            // performs the authoritative transactional hold and revalidation.
            availabilityListCache.set(cacheKey, {
                data: response,
                expiresAt: Date.now() + 30000,
            });
            return response;
        }
        const { bookingId } = zod_1.z.object({ bookingId: validation_js_1.documentIdSchema }).strict().parse(command.input);
        if (command.action === "startPayment")
            return {
                ...(await service.startPayment(bookingId)),
                keyId: (process.env.RAZORPAY_KEY_ID ?? "").trim(),
                mode: "instant",
            };
        if (command.action === "getInvoice") {
            return await loadAuthorizedBookingInvoice((0, firestore_1.getFirestore)(), actor, bookingId);
        }
        if (command.action === "getBookingDetails") {
            return await loadAuthorizedBookingDetails((0, firestore_1.getFirestore)(), actor, bookingId);
        }
        if (command.action === "bookingContact") {
            const db = (0, firestore_1.getFirestore)();
            const bookingSnap = await db.doc(`bookings/${bookingId}`).get();
            if (!bookingSnap.exists)
                throw new https_1.HttpsError("not-found", "Booking not found.");
            const booking = bookingSnap.data() ?? {};
            const isStaff = ["super_admin", "admin", "support", "supervisor"].includes(actor.role);
            if (booking.guestId !== actor.uid && booking.ownerId !== actor.uid && !isStaff) {
                throw new https_1.HttpsError("permission-denied", "Not authorized to view booking contact.");
            }
            const propId = typeof booking.propertyId === "string" ? booking.propertyId : "";
            const propData = propId ? ((await db.doc(`properties/${propId}`).get()).data() ?? {}) : {};
            const ownerId = typeof booking.ownerId === "string" && booking.ownerId
                ? booking.ownerId
                : typeof propData.ownerId === "string"
                    ? propData.ownerId
                    : "";
            const ownerData = ownerId ? ((await db.doc(`users/${ownerId}`).get()).data() ?? {}) : {};
            const propHost = propData.host && typeof propData.host === "object"
                ? propData.host
                : undefined;
            const propertyPhone = String(propData.contactPhone ||
                propData.phone ||
                propData.hostPhone ||
                propHost?.phone ||
                propData.mobile ||
                propData.mobileNumber ||
                ownerData.mobileNumber ||
                ownerData.phoneNumber ||
                ownerData.alternateMobileNumber ||
                ownerData.phone ||
                ownerData.contactPhone ||
                booking.propertyPhone ||
                booking.ownerPhone ||
                "").trim();
            const propertyEmail = String(propData.contactEmail ||
                propData.email ||
                propData.hostEmail ||
                propHost?.email ||
                ownerData.email ||
                booking.propertyEmail ||
                booking.ownerEmail ||
                "").trim();
            return { propertyPhone, propertyEmail };
        }
        return await service.cancel(bookingId, command.action === "cancelPreview");
    }
    catch (error) {
        if (error instanceof https_1.HttpsError)
            throw error;
        if (error instanceof zod_1.z.ZodError) {
            (0, logger_1.info)("individualBooking.validationError", {
                issues: error.issues,
            });
            const details = error.issues
                .map((i) => `${i.path.join(".") || "field"}: ${i.message}`)
                .join("; ");
            throw new https_1.HttpsError("invalid-argument", `Check the unit booking details and property configuration: ${details}`);
        }
        throw new https_1.HttpsError("internal", "The booking operation could not be completed. Retry with the same request.");
    }
});
exports.processIndividualRefunds = (0, scheduler_1.onSchedule)({ region: "asia-south1", schedule: "every 5 minutes", secrets: paymentSecrets_js_1.paymentSecrets }, async () => {
    const db = (0, firestore_1.getFirestore)();
    const health = db.doc("systemJobHealth/processIndividualRefunds");
    await health.set({ lastStartedAt: new Date().toISOString(), status: "running" }, { merge: true });
    try {
        const refunds = await db
            .collection("unitRefunds")
            .where("status", "in", ["pending", "submitted"])
            .limit(50)
            .get();
        if (refunds.size >= 40) {
            (0, logger_1.warn)("High pending unitRefunds backlog detected", {
                alertType: "unit_refunds_high_backlog",
                pendingCount: refunds.size,
            });
        }
        for (const refund of refunds.docs)
            await unitBookingWorker().processRefund(refund.id);
        await health.set({
            lastCompletedAt: new Date().toISOString(),
            status: "completed",
            processedCount: refunds.size,
        }, { merge: true });
    }
    catch (err) {
        await health
            .set({ status: "failed", lastError: err instanceof Error ? err.message : String(err) }, { merge: true })
            .catch(() => undefined);
        throw err;
    }
});
