import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { memoryFirestore } from "./memoryFirestore";
const state = vi.hoisted(() => ({ db: null as any, payment: null as any }));
vi.mock("firebase-admin/app", () => ({ initializeApp: vi.fn() }));
vi.mock("firebase-admin/firestore", async (original) => ({
  ...(await original<object>()),
  getFirestore: () => state.db,
}));
vi.mock("razorpay", () => ({
  default: class {
    orders = {
      create: async (input: any) => ({
        id: "order_test",
        amount: input.amount,
        currency: input.currency,
      }),
    };
    payments = { fetch: async () => state.payment };
  },
}));
// Unrelated trigger exports are excluded; these tests exercise the unchanged booking callbacks.
vi.mock("../src/adminWorkspace.js", () => ({ adminWorkspace: {} }));
vi.mock("../src/email.js", () => ({ sendAdminTestEmail: {} }));
vi.mock("../src/workflowEmails.js", () => ({
  manageEmailTemplates: {},
  queueWelcomeEmails: {},
  queueBookingEmails: {},
  queuePaymentEmails: {},
  scheduleStayEmails: {},
  deliverWorkflowEmails: {},
  queueAdminPropertyEmails: {},
  queueAdminHostEmails: {},
  queueAdminSupportEmails: {},
}));
import {
  createBooking,
  decideBookingRequest,
  verifyBookingPayment,
  expireBookingHolds,
  razorpayWebhook,
} from "../src/index";
import { Timestamp } from "firebase-admin/firestore";
const input = {
  propertyId: "p",
  checkIn: "2026-10-02",
  checkOut: "2026-10-04",
  guests: 2,
  acceptedTerms: true,
  acceptedCancellation: true,
  guestDetails: { fullName: "Guest Example", email: "guest@example.com", phone: "+919876543210" },
};
const call = (data: any, uid = "guest", role = "guest") =>
  ({ data, auth: { uid, token: { role } } }) as never;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-16T00:00:00Z"));
  vi.stubEnv("RAZORPAY_KEY_ID", "local-test");
  vi.stubEnv("RAZORPAY_KEY_SECRET", "local-test-secret");
  vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "local-webhook-secret");
  state.db = memoryFirestore();
  state.payment = null;
  state.db.records.set("properties/p", {
    ownerId: "owner",
    status: "published",
    approvalStatus: "approved",
    guests: 4,
    basePrice: 1000,
    bookingMode: "request",
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
it("books legacy properties without units and preserves request/approval/payment hold flow", async () => {
  const result = await createBooking.run(call(input));
  expect(result.mode).toBe("request");
  expect(state.db.records.get(`bookings/${result.bookingId}`).status).toBe("requested");
  expect(state.db.records.has(`bookingHolds/${result.bookingId}`)).toBe(false);
  await decideBookingRequest.run(
    call({ bookingId: result.bookingId, decision: "accept" }, "owner", "owner"),
  );
  expect(state.db.records.get(`bookings/${result.bookingId}`).status).toBe("payment_processing");
  expect(state.db.records.get(`bookingHolds/${result.bookingId}`).status).toBe("held");
  expect(state.db.records.get("availabilityDays/p_2026-10-02").status).toBe("held");
});
it("rejects owner requests without allocating inventory", async () => {
  const result = await createBooking.run(call(input));
  await decideBookingRequest.run(
    call({ bookingId: result.bookingId, decision: "reject" }, "owner", "owner"),
  );
  expect(state.db.records.get(`bookings/${result.bookingId}`).status).toBe("owner_rejected");
  expect(state.db.records.has("availabilityDays/p_2026-10-02")).toBe(false);
});
it("verifies captured Razorpay payment and emits guest/owner confirmation notifications", async () => {
  state.db.records.get("properties/p").bookingMode = "instant";
  const result = await createBooking.run(call(input));
  const bookingId = result.bookingId;
  expect(state.db.records.get(`payments/${bookingId}`).amount).toBe(210000);
  state.payment = { order_id: "order_test", amount: 210000, currency: "INR", status: "captured" };
  const razorpaySignature = createHmac("sha256", "local-test-secret")
    .update("order_test|payment_test")
    .digest("hex");
  await verifyBookingPayment.run(
    call({
      bookingId,
      razorpayOrderId: "order_test",
      razorpayPaymentId: "payment_test",
      razorpaySignature,
    }),
  );
  expect(state.db.records.get(`bookings/${bookingId}`)).toMatchObject({
    status: "confirmed",
    paymentStatus: "paid",
  });
  expect(state.db.records.get(`bookingHolds/${bookingId}`).status).toBe("confirmed");
  expect(state.db.records.get("availabilityDays/p_2026-10-03").status).toBe("booked");
  const notices = [...state.db.records.entries()]
    .filter(([key]: any) => key.startsWith("notifications/"))
    .map(([, value]: any) => value);
  expect(
    notices
      .filter((v: any) => v.title === "Booking confirmed")
      .map((v: any) => v.userId)
      .sort(),
  ).toEqual(["guest", "owner"]);
});
it("expires unpaid holds and releases legacy property inventory", async () => {
  state.db.records.get("properties/p").bookingMode = "instant";
  const result = await createBooking.run(call(input));
  state.db.records.get(`bookingHolds/${result.bookingId}`).expiresAt = Timestamp.fromMillis(
    Date.now() - 1,
  );
  await expireBookingHolds.run({} as never);
  expect(state.db.records.get(`bookings/${result.bookingId}`).status).toBe("expired");
  expect(state.db.records.get("availabilityDays/p_2026-10-02").status).toBe("available");
});
it("rejects payment verification when signature is invalid", async () => {
  state.db.records.get("properties/p").bookingMode = "instant";
  const result = await createBooking.run(call(input));
  const bookingId = result.bookingId;
  state.payment = { order_id: "order_test", amount: 210000, currency: "INR", status: "captured" };
  await expect(
    verifyBookingPayment.run(
      call({
        bookingId,
        razorpayOrderId: "order_test",
        razorpayPaymentId: "payment_test",
        razorpaySignature: "invalid_signature",
      }),
    ),
  ).rejects.toThrow("Payment signature could not be verified");
});
it("gracefully queues refund when payment arrives after hold window expired", async () => {
  state.db.records.get("properties/p").bookingMode = "instant";
  const result = await createBooking.run(call(input));
  const bookingId = result.bookingId;
  state.db.records.get(`bookings/${bookingId}`).holdExpiresAt = Timestamp.fromMillis(
    Date.now() - 10000,
  );
  state.payment = { order_id: "order_test", amount: 210000, currency: "INR", status: "captured" };
  const razorpaySignature = createHmac("sha256", "local-test-secret")
    .update("order_test|payment_test")
    .digest("hex");
  const outcome = await verifyBookingPayment.run(
    call({
      bookingId,
      razorpayOrderId: "order_test",
      razorpayPaymentId: "payment_test",
      razorpaySignature,
    }),
  );
  expect(outcome).toEqual({ bookingId, status: "refund_pending" });
  expect(state.db.records.get(`bookings/${bookingId}`).status).toBe("refund_pending");
  expect(state.db.records.get(`unitRefunds/${bookingId}`)).toMatchObject({
    bookingId,
    status: "pending",
    amount: 210000,
  });
  expect(state.db.records.get(`bookingHolds/${bookingId}`).status).toBe("expired");
});
it("processes webhook payment.captured and handles duplicate webhooks idempotently", async () => {
  state.db.records.get("properties/p").bookingMode = "instant";
  const result = await createBooking.run(call(input));
  const bookingId = result.bookingId;
  state.payment = { order_id: "order_test", amount: 210000, currency: "INR", status: "captured" };
  const payload = {
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "payment_webhook_test",
          order_id: "order_test",
          amount: 210000,
          currency: "INR",
          status: "captured",
        },
      },
    },
  };
  const rawBody = Buffer.from(JSON.stringify(payload));
  const sig = createHmac("sha256", "local-webhook-secret").update(rawBody).digest("hex");

  let statusSent = 0;
  let bodySent = "";
  const req = {
    method: "POST",
    rawBody,
    body: payload,
    header: (name: string) => (name.toLowerCase() === "x-razorpay-signature" ? sig : undefined),
  };
  const res = {
    status: (s: number) => {
      statusSent = s;
      return {
        send: (b: string) => {
          bodySent = b;
        },
      };
    },
  };

  await (razorpayWebhook as any)(req, res);
  expect(statusSent).toBe(200);
  expect(bodySent).toBe("OK");
  expect(state.db.records.get(`bookings/${bookingId}`).status).toBe("confirmed");

  // Second delivery of the duplicate webhook
  await (razorpayWebhook as any)(req, res);
  expect(statusSent).toBe(200);
  expect(bodySent).toBe("Duplicate.");

  // Out-of-order stale payment.failed webhook must never downgrade confirmed booking
  const failedPayload = {
    event: "payment.failed",
    payload: {
      payment: {
        entity: {
          id: "payment_failed_retry",
          order_id: "order_test",
          status: "failed",
        },
      },
    },
  };
  const failedRaw = Buffer.from(JSON.stringify(failedPayload));
  const failedSig = createHmac("sha256", "local-webhook-secret").update(failedRaw).digest("hex");
  await (razorpayWebhook as any)(
    {
      method: "POST",
      rawBody: failedRaw,
      body: failedPayload,
      header: (name: string) =>
        name.toLowerCase() === "x-razorpay-signature" ? failedSig : undefined,
    },
    res,
  );
  expect(statusSent).toBe(200);
  expect(state.db.records.get(`bookings/${bookingId}`).status).toBe("confirmed");
  expect(state.db.records.get(`bookings/${bookingId}`).paymentStatus).toBe("paid");
});
it("queues refund once and resists out-of-order payment.failed when webhook payment.captured arrives after hold expiry", async () => {
  state.db.records.get("properties/p").bookingMode = "instant";
  const result = await createBooking.run(call(input));
  const bookingId = result.bookingId;
  state.db.records.get(`bookings/${bookingId}`).holdExpiresAt = Timestamp.fromMillis(
    Date.now() - 10000,
  );
  state.payment = { order_id: "order_test", amount: 210000, currency: "INR", status: "captured" };
  const capturedPayload = {
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "payment_late_webhook",
          order_id: "order_test",
          amount: 210000,
          currency: "INR",
          status: "captured",
        },
      },
    },
  };
  const rawBody = Buffer.from(JSON.stringify(capturedPayload));
  const sig = createHmac("sha256", "local-webhook-secret").update(rawBody).digest("hex");
  let statusSent = 0;
  let bodySent = "";
  const res = {
    status: (s: number) => {
      statusSent = s;
      return {
        send: (b: string) => {
          bodySent = b;
        },
      };
    },
  };
  await (razorpayWebhook as any)(
    {
      method: "POST",
      rawBody,
      body: capturedPayload,
      header: (name: string) => (name.toLowerCase() === "x-razorpay-signature" ? sig : undefined),
    },
    res,
  );
  expect(statusSent).toBe(200);
  expect(bodySent).toBe("OK");
  expect(state.db.records.get(`bookings/${bookingId}`)).toMatchObject({
    status: "refund_pending",
    paymentStatus: "paid",
    razorpayPaymentId: "payment_late_webhook",
  });

  // Duplicate webhook and stale payment.failed arriving afterwards must both leave refund_pending intact
  await (razorpayWebhook as any)(
    {
      method: "POST",
      rawBody,
      body: capturedPayload,
      header: (name: string) => (name.toLowerCase() === "x-razorpay-signature" ? sig : undefined),
    },
    res,
  );
  expect(bodySent).toBe("Duplicate.");

  const failedPayload = {
    event: "payment.failed",
    payload: {
      payment: { entity: { id: "payment_late_fail", order_id: "order_test", status: "failed" } },
    },
  };
  const failedRaw = Buffer.from(JSON.stringify(failedPayload));
  const failedSig = createHmac("sha256", "local-webhook-secret").update(failedRaw).digest("hex");
  await (razorpayWebhook as any)(
    {
      method: "POST",
      rawBody: failedRaw,
      body: failedPayload,
      header: (name: string) =>
        name.toLowerCase() === "x-razorpay-signature" ? failedSig : undefined,
    },
    res,
  );
  expect(statusSent).toBe(200);
  expect(state.db.records.get(`bookings/${bookingId}`)).toMatchObject({
    status: "refund_pending",
    paymentStatus: "paid",
  });
});
