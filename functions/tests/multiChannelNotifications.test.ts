import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Firestore } from "firebase-admin/firestore";
import { memoryFirestore } from "./memoryFirestore";
import {
  enqueueBookingNotifications,
  generateNotificationRecordId,
  processNotificationRecord,
  deliverAllPendingNotifications,
} from "../src/notifications/notificationService";
import {
  buildBookingEmailContent,
  buildBookingWhatsAppMessage,
  buildBookingSmsMessage,
} from "../src/notifications/templates";
import { normalizePhoneNumber } from "../src/notifications/whatsappProvider";
import { sendBookingEmail } from "../src/notifications/emailProvider";
import { sendBookingWhatsApp } from "../src/notifications/whatsappProvider";
import { sendBookingSms } from "../src/notifications/smsProvider";
import type { BookingNotificationContext, NotificationRecipient } from "../src/notifications/types";

describe("StayCo Multi-Channel Booking Notifications", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  let db: Firestore;

  const sampleContext: BookingNotificationContext = {
    bookingId: "b_123",
    bookingReference: "STAY-2030-ABC",
    propertyName: "Vruksha Vihaar Nature Stay",
    propertyLocation: "Ananthagiri Hills, Vikarabad",
    unitName: "1 BHK Cottage",
    checkIn: "2030-01-10",
    checkOut: "2030-01-12",
    guestCount: 2,
    totalAmountRupees: 6480,
    paymentStatus: "paid",
    paymentReference: "pay_test_987654",
    bookingDetailsUrl: "https://stayo-staging.web.app/booking/b_123",
    supportEmail: "support@staycationinfra.com",
    supportPhone: "+91 98765 43210",
  };

  const sampleGuest: NotificationRecipient = {
    uid: "guest_1",
    role: "guest",
    name: "Venugopal Pattipaka",
    email: "venugopal@example.com",
    phone: "+919876543210",
    whatsappOptIn: true,
  };

  beforeEach(async () => {
    vi.stubEnv("APP_BASE_URL", "https://stayo-staging.web.app");
    vi.stubEnv("GCLOUD_PROJECT", "stayo-staging");
    db = memoryFirestore() as unknown as Firestore;

    await db.doc("properties/prop_1").set({
      name: "Vruksha Vihaar Nature Stay",
      city: "Vikarabad",
      ownerId: "host_1",
    });
    await db.doc("users/guest_1").set({
      displayName: "Venugopal Pattipaka",
      email: "venugopal@example.com",
      phoneNumber: "+919876543210",
    });
    await db.doc("users/host_1").set({
      displayName: "StayCo Host",
      email: "host@example.com",
      phoneNumber: "+919123456780",
    });
    await db.doc("bookings/b_123").set({
      inventoryVersion: 2,
      status: "confirmed",
      paymentStatus: "paid",
      guestId: "guest_1",
      ownerId: "host_1",
      propertyId: "prop_1",
      bookingReference: "STAY-2030-ABC",
      unitName: "1 BHK Cottage",
      checkIn: "2030-01-10",
      checkOut: "2030-01-12",
      guestCount: 2,
      totalAmount: 6480,
      razorpayPaymentId: "pay_test_987654",
      guestDetails: {
        fullName: "Venugopal Pattipaka",
        email: "venugopal@example.com",
        phone: "9876543210",
      },
    });
  });

  describe("Phase 1 & 2: Authoritative Confirmation Enqueueing & Idempotency", () => {
    it("enqueues Email, WhatsApp, and SMS for confirmed & paid bookings", async () => {
      const queuedIds = await enqueueBookingNotifications(db, "b_123", "evt_1", false);
      expect(queuedIds.length).toBe(4); // Guest Email, Guest WhatsApp, Guest SMS, Host Email

      const outbox = await db.collection("notificationOutbox").get();
      expect(outbox.size).toBe(4);

      const channels = outbox.docs.map((d) => d.get("channel"));
      expect(channels).toContain("email");
      expect(channels).toContain("whatsapp");
      expect(channels).toContain("sms");

      const guestEmailDoc = outbox.docs.find((d) => d.get("channel") === "email" && d.data()?.recipient?.role === "guest");
      expect(guestEmailDoc?.data()).toMatchObject({
        bookingId: "b_123",
        status: "PENDING",
        attemptCount: 0,
        context: {
          bookingReference: "STAY-2030-ABC",
          propertyName: "Vruksha Vihaar Nature Stay",
          totalAmountRupees: 6480,
          paymentStatus: "paid",
        },
      });
    });

    it("is strictly idempotent: duplicate triggers never create duplicate outbox records", async () => {
      await enqueueBookingNotifications(db, "b_123", "evt_1", false);
      await enqueueBookingNotifications(db, "b_123", "evt_2", false); // e.g. webhook after frontend callback
      await enqueueBookingNotifications(db, "b_123", "evt_3", false);

      const outbox = await db.collection("notificationOutbox").get();
      expect(outbox.size).toBe(4); // Still exactly 4, no duplicates
    });

    it("ignores bookings that are not confirmed and paid", async () => {
      await db.doc("bookings/b_pending").set({
        status: "payment_pending",
        paymentStatus: "pending",
        guestId: "guest_1",
      });
      const pendingResult = await enqueueBookingNotifications(db, "b_pending", "evt_p", false);
      expect(pendingResult).toEqual([]);

      await db.doc("bookings/b_cancelled").set({
        status: "cancelled",
        paymentStatus: "paid",
        guestId: "guest_1",
      });
      const cancelledResult = await enqueueBookingNotifications(db, "b_cancelled", "evt_c", false);
      expect(cancelledResult).toEqual([]);

      const outbox = await db.collection("notificationOutbox").get();
      expect(outbox.size).toBe(0);
    });
  });

  describe("Phase 3: Email Confirmation Template & Dispatch", () => {
    it("generates responsive HTML with StayCo branding, details, and text alternative", () => {
      const email = buildBookingEmailContent(sampleGuest, sampleContext);
      expect(email.subject).toContain("STAY-2030-ABC");
      expect(email.subject).toContain("Vruksha Vihaar Nature Stay");

      // HTML template verification
      expect(email.htmlContent).toContain("StayCo");
      expect(email.htmlContent).toContain("Creating Memories");
      expect(email.htmlContent).toContain("CONFIRMED");
      expect(email.htmlContent).toContain("Venugopal Pattipaka");
      expect(email.htmlContent).toContain("Vruksha Vihaar Nature Stay");
      expect(email.htmlContent).toContain("2030-01-10");
      expect(email.htmlContent).toContain("2030-01-12");
      expect(email.htmlContent).toContain("₹6,480");
      expect(email.htmlContent).toContain("pay_test_987654");
      expect(email.htmlContent).toContain("https://stayo-staging.web.app/booking/b_123");
      expect(email.htmlContent).toContain("support@staycationinfra.com");

      // Plain-text alternative verification
      expect(email.textContent).toContain("BOOKING DETAILS:");
      expect(email.textContent).toContain("Booking Reference: STAY-2030-ABC");
      expect(email.textContent).toContain("Check-in: 2030-01-10");
    });

    it("isolates staging environment gracefully without failing", async () => {
      const result = await sendBookingEmail(sampleGuest, sampleContext);
      expect(result.status).toBe("ACCEPTED");
      expect(result.provider).toBe("brevo_mock_environment_safety");
    });

    it("fails cleanly if recipient email is missing", async () => {
      const invalidGuest: NotificationRecipient = { ...sampleGuest, email: "" };
      const result = await sendBookingEmail(invalidGuest, sampleContext);
      expect(result.status).toBe("FAILED");
      expect(result.errorReason).toContain("no valid email");
    });
  });

  describe("Phase 4: WhatsApp Confirmation & Phone Normalization", () => {
    it("normalizes 10-digit Indian numbers to E.164 (+91...)", () => {
      expect(normalizePhoneNumber("9876543210")).toBe("+919876543210");
      expect(normalizePhoneNumber("+91 98765 43210")).toBe("+919876543210");
      expect(normalizePhoneNumber("919876543210")).toBe("+919876543210");
      expect(normalizePhoneNumber("")).toBeNull();
      expect(normalizePhoneNumber("123")).toBeNull();
    });

    it("builds formatted WhatsApp message with booking details and emojis", () => {
      const waText = buildBookingWhatsAppMessage(sampleGuest, sampleContext);
      expect(waText).toContain("*StayCo - Booking Confirmation*");
      expect(waText).toContain("STAY-2030-ABC");
      expect(waText).toContain("*Vruksha Vihaar Nature Stay*");
      expect(waText).toContain("Check-in:* 2030-01-10");
      expect(waText).toContain("Check-out:* 2030-01-12");
      expect(waText).toContain("₹6,480");
      expect(waText).toContain("https://stayo-staging.web.app/booking/b_123");
      expect(waText).toContain("support@staycationinfra.com");
    });

    it("respects explicit WhatsApp opt-out", async () => {
      const optedOut: NotificationRecipient = { ...sampleGuest, whatsappOptIn: false };
      const result = await sendBookingWhatsApp(optedOut, sampleContext);
      expect(result.status).toBe("FAILED");
      expect(result.errorReason).toContain("opted out");
    });

    it("marks NOT VERIFIED / FAILED when provider credentials are not configured", async () => {
      const result = await sendBookingWhatsApp(sampleGuest, sampleContext);
      expect(result.status).toBe("FAILED");
      expect(result.errorReason).toContain("WHATSAPP_ACCESS_TOKEN");
    });
  });

  describe("Phase 5: SMS Confirmation & Concise Template", () => {
    it("builds concise, DLT-compliant SMS message", () => {
      const sms = buildBookingSmsMessage(sampleContext);
      expect(sms).toBe(
        "StayCo: Your booking is confirmed. Booking ID: STAY-2030-ABC. Property: Vruksha Vihaar Nature Stay. Check-in: 2030-01-10. Check-out: 2030-01-12. View details: https://stayo-staging.web.app/booking/b_123",
      );
    });

    it("marks NOT VERIFIED / FAILED when SMS credentials are not configured", async () => {
      const result = await sendBookingSms(sampleGuest, sampleContext);
      expect(result.status).toBe("FAILED");
      expect(result.errorReason).toContain("SMS provider credentials not configured");
    });
  });

  describe("Phase 6, 7 & 8: Dispatcher, Channel Isolation & Status Tracking", () => {
    it("processes outbox record and updates status independently", async () => {
      await enqueueBookingNotifications(db, "b_123", "evt_1", false);
      const guestEmailId = generateNotificationRecordId("email", "b_123", "booking_confirmed", "guest");
      const guestSmsId = generateNotificationRecordId("sms", "b_123", "booking_confirmed", "guest");

      // Dispatch Email
      const emailResult = await processNotificationRecord(db, guestEmailId);
      expect(emailResult?.status).toBe("ACCEPTED");

      const emailDoc = await db.doc(`notificationOutbox/${guestEmailId}`).get();
      expect(emailDoc.get("status")).toBe("ACCEPTED");
      expect(emailDoc.get("attemptCount")).toBe(1);

      // Dispatch SMS (without credentials configured)
      const smsResult = await processNotificationRecord(db, guestSmsId);
      expect(smsResult?.status).toBe("FAILED");

      const smsDoc = await db.doc(`notificationOutbox/${guestSmsId}`).get();
      expect(smsDoc.get("status")).toBe("FAILED");

      // Verify channel isolation: Email status remains ACCEPTED despite SMS being FAILED
      const emailDocAfter = await db.doc(`notificationOutbox/${guestEmailId}`).get();
      expect(emailDocAfter.get("status")).toBe("ACCEPTED");
    });

    it("delivers pending notifications via batch runner without blocking", async () => {
      await enqueueBookingNotifications(db, "b_123", "evt_1", false);
      const summary = await deliverAllPendingNotifications(db);
      expect(summary.processed).toBe(4);
    });
  });
});
