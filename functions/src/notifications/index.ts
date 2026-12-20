import { onSchedule } from "firebase-functions/scheduler";
import { onDocumentCreated } from "firebase-functions/firestore";
import { onCall, HttpsError } from "firebase-functions/https";
import { onTaskDispatched } from "firebase-functions/v2/tasks";
import { getFirestore } from "firebase-admin/firestore";
import { warn } from "firebase-functions/logger";
import { allNotificationSecrets } from "./secrets.js";
import {
  deliverAllPendingNotifications,
  processNotificationOutboxItems,
} from "./notificationService.js";
import { dispatchMobilePushForNotification } from "./pushProvider.js";
import { sendBookingWhatsApp } from "./whatsappProvider.js";
import { sendBookingEmail } from "./emailProvider.js";
import { appSite } from "../environmentSafety.js";
import type { BookingNotificationContext, NotificationRecipient } from "./types.js";

const region = "asia-south1";

export * from "./types.js";
export * from "./secrets.js";
export * from "./templates.js";
export * from "./emailProvider.js";
export * from "./whatsappProvider.js";
export * from "./smsProvider.js";
export * from "./pushProvider.js";
export * from "./notificationService.js";

/** Dispatches FCM/APNs push notifications whenever an in-app notification document is created */
export const sendMobilePushOnNotificationCreate = onDocumentCreated(
  {
    document: "notifications/{notificationId}",
    region,
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) return;
    try {
      await dispatchMobilePushForNotification(
        getFirestore(),
        snapshot.id,
        snapshot.data() as Record<string, unknown>,
      );
    } catch (error) {
      warn("Unhandled mobile push trigger error", {
        notificationId: snapshot.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
);

/** Cloud Tasks worker processing enqueued notification outbox IDs with backoff and concurrency limits */
export const deliverNotificationTask = onTaskDispatched(
  {
    region,
    secrets: allNotificationSecrets,
    retryConfig: {
      maxAttempts: 5,
      minBackoffSeconds: 15,
      maxBackoffSeconds: 300,
    },
    rateLimits: {
      maxConcurrentDispatches: 10,
      maxDispatchesPerSecond: 20,
    },
  },
  async (req) => {
    const rawIds = Array.isArray((req.data as { recordIds?: unknown })?.recordIds)
      ? ((req.data as { recordIds: unknown[] }).recordIds as unknown[])
      : [];
    const recordIds = rawIds
      .map((id) => String(id ?? "").trim())
      .filter((id) => id.length > 0 && id.length <= 160);
    if (recordIds.length === 0) return;
    await processNotificationOutboxItems(getFirestore(), recordIds);
  },
);

/** Scheduled worker to process pending notification outbox items and retries */
export const deliverNotificationOutboxJob = onSchedule(
  {
    schedule: "every 5 minutes",
    region,
    secrets: allNotificationSecrets,
    timeoutSeconds: 300,
    maxInstances: 1,
  },
  async () => {
    const db = getFirestore();
    const health = db.doc("systemJobHealth/deliverNotificationOutboxJob");
    await health.set(
      { lastStartedAt: new Date().toISOString(), status: "running" },
      { merge: true },
    );
    try {
      const summary = await deliverAllPendingNotifications(db);
      if (summary.failed > 0) {
        warn("Notification outbox job recorded failed dispatches", {
          alertType: "notification_outbox_failures",
          processedCount: summary.processed,
          succeededCount: summary.succeeded,
          failedCount: summary.failed,
        });
      }
      await health.set(
        {
          lastCompletedAt: new Date().toISOString(),
          status: "completed",
          processedCount: summary.processed,
          succeededCount: summary.succeeded,
          failedCount: summary.failed,
        },
        { merge: true },
      );
    } catch (err) {
      await health
        .set(
          { status: "failed", lastError: err instanceof Error ? err.message : String(err) },
          { merge: true },
        )
        .catch(() => undefined);
      throw err;
    }
  },
);

/** Callable test function to send a test WhatsApp message via live AiSensy */
export const sendTestWhatsAppNotification = onCall(
  {
    region,
    secrets: allNotificationSecrets,
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication is required.");
    }
    const callerRole = String(request.auth.token?.role || "");
    if (!["super_admin", "operations_admin"].includes(callerRole)) {
      throw new HttpsError(
        "permission-denied",
        "Admin access is required to send test notifications.",
      );
    }
    const phone = String(request.data?.phone || "").trim();
    if (!phone) {
      throw new HttpsError("invalid-argument", "Phone number is required");
    }
    const eventType = String(request.data?.eventType || "booking_confirmed");
    const role = (request.data?.role === "host" ? "host" : "guest") as "host" | "guest";
    const recipient: NotificationRecipient = {
      role,
      name: String(request.data?.name || (role === "host" ? "StayCo Host" : "StayCo Guest")),
      phone,
    };
    const context: BookingNotificationContext = {
      bookingId: String(request.data?.bookingId || "test_b_001"),
      bookingReference: String(request.data?.bookingReference || "STAY-TEST-001"),
      propertyName: String(request.data?.propertyName || "Vruksha Vihaar Nature Stay"),
      unitName: String(request.data?.unitName || "1 BHK Cottage"),
      checkIn: String(request.data?.checkIn || "2026-12-01"),
      checkOut: String(request.data?.checkOut || "2026-12-03"),
      guestCount: Number(request.data?.guestCount || 2),
      totalAmountRupees: Number(request.data?.totalAmountRupees || 5000),
      refundAmountRupees: Number(request.data?.refundAmountRupees || 0),
      paymentStatus:
        eventType === "booking_confirmed"
          ? "paid"
          : eventType === "payment_failed"
            ? "failed"
            : "pending",
      bookingDetailsUrl: (() => {
        const testBookingId = String(request.data?.bookingId || "test_b_001");
        try {
          return `${appSite(role === "host" ? "host" : "guest")}/booking/${encodeURIComponent(testBookingId)}`;
        } catch {
          return `https://${role === "host" ? "host.stayco.app" : "stayco.app"}/booking/${encodeURIComponent(testBookingId)}`;
        }
      })(),
      supportEmail: "support@staycationinfra.com",
    };
    return await sendBookingWhatsApp(recipient, context, eventType);
  },
);

/** Callable test function to send a test Booking Confirmation Email via Brevo */
export const sendTestEmailNotification = onCall(
  {
    region,
    secrets: allNotificationSecrets,
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Authentication is required.");
    }
    const callerRole = String(request.auth.token?.role || "");
    if (!["super_admin", "operations_admin"].includes(callerRole)) {
      throw new HttpsError(
        "permission-denied",
        "Admin access is required to send test notifications.",
      );
    }
    const email = String(request.data?.email || "").trim();
    if (!email) {
      throw new HttpsError("invalid-argument", "Email address is required");
    }
    const eventType = String(request.data?.eventType || "booking_confirmed");
    const role = (request.data?.role === "host" ? "host" : "guest") as "host" | "guest";
    const recipient: NotificationRecipient = {
      role,
      name: String(request.data?.name || (role === "host" ? "StayCo Host" : "StayCo Guest")),
      email,
    };
    const bookingId = String(request.data?.bookingId || "test_b_001");
    const context: BookingNotificationContext = {
      bookingId,
      bookingReference: String(request.data?.bookingReference || "STAY-TEST-001"),
      propertyName: String(request.data?.propertyName || "Vruksha Vihaar Nature Stay"),
      propertyPhone: String(request.data?.propertyPhone || "+91 98765 43210"),
      propertyEmail: String(request.data?.propertyEmail || "support@staycationinfra.com"),
      guestName: String(request.data?.guestName || "Test Guest"),
      unitName: String(request.data?.unitName || "1 BHK Cottage"),
      checkIn: String(request.data?.checkIn || "2026-12-01"),
      checkOut: String(request.data?.checkOut || "2026-12-03"),
      guestCount: Number(request.data?.guestCount || 2),
      totalAmountRupees: Number(request.data?.totalAmountRupees || 5000),
      refundAmountRupees: Number(request.data?.refundAmountRupees || 0),
      paymentStatus:
        eventType === "booking_confirmed"
          ? "paid"
          : eventType === "payment_failed"
            ? "failed"
            : "pending",
      bookingDetailsUrl: (() => {
        try {
          return `${appSite(role === "host" ? "host" : "guest")}/booking/${encodeURIComponent(bookingId)}`;
        } catch {
          return `https://${role === "host" ? "host.stayco.app" : "stayco.app"}/booking/${encodeURIComponent(bookingId)}`;
        }
      })(),
      supportEmail: "support@staycationinfra.com",
      supportPhone: "+91 98765 43210",
    };
    return await sendBookingEmail(recipient, context, eventType);
  },
);
