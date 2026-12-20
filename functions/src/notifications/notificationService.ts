import { createHash } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { getFunctions } from "firebase-admin/functions";
import { FieldValue, type Firestore, type Transaction } from "firebase-admin/firestore";
import { info, warn } from "firebase-functions/logger";
import { appSite, emailSite } from "../environmentSafety.js";
import { sendBookingEmail } from "./emailProvider.js";
import { sendBookingWhatsApp } from "./whatsappProvider.js";
import { sendBookingSms } from "./smsProvider.js";
import type {
  BookingNotificationContext,
  NotificationChannel,
  NotificationOutboxRecord,
  NotificationRecipient,
  ProviderDispatchResult,
  RecipientRole,
} from "./types.js";

export function generateNotificationRecordId(
  channel: NotificationChannel,
  bookingId: string,
  eventType: string,
  role: RecipientRole,
): string {
  return createHash("sha256").update(`${channel}:${bookingId}:${eventType}:${role}`).digest("hex");
}

export async function enqueueBookingNotifications(
  db: Firestore,
  bookingId: string,
  eventId: string,
  autoDispatch = true,
  eventType:
    | "booking_confirmed"
    | "booking_cancelled"
    | "booking_pending"
    | "payment_failed" = "booking_confirmed",
): Promise<string[]> {
  const bookingSnap = await db.doc(`bookings/${bookingId}`).get();
  if (!bookingSnap.exists) {
    warn("Cannot enqueue notifications: booking not found", { bookingId });
    return [];
  }

  const booking = bookingSnap.data() ?? {};
  // STRICT RULE: Authoritative state check.
  if (eventType === "booking_confirmed") {
    if (booking.status !== "confirmed" || booking.paymentStatus !== "paid") {
      info("Skipping booking confirmation notifications: booking is not confirmed & paid", {
        bookingId,
        status: booking.status,
        paymentStatus: booking.paymentStatus,
      });
      return [];
    }
  } else if (eventType === "booking_cancelled") {
    const isCancelled = [
      "cancelled",
      "refund_pending",
      "cancelled_by_guest",
      "cancelled_by_owner",
    ].includes(booking.status);
    if (!isCancelled) {
      info("Skipping booking cancellation notifications: booking is not in a cancelled state", {
        bookingId,
        status: booking.status,
      });
      return [];
    }
  } else if (eventType === "booking_pending") {
    // Pending messages are intentionally disabled to avoid sending confusing/slow notifications
    return [];
  } else if (eventType === "payment_failed") {
    const isFailed =
      ["payment_failed", "failed", "expired"].includes(booking.status) ||
      booking.paymentStatus === "failed";
    if (!isFailed) {
      info("Skipping payment failed notifications: booking is not in a failed state", {
        bookingId,
        status: booking.status,
        paymentStatus: booking.paymentStatus,
      });
      return [];
    }
  }

  let propertyName = "StayCo Property";
  let propertyLocation = "";
  let propertyContactEmail = "";
  let propertyContactPhone = "";
  let propertyOwnerId = "";
  if (booking.propertyId) {
    const propSnap = await db.doc(`properties/${booking.propertyId}`).get();
    if (propSnap.exists) {
      const propData = propSnap.data() ?? {};
      const propHost =
        propData.host && typeof propData.host === "object"
          ? (propData.host as Record<string, unknown>)
          : undefined;
      propertyName = propData.name || propData.title || propertyName;
      propertyLocation = propData.location || propData.city || propData.address || "";
      propertyContactEmail = String(
        propData.contactEmail || propData.email || propData.hostEmail || propHost?.email || "",
      ).trim();
      propertyContactPhone = String(
        propData.contactPhone ||
          propData.phone ||
          propData.hostPhone ||
          propHost?.phone ||
          propData.mobile ||
          "",
      ).trim();
      propertyOwnerId = String(propData.ownerId || propData.userId || "").trim();
    }
  }

  let guestUser: Record<string, unknown> = {};
  let guestAuthUser: { email?: string; phoneNumber?: string; displayName?: string } | null = null;
  if (booking.guestId) {
    const guestSnap = await db.doc(`users/${booking.guestId}`).get();
    if (guestSnap.exists) guestUser = guestSnap.data() ?? {};
    try {
      const authUser = await getAuth().getUser(String(booking.guestId));
      guestAuthUser = {
        email: authUser.email,
        phoneNumber: authUser.phoneNumber,
        displayName: authUser.displayName,
      };
    } catch {
      // Ignored
    }
  }

  const effectiveOwnerId = booking.ownerId || propertyOwnerId;
  let hostUser: Record<string, unknown> = {};
  let hostAuthUser: { email?: string; phoneNumber?: string; displayName?: string } | null = null;
  if (effectiveOwnerId) {
    const hostSnap = await db.doc(`users/${effectiveOwnerId}`).get();
    if (hostSnap.exists) hostUser = hostSnap.data() ?? {};
    try {
      const authUser = await getAuth().getUser(String(effectiveOwnerId));
      hostAuthUser = {
        email: authUser.email,
        phoneNumber: authUser.phoneNumber,
        displayName: authUser.displayName,
      };
    } catch {
      // Ignored
    }
  }

  const guestName = String(
    booking.guestDetails?.fullName ||
      guestUser.displayName ||
      guestAuthUser?.displayName ||
      guestUser.name ||
      "Guest",
  ).trim();
  const guestEmail = String(
    booking.guestDetails?.email || guestUser.email || guestAuthUser?.email || "",
  ).trim();
  const guestPhone = String(
    booking.guestDetails?.phone ||
      guestUser.alternateMobileNumber ||
      guestUser.mobileNumber ||
      guestAuthUser?.phoneNumber ||
      guestUser.phoneNumber ||
      guestUser.phone ||
      "",
  ).trim();

  const hostName = String(
    hostUser.displayName || hostAuthUser?.displayName || hostUser.name || "Host",
  ).trim();
  const hostEmail = String(
    hostUser.email ||
      hostAuthUser?.email ||
      propertyContactEmail ||
      booking.ownerEmail ||
      process.env.SUPER_ADMIN_EMAIL ||
      "",
  ).trim();
  const hostPhone = String(
    hostUser.alternateMobileNumber ||
      hostUser.mobileNumber ||
      hostAuthUser?.phoneNumber ||
      hostUser.phoneNumber ||
      hostUser.phone ||
      hostUser.contactPhone ||
      propertyContactPhone ||
      booking.ownerPhone ||
      "",
  ).trim();

  const supportEmail = "support@staycationinfra.com";
  const supportPhone = "+91 98765 43210";
  const resolvedPropertyPhone = hostPhone || supportPhone;
  const resolvedPropertyEmail =
    propertyContactEmail ||
    String(hostUser.email || hostAuthUser?.email || booking.ownerEmail || "").trim() ||
    supportEmail;
  const guestBookingUrl = (() => {
    try {
      return `${appSite("guest")}/booking/${encodeURIComponent(bookingId)}`;
    } catch {
      try {
        return `${emailSite()}/booking/${encodeURIComponent(bookingId)}`;
      } catch {
        return `https://stayco.app/booking/${encodeURIComponent(bookingId)}`;
      }
    }
  })();
  const hostBookingUrl = (() => {
    try {
      return `${appSite("host")}/booking/${encodeURIComponent(bookingId)}`;
    } catch {
      try {
        return `${emailSite()}/booking/${encodeURIComponent(bookingId)}`;
      } catch {
        return `https://host.stayco.app/booking/${encodeURIComponent(bookingId)}`;
      }
    }
  })();

  const context: BookingNotificationContext = {
    bookingId,
    bookingReference: String(booking.bookingReference || booking.reference || bookingId),
    propertyName,
    propertyLocation,
    propertyPhone: resolvedPropertyPhone,
    propertyEmail: resolvedPropertyEmail,
    guestName,
    guestPhone,
    guestEmail,
    unitName: String(booking.unitName || "Reserved Unit"),
    checkIn: String(booking.checkIn || ""),
    checkOut: String(booking.checkOut || ""),
    guestCount: Number(booking.guestCount ?? booking.guests) || 1,
    totalAmountRupees: Number(booking.totalAmount) || 0,
    refundAmountRupees: Number(booking.refundAmount) || 0,
    paymentStatus: String(booking.paymentStatus || ""),
    paymentReference: String(booking.razorpayPaymentId || ""),
    bookingDetailsUrl: guestBookingUrl,
    hostBookingDetailsUrl: hostBookingUrl,
    supportEmail,
    supportPhone,
  };

  const guestRecipient: NotificationRecipient = {
    uid: booking.guestId ? String(booking.guestId) : undefined,
    role: "guest",
    name: guestName,
    email: guestEmail,
    phone: guestPhone,
    whatsappOptIn: Boolean(guestPhone),
  };

  const hostRecipient: NotificationRecipient = {
    uid: booking.ownerId ? String(booking.ownerId) : undefined,
    role: "host",
    name: hostName,
    email: hostEmail,
    phone: hostPhone,
    whatsappOptIn: Boolean(hostPhone),
  };

  const tasks: Array<{
    channel: NotificationChannel;
    recipient: NotificationRecipient;
  }> =
    eventType === "booking_cancelled"
      ? [
          { channel: "email", recipient: guestRecipient },
          { channel: "whatsapp", recipient: guestRecipient },
          { channel: "email", recipient: hostRecipient },
          { channel: "whatsapp", recipient: hostRecipient },
        ]
      : eventType === "payment_failed"
        ? [
            { channel: "email", recipient: guestRecipient },
            { channel: "whatsapp", recipient: guestRecipient },
          ]
        : [
            { channel: "email", recipient: guestRecipient },
            { channel: "whatsapp", recipient: guestRecipient },
            { channel: "sms", recipient: guestRecipient },
            { channel: "email", recipient: hostRecipient },
            { channel: "whatsapp", recipient: hostRecipient },
          ];

  const queuedIds: string[] = [];

  for (const task of tasks) {
    const roleContext: BookingNotificationContext = {
      ...context,
      bookingDetailsUrl: task.recipient.role === "host" ? hostBookingUrl : guestBookingUrl,
    };
    const recordId = generateNotificationRecordId(
      task.channel,
      bookingId,
      eventType,
      task.recipient.role,
    );
    const docRef = db.doc(`notificationOutbox/${recordId}`);

    await db.runTransaction(async (tx: Transaction) => {
      const snap = await tx.get(docRef);
      if (snap.exists) {
        const existing = snap.data() as NotificationOutboxRecord;
        if (existing.status !== "FAILED") return; // Succeeded or in-progress, skip
        // If previously failed (e.g. before credentials were bound), reset to PENDING for retry
        tx.update(docRef, {
          status: "PENDING",
          attemptCount: 0,
          errorReason: null,
          context: roleContext,
          updatedAt: FieldValue.serverTimestamp(),
        });
        queuedIds.push(recordId);
        return;
      }

      const record: NotificationOutboxRecord = {
        id: recordId,
        bookingId,
        notificationEventId: eventId,
        eventType,
        channel: task.channel,
        recipient: task.recipient,
        context: roleContext,
        status: "PENDING",
        attemptCount: 0,
        maxAttempts: 3,
        nextAttemptMs: 0,
        provider:
          task.channel === "email"
            ? "brevo"
            : task.channel === "whatsapp"
              ? "aisensy"
              : "sms_gateway",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      tx.create(docRef, record);
      queuedIds.push(recordId);
    });
  }

  // Trigger non-blocking background dispatch (Cloud Tasks in deployed GCP, inline fallback in tests/emulator)
  if (autoDispatch && queuedIds.length > 0) {
    void dispatchOutboxItemsViaTaskOrInline(db, queuedIds).catch((err) => {
      warn("Async dispatch warning for queued notification items", {
        queuedIds,
        error: String(err),
      });
    });
  }

  return queuedIds;
}

export async function enqueueBookingCancellationNotifications(
  db: Firestore,
  bookingId: string,
  eventId: string,
  autoDispatch = true,
): Promise<string[]> {
  return enqueueBookingNotifications(db, bookingId, eventId, autoDispatch, "booking_cancelled");
}

export async function enqueueBookingPendingNotifications(
  _db: Firestore,
  _bookingId: string,
  _eventId: string,
  _autoDispatch = true,
): Promise<string[]> {
  // Pending notifications disabled as requested to avoid sending confusing/slow notifications
  return [];
}

export async function enqueuePaymentFailedNotifications(
  db: Firestore,
  bookingId: string,
  eventId: string,
  autoDispatch = true,
): Promise<string[]> {
  return enqueueBookingNotifications(db, bookingId, eventId, autoDispatch, "payment_failed");
}

export async function processNotificationRecord(
  db: Firestore,
  recordId: string,
): Promise<ProviderDispatchResult | null> {
  const docRef = db.doc(`notificationOutbox/${recordId}`);

  // Transactionally claim item
  const claimed = await db.runTransaction(async (tx: Transaction) => {
    const snap = await tx.get(docRef);
    if (!snap.exists) return null;
    const current = snap.data() as NotificationOutboxRecord;

    const isPending = current.status === "PENDING";
    const isRetryReady = current.status === "RETRY_PENDING" && current.nextAttemptMs <= Date.now();

    if (!isPending && !isRetryReady) return null;

    tx.update(docRef, {
      status: "PROCESSING",
      attemptCount: current.attemptCount + 1,
      lastAttemptAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return current;
  });

  if (!claimed) return null;

  let result: ProviderDispatchResult;
  try {
    switch (claimed.channel) {
      case "email":
        result = await sendBookingEmail(claimed.recipient, claimed.context, claimed.eventType);
        break;
      case "whatsapp":
        result = await sendBookingWhatsApp(claimed.recipient, claimed.context, claimed.eventType);
        break;
      case "sms":
        result = await sendBookingSms(claimed.recipient, claimed.context, claimed.eventType);
        break;
      default:
        result = {
          status: "FAILED",
          provider: "unknown",
          errorReason: `Unsupported channel: ${String(claimed.channel)}`,
          retryable: false,
        };
    }
  } catch (err) {
    result = {
      status: "RETRY_PENDING",
      provider: claimed.provider,
      errorReason: err instanceof Error ? err.message : "Unhandled notification error",
      retryable: true,
    };
  }

  const newAttemptCount = claimed.attemptCount + 1;
  const isFinalAttempt = newAttemptCount >= claimed.maxAttempts;

  if (result.status === "ACCEPTED" || result.status === "SENT" || result.status === "DELIVERED") {
    await docRef.update({
      status: result.status,
      provider: result.provider,
      providerMessageId: result.providerMessageId || null,
      errorReason: null,
      deliveredAt: result.status === "DELIVERED" ? FieldValue.serverTimestamp() : null,
      updatedAt: FieldValue.serverTimestamp(),
    });
  } else if (result.status === "RETRY_PENDING" && !isFinalAttempt && result.retryable !== false) {
    const delayMs = 60000 * Math.pow(2, newAttemptCount);
    await docRef.update({
      status: "RETRY_PENDING",
      nextAttemptMs: Date.now() + delayMs,
      provider: result.provider,
      errorReason: result.errorReason || "Temporary error awaiting retry",
      updatedAt: FieldValue.serverTimestamp(),
    });
  } else {
    await docRef.update({
      status: "FAILED",
      provider: result.provider,
      errorReason: result.errorReason || "Dispatch failed",
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  return result;
}

export function shouldUseCloudTasksDispatch(): boolean {
  if (process.env.USE_CLOUD_TASKS === "false") return false;
  if (process.env.USE_CLOUD_TASKS === "true") return true;
  return Boolean(process.env.K_SERVICE) && process.env.FUNCTIONS_EMULATOR !== "true";
}

export async function dispatchOutboxItemsViaTaskOrInline(
  db: Firestore,
  queuedIds: string[],
): Promise<"cloud_tasks" | "inline"> {
  if (queuedIds.length === 0) return "inline";
  if (shouldUseCloudTasksDispatch()) {
    try {
      const queue = getFunctions().taskQueue(
        "locations/asia-south1/functions/deliverNotificationTask",
      );
      await queue.enqueue({ recordIds: queuedIds });
      info("Enqueued notification outbox batch to Cloud Tasks", { count: queuedIds.length });
      return "cloud_tasks";
    } catch (err) {
      warn("Cloud Tasks enqueue failed; falling back to inline outbox processing", {
        queuedIds,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  await processNotificationOutboxItems(db, queuedIds);
  return "inline";
}

// In `enqueueBookingNotifications`: trigger durable Cloud Tasks dispatch or inline fallback
export async function processNotificationOutboxItems(
  db: Firestore,
  recordIds: string[],
): Promise<void> {
  for (const id of recordIds) {
    try {
      await processNotificationRecord(db, id);
    } catch (err) {
      warn("Error processing notification outbox item", { id, error: String(err) });
    }
  }
}

export async function deliverAllPendingNotifications(
  db: Firestore,
  limit = 50,
): Promise<{ processed: number; succeeded: number; failed: number }> {
  const now = Date.now();
  const pendingSnap = await db
    .collection("notificationOutbox")
    .where("status", "==", "PENDING")
    .limit(limit)
    .get();

  const retrySnap = await db
    .collection("notificationOutbox")
    .where("status", "==", "RETRY_PENDING")
    .limit(limit)
    .get();

  const allDocs = [...pendingSnap.docs, ...retrySnap.docs];

  let processed = 0;
  let succeeded = 0;
  let failed = 0;

  for (const doc of allDocs) {
    const data = doc.data() as NotificationOutboxRecord;
    if (data.status === "RETRY_PENDING" && data.nextAttemptMs > now) {
      continue;
    }
    processed++;
    const result = await processNotificationRecord(db, doc.id);
    if (
      result &&
      (result.status === "ACCEPTED" || result.status === "SENT" || result.status === "DELIVERED")
    ) {
      succeeded++;
    } else {
      failed++;
    }
  }

  return { processed, succeeded, failed };
}
