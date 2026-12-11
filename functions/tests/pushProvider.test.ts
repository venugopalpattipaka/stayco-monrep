import type { Firestore } from "firebase-admin/firestore";
import type { Messaging } from "firebase-admin/messaging";
import { describe, expect, it, vi } from "vitest";
import {
  dispatchMobilePushForNotification,
  resolveNotificationTargetUrl,
} from "../src/notifications/pushProvider";

function createDeviceDbStub(initialDocs: Array<{ id: string; token: string; appRole?: string }>): {
  db: Firestore;
  deletedIds: string[];
} {
  const deletedIds: string[] = [];
  const docs = initialDocs.map((entry) => ({
    id: entry.id,
    data: () => ({
      token: entry.token,
      platform: "android",
      ...(entry.appRole ? { appRole: entry.appRole } : {}),
    }),
    ref: {
      delete: vi.fn(async () => {
        deletedIds.push(entry.id);
      }),
    },
  }));

  const db = {
    collection: vi.fn((colName: string) => {
      if (colName !== "users") {
        throw new Error(`Unexpected collection: ${colName}`);
      }
      return {
        doc: vi.fn(() => ({
          collection: vi.fn((subCol: string) => {
            if (subCol !== "devices") {
              throw new Error(`Unexpected subcollection: ${subCol}`);
            }
            return {
              get: vi.fn(async () => ({
                empty: docs.length === 0,
                docs,
              })),
            };
          }),
        })),
      };
    }),
  } as unknown as Firestore;

  return { db, deletedIds };
}

describe("resolveNotificationTargetUrl", () => {
  it("normalizes absolute web URLs into relative app paths", () => {
    expect(
      resolveNotificationTargetUrl({
        url: "https://stayco.app/booking/bk-123?view=receipt#top",
      }),
    ).toBe("/booking/bk-123?view=receipt#top");
  });

  it("preserves relative paths and applies domain fallbacks", () => {
    expect(resolveNotificationTargetUrl({ url: "/host/approvals" })).toBe("/host/approvals");
    expect(resolveNotificationTargetUrl({ bookingId: "bk 99" })).toBe("/booking/bk%2099");
    expect(resolveNotificationTargetUrl({ type: "trial_reminder" })).toBe("/host/subscription");
    expect(resolveNotificationTargetUrl({ type: "STAFF_INVITATION_ACCEPTED" })).toBe("/host/staff");
    expect(resolveNotificationTargetUrl({})).toBe("/");
  });
});

describe("dispatchMobilePushForNotification", () => {
  it("skips cleanly when recipient or registered devices are missing", async () => {
    const emptyStub = createDeviceDbStub([]);
    const messaging = { sendEachForMulticast: vi.fn() } as unknown as Messaging;

    const noRecipient = await dispatchMobilePushForNotification(
      emptyStub.db,
      "notif-1",
      { title: "Hello", body: "World" },
      messaging,
    );
    expect(noRecipient.skippedReason).toBe("missing_recipient");

    const noDevices = await dispatchMobilePushForNotification(
      emptyStub.db,
      "notif-2",
      { userId: "guest-1", title: "Hello", body: "World" },
      messaging,
    );
    expect(noDevices.skippedReason).toBe("no_registered_devices");
    expect(messaging.sendEachForMulticast as ReturnType<typeof vi.fn>).not.toHaveBeenCalled();
  });

  it("dispatches multicast FCM payload and cleans up unregistered device tokens", async () => {
    const { db, deletedIds } = createDeviceDbStub([
      { id: "android_primary", token: "token-valid-1" },
      { id: "ios_primary", token: "token-stale-2" },
      { id: "android_backup", token: "token-valid-1" }, // duplicate token deduplicated
    ]);

    const sendEachForMulticast = vi.fn(async () => ({
      successCount: 1,
      failureCount: 1,
      responses: [
        { success: true },
        {
          success: false,
          error: { code: "messaging/registration-token-not-registered", message: "NotRegistered" },
        },
      ],
    }));
    const messaging = { sendEachForMulticast } as unknown as Messaging;

    const result = await dispatchMobilePushForNotification(
      db,
      "notif-3",
      {
        recipientId: "host-1",
        title: "New booking confirmed",
        message: "Guest booked Cottage A",
        bookingId: "bk-77",
        propertyId: "prop-5",
        eventType: "booking_confirmed",
        url: "https://stayco.app/booking/bk-77",
      },
      messaging,
    );

    expect(sendEachForMulticast).toHaveBeenCalledTimes(1);
    expect(sendEachForMulticast).toHaveBeenCalledWith(
      expect.objectContaining({
        tokens: ["token-valid-1", "token-stale-2"],
        notification: {
          title: "New booking confirmed",
          body: "Guest booked Cottage A",
        },
        data: {
          notificationId: "notif-3",
          url: "/booking/bk-77",
          bookingId: "bk-77",
          propertyId: "prop-5",
          eventType: "booking_confirmed",
        },
      }),
    );

    expect(result).toEqual({
      attempted: 2,
      sent: 1,
      cleaned: 1,
    });
    expect(deletedIds).toEqual(["ios_primary"]);
  });

  it("isolates push delivery between guest and host app device tokens while keeping legacy tokens compatible", async () => {
    const { db } = createDeviceDbStub([
      { id: "android_guest", token: "token-guest-app", appRole: "guest" },
      { id: "android_host", token: "token-host-app", appRole: "host" },
      { id: "ios_primary", token: "token-legacy-app" },
    ]);

    const sendEachForMulticast = vi.fn(async ({ tokens }: { tokens: string[] }) => ({
      successCount: tokens.length,
      failureCount: 0,
      responses: tokens.map(() => ({ success: true })),
    }));
    const messaging = { sendEachForMulticast } as unknown as Messaging;

    await dispatchMobilePushForNotification(
      db,
      "notif-host",
      {
        recipientId: "multi-role-user",
        title: "New booking request",
        body: "Tap to approve booking",
        url: "/host/bookings",
      },
      messaging,
    );

    expect(sendEachForMulticast).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tokens: ["token-host-app", "token-legacy-app"],
      }),
    );

    await dispatchMobilePushForNotification(
      db,
      "notif-guest",
      {
        recipientId: "multi-role-user",
        title: "Trip confirmed",
        body: "View your check-in pass",
        url: "/booking/bk-99",
      },
      messaging,
    );

    expect(sendEachForMulticast).toHaveBeenLastCalledWith(
      expect.objectContaining({
        tokens: ["token-guest-app", "token-legacy-app"],
      }),
    );
  });
});
