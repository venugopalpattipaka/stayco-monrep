import { randomUUID } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  authorizedAppsForRoles,
  normalizeRoleSet,
  primaryAppForUser,
  resolveDestinationForUser,
  sanitizeRelativePath,
} from "../src/auth/rolePolicy";
import { configuredAppOrigins, isAllowedAppOrigin } from "../src/environmentSafety";
import { IndividualBookingService, type UnitPaymentGateway } from "../src/individualBooking";
import { memoryFirestore } from "./memoryFirestore";

function withSerializedTransactions(memDb: ReturnType<typeof memoryFirestore>): Firestore {
  const baseRunTransaction = memDb.runTransaction.bind(memDb);
  let tail: Promise<unknown> = Promise.resolve();
  memDb.runTransaction = (<T>(callback: (tx: unknown) => Promise<T>): Promise<T> => {
    const run = tail.then(() => baseRunTransaction(callback));
    tail = run.catch(() => undefined);
    return run;
  }) as typeof memDb.runTransaction;
  return memDb as unknown as Firestore;
}

describe("Phase 5 QA: booking concurrency, payment idempotency, and cross-domain RBAC", () => {
  beforeEach(() => {
    vi.stubEnv("GCLOUD_PROJECT", "stayo-staging");
    vi.stubEnv("APP_BASE_URL", "https://stayo-staging.web.app");
    vi.stubEnv("GUEST_APP_URL", "https://stayco.app");
    vi.stubEnv("HOST_APP_URL", "https://host.stayco.app");
    vi.stubEnv("ADMIN_APP_URL", "https://admin.stayco.app");
    vi.stubEnv("SUPPORT_APP_URL", "https://support.stayco.app");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("prevents double booking across 10 simultaneous booking hold requests on the same unit and dates", async () => {
    const db = withSerializedTransactions(memoryFirestore());
    const now = Date.UTC(2030, 5, 1);
    const propertyId = "prop-load-1";
    const unitTypeId = "type-load-1";
    const unitId = "unit-load-1";

    await db.doc("users/owner-1").set({ role: "owner" });
    await db.doc(`properties/${propertyId}`).set({
      ownerId: "owner-1",
      individualUnitBookingEnabled: true,
      status: "published",
      approvalStatus: "approved",
      cancellationPolicy: "flexible",
      checkIn: "14:00",
    });
    await db.doc(`unitTypes/${unitTypeId}`).set({
      propertyId,
      inventoryMode: "individual_units",
      bookingEnabled: true,
      status: "active",
      maxGuests: 4,
      baseGuests: 2,
      pricePerNight: 8000,
    });
    await db.doc(`propertyUnits/${unitId}`).set({
      propertyId,
      unitTypeId,
      name: "Pool Villa 1",
      maxGuests: 4,
      status: "available",
    });

    const gateway: UnitPaymentGateway = {
      async createOrder(bookingId, amount) {
        return { id: `order_${bookingId}`, amount, currency: "INR" };
      },
      async fetchPayment(id) {
        return { id, order_id: "order_test", status: "captured", amount: 16000, currency: "INR" };
      },
      async refund() {
        return { id: "refund_test", status: "processed" };
      },
      async fetchRefund() {
        return { id: "refund_test", status: "processed" };
      },
    };

    const startedAt = Date.now();
    const attempts = Array.from({ length: 10 }, (_, idx) => {
      const guestUid = `guest-race-${idx}`;
      const service = new IndividualBookingService(
        db,
        { uid: guestUid, role: "guest" },
        gateway,
        () => now,
      );
      return service.create({
        propertyId,
        unitTypeId,
        unitId,
        guests: 2,
        checkIn: "2030-07-10",
        checkOut: "2030-07-12",
        idempotencyKey: randomUUID(),
        acceptedTerms: true,
        acceptedCancellation: true,
        guestDetails: {
          fullName: `Guest ${idx}`,
          email: `guest${idx}@example.test`,
          phone: `+9198765432${String(idx).padStart(2, "0")}`,
        },
      });
    });

    const settled = await Promise.allSettled(attempts);
    const durationMs = Date.now() - startedAt;
    const succeeded = settled.filter((r) => r.status === "fulfilled");
    const rejected = settled.filter((r) => r.status === "rejected");

    expect(succeeded).toHaveLength(1);
    expect(rejected).toHaveLength(9);
    expect(durationMs).toBeLessThan(5000);

    const daySnap = await db
      .doc(`unitInventoryDays/${propertyId}_${unitTypeId}_${unitId}_2030-07-10`)
      .get();
    expect(daySnap.exists).toBe(true);
    expect(daySnap.get("heldQuantity")).toBe(1);
    expect(daySnap.get("bookedQuantity")).toBe(0);
  });

  it("handles concurrent payment confirmations idempotently without duplicating notifications", async () => {
    const db = withSerializedTransactions(memoryFirestore());
    const now = Date.UTC(2030, 5, 1);
    const propertyId = "prop-idem-1";
    const unitTypeId = "type-idem-1";
    const unitId = "unit-idem-1";

    await db.doc("users/guest-idem").set({ role: "guest" });
    await db.doc("users/owner-idem").set({ role: "owner" });
    await db.doc(`properties/${propertyId}`).set({
      ownerId: "owner-idem",
      individualUnitBookingEnabled: true,
      status: "published",
      approvalStatus: "approved",
      cancellationPolicy: "flexible",
      checkIn: "14:00",
    });
    await db.doc(`unitTypes/${unitTypeId}`).set({
      propertyId,
      inventoryMode: "individual_units",
      bookingEnabled: true,
      status: "active",
      maxGuests: 4,
      baseGuests: 2,
      pricePerNight: 5000,
    });
    await db.doc(`propertyUnits/${unitId}`).set({
      propertyId,
      unitTypeId,
      name: "Suite 1",
      maxGuests: 4,
      status: "available",
    });

    let capturedOrderId = "order_shared_1";
    let capturedAmount = 0;
    const gateway: UnitPaymentGateway = {
      async createOrder(_bookingId, amount) {
        capturedAmount = amount;
        return { id: capturedOrderId, amount, currency: "INR" };
      },
      async fetchPayment(id) {
        return {
          id,
          order_id: capturedOrderId,
          status: "captured",
          amount: capturedAmount,
          currency: "INR",
        };
      },
      async refund() {
        return { id: "refund_1", status: "processed" };
      },
      async fetchRefund() {
        return { id: "refund_1", status: "processed" };
      },
    };

    const service = new IndividualBookingService(
      db,
      { uid: "guest-idem", role: "guest" },
      gateway,
      () => now,
    );
    const created = await service.create({
      propertyId,
      unitTypeId,
      unitId,
      guests: 2,
      checkIn: "2030-08-10",
      checkOut: "2030-08-12",
      idempotencyKey: randomUUID(),
      acceptedTerms: true,
      acceptedCancellation: true,
      guestDetails: {
        fullName: "Idem Guest",
        email: "idem@example.test",
        phone: "+919876543210",
      },
    });
    await service.startPayment(created.bookingId);

    const confirmations = await Promise.all(
      Array.from({ length: 8 }, () => service.confirm(created.bookingId, capturedOrderId, "pay_1")),
    );
    expect(confirmations.every((res) => res.status === "confirmed")).toBe(true);

    const notifications = await db
      .collection("notifications")
      .where("bookingId", "==", created.bookingId)
      .get();
    expect(notifications.docs.map((d) => d.get("userId")).sort()).toEqual([
      "guest-idem",
      "owner-idem",
    ]);
  });

  it("enforces complete multi-role authorization matrix and open-redirect protections", () => {
    expect(authorizedAppsForRoles(["guest"])).toEqual(["guest"]);
    expect(authorizedAppsForRoles(["owner"])).toEqual(["host", "guest"]);
    expect(authorizedAppsForRoles(["supervisor"])).toEqual(["host", "guest"]);
    expect(authorizedAppsForRoles(["support_agent"])).toEqual(["support"]);
    expect(authorizedAppsForRoles(["finance_admin"])).toEqual(["admin"]);
    expect(authorizedAppsForRoles(["super_admin", "guest"])).toEqual(["admin", "support", "guest"]);
    expect(authorizedAppsForRoles(["owner", "guest"])).toEqual(["host", "guest"]);

    // Attempting to request admin app as guest or owner falls back strictly to permitted app
    const appOrigins = configuredAppOrigins();
    const guestApps = authorizedAppsForRoles(normalizeRoleSet(["guest"]));
    const guestEscalation = resolveDestinationForUser({
      authorizedApps: guestApps,
      primaryApp: primaryAppForUser(guestApps),
      appOrigins,
      requestedApp: "admin",
      requestedPath: "/admin/payouts",
    });
    expect(guestEscalation.app).toBe("guest");
    expect(guestEscalation.origin).toBe("https://stayco.app");

    const supportRoles = normalizeRoleSet(["support_agent"]);
    const supportApps = authorizedAppsForRoles(supportRoles);
    const supportEscalation = resolveDestinationForUser({
      authorizedApps: supportApps,
      primaryApp: primaryAppForUser(supportApps),
      appOrigins,
      requestedApp: "admin",
      requestedPath: "/admin/payouts",
    });
    expect(supportEscalation.app).toBe("support");
    expect(supportEscalation.origin).toBe("https://support.stayco.app");

    // Open-redirect and spoofed subdomain rejections
    expect(isAllowedAppOrigin("https://stayco.app")).toBe(true);
    expect(isAllowedAppOrigin("https://host.stayco.app")).toBe(true);
    expect(isAllowedAppOrigin("https://stayco.app.evil.com")).toBe(false);
    expect(isAllowedAppOrigin("http://stayco.app")).toBe(false);
    expect(sanitizeRelativePath("//evil.com/phish")).toBe("");
    expect(sanitizeRelativePath("https://evil.com")).toBe("");
    expect(sanitizeRelativePath("/host/bookings?status=confirmed")).toBe(
      "/host/bookings?status=confirmed",
    );
  });
});
