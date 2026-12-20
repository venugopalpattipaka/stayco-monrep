import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Firestore } from "firebase-admin/firestore";
import { memoryFirestore } from "./memoryFirestore";
import {
  enqueueBookingNotifications,
  enqueueBookingCancellationNotifications,
  enqueueBookingPendingNotifications,
  enqueuePaymentFailedNotifications,
  generateNotificationRecordId,
  processNotificationRecord,
  deliverAllPendingNotifications,
} from "../src/notifications/notificationService";
import {
  buildBookingEmailContent,
  buildBookingWhatsAppMessage,
  buildBookingSmsMessage,
  buildCancellationEmailContent,
  buildCancellationWhatsAppMessage,
  buildCancellationSmsMessage,
  buildPendingEmailContent,
  buildPendingWhatsAppMessage,
  buildFailedEmailContent,
  buildFailedWhatsAppMessage,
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
      expect(queuedIds.length).toBe(5); // Guest Email, Guest WhatsApp, Guest SMS, Host Email, Host WhatsApp

      const outbox = await db.collection("notificationOutbox").get();
      expect(outbox.size).toBe(5);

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
      expect(outbox.size).toBe(5); // Still exactly 5, no duplicates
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
      expect(normalizePhoneNumber("09876543210")).toBe("+919876543210");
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
      expect(result.provider).toBe("aisensy");
      expect(result.errorReason).toContain("AISENSY_API_KEY");
    });

    it("dispatches AiSensy WhatsApp campaign when AISENSY_API_KEY is configured", async () => {
      vi.stubEnv("AISENSY_API_KEY", "test_aisensy_secret_key");
      vi.stubEnv("AISENSY_BOOKING_CONFIRMED", "BOOKING_CONFIRMED");

      let sentUrl = "";
      let sentBody = "";
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementationOnce(async (url, init) => {
        sentUrl = String(url);
        sentBody = String(init?.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: "true",
            submitted_message_id: "aisensy_msg_998877",
          }),
        } as Response;
      });

      const result = await sendBookingWhatsApp(sampleGuest, sampleContext);
      expect(result.status).toBe("ACCEPTED");
      expect(result.provider).toBe("aisensy");
      expect(result.providerMessageId).toBe("aisensy_msg_998877");

      expect(sentUrl).toBe("https://backend.aisensy.com/campaign/t1/api/v2");
      const parsed = JSON.parse(sentBody);
      expect(parsed).toMatchObject({
        apiKey: "test_aisensy_secret_key",
        campaignName: "BOOKING_CONFIRMED",
        destination: "919876543210",
        userName: "Venugopal Pattipaka",
        source: "StayCo Booking Confirmation",
        templateParams: [
          "Venugopal Pattipaka",
          "STAY-2030-ABC",
          "Vruksha Vihaar Nature Stay",
          "2030-01-10",
          "2030-01-12",
          "₹6480",
        ],
        tags: ["stayco", "booking-confirmed", "guest"],
        attributes: {
          bookingId: "b_123",
          bookingReference: "STAY-2030-ABC",
          propertyName: "Vruksha Vihaar Nature Stay",
          checkIn: "2030-01-10",
          checkOut: "2030-01-12",
          totalAmount: "6480",
          unitName: "1 BHK Cottage",
          role: "guest",
        },
      });
    });

    it("handles AiSensy rate limit / 500 error with retryable RETRY_PENDING status", async () => {
      vi.stubEnv("AISENSY_API_KEY", "test_aisensy_secret_key");

      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({
          success: false,
          error: "Internal server error from AiSensy",
        }),
      } as Response);

      const result = await sendBookingWhatsApp(sampleGuest, sampleContext);
      expect(result.status).toBe("RETRY_PENDING");
      expect(result.provider).toBe("aisensy");
      expect(result.retryable).toBe(true);
      expect(result.errorReason).toContain("AiSensy API error (500)");
    });

    it("dispatches AiSensy WhatsApp host alert when role is host", async () => {
      vi.stubEnv("AISENSY_API_KEY", "test_aisensy_secret_key");
      vi.stubEnv("AISENSY_HOST_CAMPAIGN_NAME", "host_booking_alert");

      let sentBody = "";
      vi.spyOn(globalThis, "fetch").mockImplementationOnce(async (_url, init) => {
        sentBody = String(init?.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            messageId: "aisensy_host_msg_123",
          }),
        } as Response;
      });

      const sampleHost: NotificationRecipient = {
        uid: "host_1",
        role: "host",
        name: "StayCo Host",
        phone: "+919123456780",
      };

      const result = await sendBookingWhatsApp(sampleHost, sampleContext);
      expect(result.status).toBe("ACCEPTED");
      expect(result.provider).toBe("aisensy");
      expect(result.providerMessageId).toBe("aisensy_host_msg_123");

      const parsed = JSON.parse(sentBody);
      expect(parsed.campaignName).toBe("host_booking_alert");
      expect(parsed.destination).toBe("919123456780");
      expect(parsed.tags).toContain("host");
    });

    it("falls back to Twilio WhatsApp when Twilio credentials are provided without AiSensy", async () => {
      vi.stubEnv("TWILIO_ACCOUNT_SID", "AC_test_account_sid");
      vi.stubEnv("TWILIO_AUTH_TOKEN", "test_auth_token");
      vi.stubEnv("TWILIO_FROM_NUMBER", "+14155238886");

      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          sid: "SM_twilio_wa_msg_123",
          status: "queued",
        }),
      } as Response);

      const result = await sendBookingWhatsApp(sampleGuest, sampleContext);
      expect(result.status).toBe("ACCEPTED");
      expect(result.provider).toBe("twilio_whatsapp");
      expect(result.providerMessageId).toBe("SM_twilio_wa_msg_123");

      expect(fetchSpy).toHaveBeenCalledWith(
        "https://api.twilio.com/2010-04-01/Accounts/AC_test_account_sid/Messages.json",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            "Content-Type": "application/x-www-form-urlencoded",
          }),
        }),
      );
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
      expect(summary.processed).toBe(5);
    });
  });

  describe("Phase 9: Booking Cancellation Multi-Channel Notifications (AiSensy WhatsApp & Brevo Email)", () => {
    it("enqueues Cancellation Email and WhatsApp for cancelled bookings", async () => {
      await db.doc("bookings/b_123").update({
        status: "cancelled",
        refundAmount: 3240,
      });

      const queuedIds = await enqueueBookingCancellationNotifications(db, "b_123", "evt_cancel_1", false);
      expect(queuedIds.length).toBe(4); // Guest Email, Guest WhatsApp, Host Email, Host WhatsApp

      const cancelEmailId = generateNotificationRecordId("email", "b_123", "booking_cancelled", "guest");
      const cancelDoc = await db.doc(`notificationOutbox/${cancelEmailId}`).get();
      expect(cancelDoc.exists).toBe(true);
      expect(cancelDoc.data()).toMatchObject({
        bookingId: "b_123",
        eventType: "booking_cancelled",
        status: "PENDING",
        context: {
          bookingReference: "STAY-2030-ABC",
          refundAmountRupees: 3240,
        },
      });
    });

    it("renders cancellation email with refund info and CANCELLED badge", () => {
      const cancelContext: BookingNotificationContext = {
        ...sampleContext,
        refundAmountRupees: 3240,
      };
      const email = buildCancellationEmailContent(sampleGuest, cancelContext);
      expect(email.subject).toContain("Cancelled");
      expect(email.subject).toContain("STAY-2030-ABC");
      expect(email.htmlContent).toContain("CANCELLED");
      expect(email.htmlContent).toContain("₹3,240");
      expect(email.textContent).toContain("Refund Amount: ₹3,240");
    });

    it("builds cancellation WhatsApp messages for guest and host", () => {
      const cancelContext: BookingNotificationContext = {
        ...sampleContext,
        refundAmountRupees: 3240,
      };
      const guestWa = buildCancellationWhatsAppMessage(sampleGuest, cancelContext);
      expect(guestWa).toContain("*StayCo - Booking Cancellation Notice*");
      expect(guestWa).toContain("STAY-2030-ABC");
      expect(guestWa).toContain("₹3240 (Processing)");

      const hostRecipient: NotificationRecipient = {
        role: "host",
        name: "StayCo Host",
        phone: "+919123456780",
      };
      const hostWa = buildCancellationWhatsAppMessage(hostRecipient, cancelContext);
      expect(hostWa).toContain("*StayCo - Booking Cancelled by Guest*");
      expect(hostWa).toContain("released back into your available calendar");
    });

    it("dispatches AiSensy WhatsApp cancellation campaign with refund param", async () => {
      vi.stubEnv("AISENSY_API_KEY", "test_aisensy_secret_key");
      vi.stubEnv("AISENSY_CANCEL_CAMPAIGN_NAME", "booking_cancellation");

      let sentBody = "";
      vi.spyOn(globalThis, "fetch").mockImplementationOnce(async (_url, init) => {
        sentBody = String(init?.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            messageId: "aisensy_cancel_msg_5566",
          }),
        } as Response;
      });

      const cancelContext: BookingNotificationContext = {
        ...sampleContext,
        refundAmountRupees: 3240,
      };

      const result = await sendBookingWhatsApp(sampleGuest, cancelContext, "booking_cancelled");
      expect(result.status).toBe("ACCEPTED");
      expect(result.provider).toBe("aisensy");
      expect(result.providerMessageId).toBe("aisensy_cancel_msg_5566");

      const parsed = JSON.parse(sentBody);
      expect(parsed.campaignName).toBe("booking_cancellation");
      expect(parsed.tags).toContain("booking-cancelled");
      expect(parsed.templateParams).toContain("₹3240");
      expect(parsed.attributes.status).toBe("cancelled");
      expect(parsed.attributes.refundAmount).toBe("3240");
    });
  });

  describe("Phase 10: Booking Pending & Payment Failed Multi-Channel Notifications", () => {
    it("safely ignores booking pending notifications when booking is awaiting payment (suppressed as per user preference)", async () => {
      await db.doc("bookings/b_pending_test").set({
        status: "payment_pending",
        paymentStatus: "pending",
        guestId: "guest_1",
        ownerId: "host_1",
        propertyId: "prop_1",
        bookingReference: "STAY-PENDING-001",
        totalAmount: 5000,
      });

      const queuedIds = await enqueueBookingPendingNotifications(db, "b_pending_test", "evt_pend_1", false);
      expect(queuedIds.length).toBe(0); // Suppressed so pending notifications don't spam users
    });

    it("enqueues payment failed notifications with direct retry links", async () => {
      await db.doc("bookings/b_failed_test").set({
        status: "payment_failed",
        paymentStatus: "failed",
        guestId: "guest_1",
        ownerId: "host_1",
        propertyId: "prop_1",
        bookingReference: "STAY-FAILED-001",
        totalAmount: 5000,
      });

      const queuedIds = await enqueuePaymentFailedNotifications(db, "b_failed_test", "evt_fail_1", false);
      expect(queuedIds.length).toBe(2); // Guest Email, Guest WhatsApp

      const outbox = await db.collection("notificationOutbox").get();
      const failedItems = outbox.docs.filter((d) => d.get("bookingId") === "b_failed_test");
      expect(failedItems.length).toBe(2);
      expect(failedItems.map((d) => d.get("channel"))).toContain("email");
      expect(failedItems.map((d) => d.get("channel"))).toContain("whatsapp");
    });

    it("builds pending and failed email and WhatsApp templates accurately", () => {
      const pendingEmail = buildPendingEmailContent(sampleGuest, sampleContext);
      expect(pendingEmail.subject).toContain("Pending: StayCo booking");
      expect(pendingEmail.htmlContent).toContain("PAYMENT PENDING");
      expect(pendingEmail.textContent).toContain("PAYMENT PENDING");

      const failedEmail = buildFailedEmailContent(sampleGuest, sampleContext);
      expect(failedEmail.subject).toContain("Action Required: Payment failed");
      expect(failedEmail.htmlContent).toContain("PAYMENT FAILED");
      expect(failedEmail.textContent).toContain("FAILED / INCOMPLETE");

      const pendingWa = buildPendingWhatsAppMessage(sampleGuest, sampleContext);
      expect(pendingWa).toContain("*StayCo - Booking Request Pending*");
      expect(pendingWa).toContain("STAY-2030-ABC");
      expect(pendingWa).toContain("Payment Pending");

      const failedWa = buildFailedWhatsAppMessage(sampleGuest, sampleContext);
      expect(failedWa).toContain("*StayCo - Payment Incomplete / Failed*");
      expect(failedWa).toContain("STAY-2030-ABC");
      expect(failedWa).toContain("Payment Incomplete / Failed");
    });

    it("dispatches AiSensy WhatsApp pending and payment failed campaigns", async () => {
      vi.stubEnv("AISENSY_API_KEY", "test_aisensy_secret_key");
      vi.stubEnv("AISENSY_BOOKING_PENDING", "booking_pending_campaign");

      let sentBody = "";
      vi.spyOn(globalThis, "fetch").mockImplementationOnce(async (_url, init) => {
        sentBody = String(init?.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            messageId: "aisensy_pending_msg_101",
          }),
        } as Response;
      });

      const result = await sendBookingWhatsApp(sampleGuest, sampleContext, "booking_pending");
      expect(result.status).toBe("ACCEPTED");
      expect(result.provider).toBe("aisensy");
      expect(result.providerMessageId).toBe("aisensy_pending_msg_101");

      const parsed = JSON.parse(sentBody);
      expect(parsed.campaignName).toBe("booking_pending_campaign");
      expect(parsed.tags).toContain("booking-confirmed"); // Or appropriate tag
      expect(parsed.templateParams).toContain("₹6480");
    });
  });

  describe("Role-Specific Confirmation Emails & Action Links", () => {
    it("includes customer name without property name for host confirmation emails and links to host portal", async () => {
      vi.stubEnv("GUEST_APP_URL", "https://stayo-staging.web.app");
      vi.stubEnv("HOST_APP_URL", "https://stayo-staging-host.web.app");

      await enqueueBookingNotifications(db, "b_123", "evt_roles_1", false);
      const outbox = await db.collection("notificationOutbox").get();
      const guestEmailDoc = outbox.docs.find(
        (d) => d.get("channel") === "email" && d.data()?.recipient?.role === "guest",
      );
      const hostEmailDoc = outbox.docs.find(
        (d) => d.get("channel") === "email" && d.data()?.recipient?.role === "host",
      );

      expect(guestEmailDoc?.data()?.context?.bookingDetailsUrl).toBe(
        "https://stayo-staging.web.app/booking/b_123",
      );
      expect(guestEmailDoc?.data()?.context?.propertyPhone).toBe("+919123456780");
      expect(guestEmailDoc?.data()?.context?.propertyEmail).toBe("host@example.com");

      expect(hostEmailDoc?.data()?.context?.bookingDetailsUrl).toBe(
        "https://stayo-staging-host.web.app/booking/b_123",
      );
      expect(hostEmailDoc?.data()?.context?.guestName).toBe("Venugopal Pattipaka");

      const hostEmail = buildBookingEmailContent(
        hostEmailDoc!.data()!.recipient,
        hostEmailDoc!.data()!.context,
      );
      expect(hostEmail.subject).toContain("Venugopal Pattipaka");
      expect(hostEmail.subject).not.toContain("Vruksha Vihaar Nature Stay");
      expect(hostEmail.htmlContent).toContain("Customer Name:");
      expect(hostEmail.htmlContent).toContain("Venugopal Pattipaka");
      expect(hostEmail.htmlContent).not.toContain("Vruksha Vihaar Nature Stay");
      expect(hostEmail.htmlContent).toContain("https://stayo-staging-host.web.app/booking/b_123");
      expect(hostEmail.textContent).toContain("Customer Name: Venugopal Pattipaka");
      expect(hostEmail.textContent).not.toContain("Vruksha Vihaar Nature Stay");

      const guestEmail = buildBookingEmailContent(
        guestEmailDoc!.data()!.recipient,
        guestEmailDoc!.data()!.context,
      );
      expect(guestEmail.subject).toContain("Vruksha Vihaar Nature Stay");
      expect(guestEmail.htmlContent).toContain("Vruksha Vihaar Nature Stay");
      expect(guestEmail.htmlContent).toContain("+919123456780");
      expect(guestEmail.htmlContent).toContain("host@example.com");
      expect(guestEmail.htmlContent).toContain("https://stayo-staging.web.app/booking/b_123");
      expect(guestEmail.textContent).toContain("Property: Vruksha Vihaar Nature Stay");
      expect(guestEmail.textContent).toContain("Property Contact Phone: +919123456780");
      expect(guestEmail.textContent).toContain("Property Contact Email: host@example.com");
    });
  });
});
