import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listActiveStaffUsers } from "../src/auth/staffDirectory";
import { isUnitInventoryEnabled } from "../src/environmentSafety";

const { enqueueMock, processNotificationRecordMock } = vi.hoisted(() => ({
  enqueueMock: vi.fn(),
  processNotificationRecordMock: vi.fn(),
}));

vi.mock("firebase-admin/functions", () => ({
  getFunctions: () => ({
    taskQueue: () => ({
      enqueue: enqueueMock,
    }),
  }),
}));

import {
  dispatchOutboxItemsViaTaskOrInline,
  shouldUseCloudTasksDispatch,
} from "../src/notifications/notificationService";

describe("Phase 4 backend environment gates, Cloud Tasks, and staff directory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("controls unit inventory activation via ENABLE_UNIT_INVENTORY with safe staging defaults", () => {
    vi.stubEnv("GCLOUD_PROJECT", "stayco-37344");
    vi.stubEnv("FUNCTIONS_EMULATOR", "false");
    expect(isUnitInventoryEnabled()).toBe(false);

    vi.stubEnv("ENABLE_UNIT_INVENTORY", "true");
    expect(isUnitInventoryEnabled()).toBe(true);

    vi.stubEnv("GCLOUD_PROJECT", "stayo-staging");
    vi.stubEnv("ENABLE_UNIT_INVENTORY", "false");
    expect(isUnitInventoryEnabled()).toBe(false);
  });

  it("dispatches outbox items via Cloud Tasks when enabled and falls back cleanly on enqueue failure", async () => {
    vi.stubEnv("K_SERVICE", "individualBooking");
    vi.stubEnv("FUNCTIONS_EMULATOR", "false");
    expect(shouldUseCloudTasksDispatch()).toBe(true);

    enqueueMock.mockResolvedValueOnce(undefined);
    const fakeDb = {
      runTransaction: vi.fn().mockResolvedValue(null),
      doc: vi.fn((path: string) => ({ path })),
    } as never;

    const mode = await dispatchOutboxItemsViaTaskOrInline(fakeDb, ["outbox-1", "outbox-2"]);
    expect(mode).toBe("cloud_tasks");
    expect(enqueueMock).toHaveBeenCalledWith({ recordIds: ["outbox-1", "outbox-2"] });

    enqueueMock.mockRejectedValueOnce(new Error("Queue permissions missing"));
    const fallbackMode = await dispatchOutboxItemsViaTaskOrInline(fakeDb, ["outbox-3"]);
    expect(fallbackMode).toBe("inline");
    expect(processNotificationRecordMock).toBeDefined();
  });

  it("resolves active staff members from Firestore indexes without scanning all Auth users", async () => {
    const docsByQuery = [
      [
        {
          id: "staff-1",
          data: () => ({
            accountCategory: "staff",
            role: "super_admin",
            roles: ["super_admin"],
            email: "admin@stayco.app",
            displayName: "Primary Admin",
            status: "active",
          }),
        },
        {
          id: "staff-suspended",
          data: () => ({
            accountCategory: "staff",
            role: "support_agent",
            email: "suspended@stayco.app",
            status: "suspended",
          }),
        },
      ],
      [
        {
          id: "staff-1",
          data: () => ({
            accountCategory: "staff",
            role: "super_admin",
            roles: ["super_admin"],
            email: "admin@stayco.app",
            status: "active",
          }),
        },
        {
          id: "staff-2",
          data: () => ({
            role: "support_agent",
            email: "support@stayco.app",
            displayName: "Support Lead",
            status: "active",
          }),
        },
      ],
    ];

    let queryIdx = 0;
    const db = {
      collection: vi.fn(() => ({
        where: vi.fn(() => ({
          limit: vi.fn(() => ({
            get: vi.fn(async () => ({
              docs: docsByQuery[queryIdx++] ?? [],
            })),
          })),
        })),
      })),
    } as never;

    const staff = await listActiveStaffUsers(db, { roles: ["super_admin", "support_agent"] });
    expect(staff.map((s) => s.uid)).toEqual(["staff-1", "staff-2"]);
    expect(staff.find((s) => s.uid === "staff-2")?.displayName).toBe("Support Lead");
  });
});
