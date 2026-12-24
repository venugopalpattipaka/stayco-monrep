import { describe, expect, it, vi } from "vitest";
import { Timestamp } from "firebase-admin/firestore";
import { IndividualBookingService, type UnitPaymentGateway } from "../src/individualBooking.js";

function createFastPathDb(seed: Record<string, Record<string, unknown>>) {
  const store = new Map<string, Record<string, unknown>>(
    Object.entries(seed).map(([path, value]) => [path, { ...value }]),
  );
  let transactionCount = 0;

  const makeSnap = (path: string) => {
    const data = store.get(path);
    return {
      id: path.split("/").pop() ?? "",
      exists: Boolean(data),
      get: (field: string) => data?.[field],
      data: () => (data ? { ...data } : undefined),
    };
  };

  const doc = (path: string) => ({
    path,
    id: path.split("/").pop() ?? "",
    get: async () => makeSnap(path),
    update: async (patch: Record<string, unknown>) => {
      const prev = store.get(path) ?? {};
      store.set(path, { ...prev, ...patch });
    },
  });

  const collection = (name: string) => {
    const filters: Array<{ field: string; op: string; value: unknown }> = [];
    const query = {
      where: (field: string, op: string, value: unknown) => {
        filters.push({ field, op, value });
        return query;
      },
      limit: () => query,
      get: async () => {
        const docs = Array.from(store.entries())
          .filter(([path, data]) => {
            if (!path.startsWith(`${name}/`)) return false;
            return filters.every((f) => (f.op === "==" ? data[f.field] === f.value : true));
          })
          .map(([path, data]) => ({
            id: path.split("/").pop() ?? "",
            exists: true,
            get: (field: string) => data[field],
            data: () => ({ ...data }),
          }));
        return { empty: docs.length === 0, size: docs.length, docs };
      },
    };
    return query;
  };

  const batch = () => {
    const ops: Array<() => void> = [];
    return {
      update: (ref: { path: string }, patch: Record<string, unknown>) => {
        ops.push(() => {
          const prev = store.get(ref.path) ?? {};
          store.set(ref.path, { ...prev, ...patch });
        });
      },
      set: (ref: { path: string }, data: Record<string, unknown>) => {
        ops.push(() => {
          store.set(ref.path, { ...data });
        });
      },
      commit: async () => {
        ops.forEach((op) => op());
      },
    };
  };

  const db = {
    doc,
    collection,
    batch,
    getAll: async (...refs: Array<{ path: string }>) => refs.map((r) => makeSnap(r.path)),
    runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => {
      transactionCount += 1;
      const tx = {
        get: async (ref: { path: string }) => makeSnap(ref.path),
        getAll: async (...refs: Array<{ path: string }>) => refs.map((r) => makeSnap(r.path)),
        create: (ref: { path: string }, data: Record<string, unknown>) => {
          store.set(ref.path, { ...data });
        },
        set: (ref: { path: string }, data: Record<string, unknown>, opts?: { merge?: boolean }) => {
          const prev = opts?.merge ? (store.get(ref.path) ?? {}) : {};
          store.set(ref.path, { ...prev, ...data });
        },
        update: (ref: { path: string }, patch: Record<string, unknown>) => {
          const prev = store.get(ref.path) ?? {};
          store.set(ref.path, { ...prev, ...patch });
        },
        delete: (ref: { path: string }) => {
          store.delete(ref.path);
        },
      };
      return fn(tx);
    },
  };

  return {
    db: db as unknown as FirebaseFirestore.Firestore,
    store,
    getTransactionCount: () => transactionCount,
  };
}

describe("IndividualBookingService createWithPayment fast path", () => {
  it("creates hold and Razorpay order in a single transaction + batch write without a redundant second transaction", async () => {
    const createOrderSpy = vi.fn(async (_bookingId: string, amount: number) => ({
      id: "order_fast_123",
      amount,
      currency: "INR",
    }));
    const gateway: UnitPaymentGateway = {
      createOrder: createOrderSpy,
      fetchPayment: async () => ({
        id: "pay_1",
        order_id: "order_fast_123",
        status: "captured",
        amount: 525000,
        currency: "INR",
      }),
      refund: async () => ({ id: "rfnd_1", status: "processed" }),
    };

    const { db, store, getTransactionCount } = createFastPathDb({
      "properties/prop_fast": {
        name: "Fast Stay Villa",
        status: "published",
        approvalStatus: "approved",
        ownerId: "owner_1",
        bookingMode: "instant",
        individualUnitBookingEnabled: true,
        inventoryVersion: 2,
        cancellationPolicy: "moderate",
        checkIn: "14:00",
        checkOut: "11:00",
      },
      "propertyUnits/unit_fast": {
        propertyId: "prop_fast",
        unitTypeId: "type_fast",
        name: "Cottage 1",
        status: "available",
        maxGuests: 4,
        priceOverride: 5000,
      },
      "unitTypes/type_fast": {
        propertyId: "prop_fast",
        name: "Cottage",
        status: "active",
        bookingEnabled: true,
        inventoryMode: "individual_units",
        maxGuests: 4,
        pricePerNight: 5000,
        includedGuests: 2,
      },
      "users/owner_1": {
        mobileNumber: "+91 9876543210",
        email: "owner@fast.test",
      },
    });

    const service = new IndividualBookingService(
      db,
      { uid: "guest_fast", role: "guest" },
      gateway,
      () => Date.parse("2026-12-23T10:00:00.000Z"),
    );

    const input = {
      propertyId: "prop_fast",
      unitId: "unit_fast",
      unitTypeId: "type_fast",
      checkIn: "2027-01-20",
      checkOut: "2027-01-21",
      guests: 2,
      guestDetails: {
        fullName: "Ravi Kumar",
        email: "ravi@example.com",
        phone: "9876543210",
      },
      idempotencyKey: "11111111-1111-4111-8111-111111111111",
      acceptedTerms: true,
      acceptedCancellation: true,
    };

    const firstResult = await service.createWithPayment(input);
    expect(firstResult.orderId).toBe("order_fast_123");
    expect(firstResult.amount).toBe(525000);
    expect(createOrderSpy).toHaveBeenCalledTimes(1);
    // Critical latency invariant: only 1 transaction for fresh hold + payment claim!
    expect(getTransactionCount()).toBe(1);

    const storedBooking = store.get(`bookings/${firstResult.bookingId}`);
    expect(storedBooking?.razorpayOrderId).toBe("order_fast_123");
    expect(storedBooking?.orderState).toBe("ready");
    expect(storedBooking?.status).toBe("payment_processing");
    expect(storedBooking?.holdExpiresAt).toBeInstanceOf(Timestamp);
    expect(store.get(`payments/${firstResult.bookingId}`)?.razorpayOrderId).toBe("order_fast_123");

    // Idempotent retry returns existing ready order without creating a second Razorpay order
    const retryResult = await service.createWithPayment(input);
    expect(retryResult.orderId).toBe("order_fast_123");
    expect(createOrderSpy).toHaveBeenCalledTimes(1);
    expect(getTransactionCount()).toBe(2);
  });
});
