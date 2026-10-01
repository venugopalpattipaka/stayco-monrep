import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Firestore } from "firebase-admin/firestore";
import { memoryFirestore } from "./memoryFirestore";
import {
  confirmationNotificationId,
  notify,
  notifyIndividualConfirmation,
} from "../src/notifications";
import { emailDeliveryBlocked } from "../src/environmentSafety";

describe("individual confirmation notifications", () => {
  afterEach(() => vi.unstubAllEnvs());
  let db: Firestore;
  beforeEach(async () => {
    vi.stubEnv("APP_BASE_URL", "https://stayo-staging.web.app");
    vi.stubEnv("GCLOUD_PROJECT", "stayo-staging");
    db = memoryFirestore() as unknown as Firestore;
    await db.doc("properties/property").set({ ownerId: "host", name: "Test Stay" });
    await db.doc("users/guest").set({ role: "guest" });
    await db.doc("users/host").set({ role: "owner" });
    await db.doc("bookings/booking").set({
      inventoryVersion: 2,
      status: "confirmed",
      paymentStatus: "paid",
      guestId: "guest",
      ownerId: "host",
      propertyId: "property",
      bookingReference: "ST-123",
      unitName: "Cottage A",
      checkIn: "2030-01-01",
      checkOut: "2030-01-03",
      guestCount: 2,
      guestDetails: { fullName: "Synthetic Guest" },
    });
  });
  const read = (role: "guest" | "host") =>
    db.doc(`notifications/${confirmationNotificationId("booking", role, role)}`).get();
  it("creates guest and host copy, snapshots, and application booking links without email", async () => {
    await notifyIndividualConfirmation(db, "booking");
    expect((await read("guest")).data()).toMatchObject({
      userId: "guest",
      title: "Booking confirmed",
      bookingReference: "ST-123",
      propertyName: "Test Stay",
      unitName: "Cottage A",
      checkIn: "2030-01-01",
      checkOut: "2030-01-03",
      url: "https://stayo-staging.web.app/booking/booking",
      status: "unread",
    });
    expect((await read("host")).data()).toMatchObject({
      userId: "host",
      title: "New booking confirmed",
      guestSummary: "Synthetic Guest, 2 guests",
    });
    expect(emailDeliveryBlocked()).toBe(true);
    expect((await db.collection("emailOutbox").get()).size).toBe(0);
  });
  it("deduplicates callback/webhook/booking-trigger delivery and preserves read status", async () => {
    await notifyIndividualConfirmation(db, "booking");
    await (await read("guest")).ref.update({ status: "read" });
    await notifyIndividualConfirmation(db, "booking");
    await notifyIndividualConfirmation(db, "booking");
    expect((await db.collection("notifications").get()).size).toBe(2);
    expect((await read("guest")).get("status")).toBe("read");
  });
  it("never notifies an unrelated guest or host", async () => {
    await db.doc("users/other").set({ role: "owner" });
    await db.doc("bookings/booking").update({ ownerId: "other" });
    await notifyIndividualConfirmation(db, "booking");
    expect(
      (await db.collection("notifications").get()).docs.map((doc) => doc.get("userId")),
    ).toEqual(["guest"]);
  });
  for (const recipient of ["guest", "host"] as const) {
    it(`handles a missing ${recipient} safely and repairs after the profile is restored`, async () => {
      if (recipient === "guest") await db.doc("bookings/booking").update({ guestId: "missing" });
      else {
        await db.doc("properties/property").update({ ownerId: "missing" });
        await db.doc("bookings/booking").update({ ownerId: "missing" });
      }
      await notifyIndividualConfirmation(db, "booking");
      expect((await db.collection("notifications").get()).size).toBe(1);
      await db.doc("users/missing").set({ role: recipient });
      await notifyIndividualConfirmation(db, "booking");
      expect((await db.collection("notifications").get()).size).toBe(2);
    });
  }
  for (const status of ["payment_pending", "refund_pending", "cancelled", "expired"]) {
    it(`ignores ${status} bookings`, async () => {
      await db.doc("bookings/booking").update({ status });
      await notifyIndividualConfirmation(db, "booking");
      expect((await db.collection("notifications").get()).size).toBe(0);
    });
  }
  it("preserves legacy notification fields and ignores legacy booking events", async () => {
    await db.doc("bookings/booking").update({ inventoryVersion: 1 });
    await notifyIndividualConfirmation(db, "booking");
    await notify("guest", "Booking confirmed", "Legacy confirmation", db);
    expect((await db.collection("notifications").get()).docs.map((doc) => doc.data())).toEqual([
      expect.objectContaining({
        userId: "guest",
        title: "Booking confirmed",
        body: "Legacy confirmation",
        status: "unread",
      }),
    ]);
  });
});
