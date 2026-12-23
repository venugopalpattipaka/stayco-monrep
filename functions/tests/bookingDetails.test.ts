import { describe, expect, it } from "vitest";
import { loadAuthorizedBookingDetails } from "../src/individualBookingApi.js";

function createInMemoryDb(seed: Record<string, Record<string, unknown>>) {
  const store = new Map<string, Record<string, unknown>>(
    Object.entries(seed).map(([path, value]) => [path, { ...value }]),
  );

  const makeSnap = (path: string) => {
    const data = store.get(path);
    return {
      id: path.split("/").pop() ?? "",
      exists: Boolean(data),
      data: () => (data ? { ...data } : undefined),
    };
  };

  const doc = (path: string) => ({
    path,
    get: async () => makeSnap(path),
  });

  const collection = (name: string) => {
    let filterField = "";
    let filterValue: unknown;
    const query = {
      where: (field: string, _op: string, value: unknown) => {
        filterField = field;
        filterValue = value;
        return query;
      },
      limit: () => query,
      get: async () => {
        const docs = Array.from(store.entries())
          .filter(([path, data]) => {
            if (!path.startsWith(`${name}/`)) return false;
            return filterField ? data[filterField] === filterValue : true;
          })
          .map(([path, data]) => ({
            id: path.split("/").pop() ?? "",
            exists: true,
            data: () => ({ ...data }),
          }));
        return { empty: docs.length === 0, docs };
      },
    };
    return query;
  };

  const db = { doc, collection };
  return { db: db as unknown as FirebaseFirestore.Firestore, store };
}

describe("loadAuthorizedBookingDetails backend security & dynamic aggregation", () => {
  it("enforces authentication, ownership, and missing-booking guards", async () => {
    const { db } = createInMemoryDb({
      "bookings/bk_sec_1": {
        guestId: "guest_1",
        ownerId: "host_1",
        propertyId: "prop_1",
        status: "confirmed",
        paymentStatus: "paid",
        totalAmount: 9500,
      },
    });

    await expect(
      loadAuthorizedBookingDetails(db, { uid: "", role: "guest" }, "bk_sec_1"),
    ).rejects.toMatchObject({ code: "unauthenticated" });

    await expect(
      loadAuthorizedBookingDetails(db, { uid: "stranger_99", role: "guest" }, "bk_sec_1"),
    ).rejects.toMatchObject({ code: "permission-denied" });

    await expect(
      loadAuthorizedBookingDetails(db, { uid: "guest_1", role: "guest" }, "missing_bk"),
    ).rejects.toMatchObject({ code: "not-found" });
  });

  it("hydrates dynamic booking, property, payment, refund, contact, and sorted events without mutating invoices or leaking host payout splits", async () => {
    const { db, store } = createInMemoryDb({
      "bookings/bk_full": {
        bookingReference: "STO-202612-8811",
        guestId: "guest_1",
        ownerId: "host_1",
        propertyId: "prop_villa",
        status: "refund_pending",
        paymentStatus: "refund_pending",
        checkIn: "2027-02-10",
        checkOut: "2027-02-12",
        totalAmount: 18400,
        currency: "INR",
        createdAt: "2026-12-20T09:00:00.000Z",
        confirmedAt: "2026-12-20T09:05:00.000Z",
        cancelledAt: "2026-12-22T11:30:00.000Z",
        commissionPercent: 0,
        commissionAmount: 0,
        hostNetAmount: 18400,
        cancellationPolicySnapshot: {
          name: "moderate",
          checkInTime: "13:00",
          tiers: [{ hoursBeforeCheckIn: 168, refundPercent: 100 }],
        },
        guestDetails: { fullName: "Aarav Rao" },
      },
      "properties/prop_villa": {
        title: "Hilltop Retreat",
        propertyType: "villa",
        address: "Lane 4",
        city: "Lonavala",
        state: "Maharashtra",
        postcode: "410401",
        country: "India",
        amenities: ["Wi-Fi", "Pool"],
      },
      "users/host_1": {
        mobileNumber: "+91 9820011223",
        email: "host@hilltop.test",
      },
      "users/guest_1": {
        email: "aarav@example.com",
        mobileNumber: "+91 9811122233",
      },
      "payments/bk_full": {
        status: "paid",
        method: "upi",
        razorpayOrderId: "order_991",
        razorpayPaymentId: "pay_991",
        amount: 1840000,
        amountRupees: 18400,
        updatedAt: "2026-12-20T09:05:00.000Z",
      },
      "unitRefunds/bk_full": {
        status: "submitted",
        amount: 920000,
        refundId: "rfnd_771",
        createdAt: "2026-12-22T11:31:00.000Z",
      },
      "bookingEvents/ev_2": {
        bookingId: "bk_full",
        type: "booking_confirmed",
        createdAt: "2026-12-20T09:05:00.000Z",
      },
      "bookingEvents/ev_1": {
        bookingId: "bk_full",
        type: "booking_created",
        createdAt: "2026-12-20T09:00:00.000Z",
      },
      "bookingCheckInCodes/bk_full": {
        code: "991234",
      },
    });

    const result = await loadAuthorizedBookingDetails(
      db,
      { uid: "guest_1", role: "guest" },
      "bk_full",
    );

    expect(result.booking.bookingReference).toBe("STO-202612-8811");
    expect(result.booking.guestDetails.email).toBe("aarav@example.com");
    expect((result.booking as Record<string, unknown>).commissionAmount).toBeUndefined();
    expect((result.booking as Record<string, unknown>).hostNetAmount).toBeUndefined();
    expect((result.booking as Record<string, unknown>).checkInCode).toBeUndefined();
    expect(store.has("invoices/bk_full")).toBe(false);

    expect(result.property?.propertyType).toBe("villa");
    expect(result.property?.amenities).toEqual(["Wi-Fi", "Pool"]);
    expect(result.contact).toEqual({
      propertyPhone: "+91 9820011223",
      propertyEmail: "host@hilltop.test",
    });
    expect(result.payment?.razorpayPaymentId).toBe("pay_991");
    expect(result.refund?.refundId).toBe("rfnd_771");
    expect(result.events.map((e) => e.type)).toEqual(["booking_created", "booking_confirmed"]);
  });

  it("permits authorized support staff to inspect booking details", async () => {
    const { db } = createInMemoryDb({
      "bookings/bk_staff": {
        guestId: "guest_1",
        ownerId: "host_1",
        propertyId: "prop_1",
        status: "confirmed",
        totalAmount: 5000,
      },
    });

    const result = await loadAuthorizedBookingDetails(
      db,
      { uid: "support_agent", role: "support" },
      "bk_staff",
    );
    expect(result.booking.id).toBe("bk_staff");
  });
});
