import { onSchedule } from "firebase-functions/scheduler";
import { onCall, HttpsError } from "firebase-functions/https";
import { getFirestore } from "firebase-admin/firestore";
import { allNotificationSecrets } from "./secrets.js";
import { deliverAllPendingNotifications } from "./notificationService.js";
import { sendBookingWhatsApp } from "./whatsappProvider.js";
import { sendBookingEmail } from "./emailProvider.js";
import type { BookingNotificationContext, NotificationRecipient } from "./types.js";

const region = "asia-south1";

export * from "./types.js";
export * from "./secrets.js";
export * from "./templates.js";
export * from "./emailProvider.js";
export * from "./whatsappProvider.js";
export * from "./smsProvider.js";
export * from "./notificationService.js";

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
    await deliverAllPendingNotifications(db);
  },
);

/** Callable test function to send a test WhatsApp message via live AiSensy */
export const sendTestWhatsAppNotification = onCall(
  {
    region,
    secrets: allNotificationSecrets,
  },
  async (request) => {
    const phone = String(request.data?.phone || "").trim();
    if (!phone) {
      throw new HttpsError("invalid-argument", "Phone number is required");
    }
    const recipient: NotificationRecipient = {
      role: "guest",
      name: String(request.data?.name || "Test Guest"),
      phone,
    };
    const context: BookingNotificationContext = {
      bookingId: "test_b_001",
      bookingReference: "STAY-TEST-001",
      propertyName: "Vruksha Vihaar Nature Stay",
      unitName: "1 BHK Cottage",
      checkIn: "2026-12-01",
      checkOut: "2026-12-03",
      guestCount: 2,
      totalAmountRupees: 5000,
      paymentStatus: "paid",
      bookingDetailsUrl: "https://stayo-staging.web.app",
      supportEmail: "support@staycationinfra.com",
    };
    return await sendBookingWhatsApp(recipient, context, "booking_confirmed");
  },
);

/** Callable test function to send a test Booking Confirmation Email via Brevo */
export const sendTestEmailNotification = onCall(
  {
    region,
    secrets: allNotificationSecrets,
  },
  async (request) => {
    const email = String(request.data?.email || "").trim();
    if (!email) {
      throw new HttpsError("invalid-argument", "Email address is required");
    }
    const recipient: NotificationRecipient = {
      role: "guest",
      name: String(request.data?.name || "Test Guest"),
      email,
    };
    const context: BookingNotificationContext = {
      bookingId: "test_b_001",
      bookingReference: "STAY-TEST-001",
      propertyName: "Vruksha Vihaar Nature Stay",
      unitName: "1 BHK Cottage",
      checkIn: "2026-12-01",
      checkOut: "2026-12-03",
      guestCount: 2,
      totalAmountRupees: 5000,
      paymentStatus: "paid",
      bookingDetailsUrl: "https://stayo-staging.web.app",
      supportEmail: "support@staycationinfra.com",
    };
    return await sendBookingEmail(recipient, context, "booking_confirmed");
  },
);

