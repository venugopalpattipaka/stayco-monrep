import { describe, expect, it } from "vitest";
import { loadAuthorizedBookingInvoice } from "../src/individualBookingApi.js";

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

  const db = {
    doc,
    runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => {
      const tx = {
        get: async (ref: { path: string }) => makeSnap(ref.path),
        set: (ref: { path: string }, data: Record<string, unknown>, opts?: { merge?: boolean }) => {
          const prev = opts?.merge ? (store.get(ref.path) ?? {}) : {};
          store.set(ref.path, { ...prev, ...data });
        },
      };
      return fn(tx);
    },
  };

  return { db: db as unknown as FirebaseFirestore.Firestore, store };
}

describe("loadAuthorizedBookingInvoice backend security & idempotency", () => {
  it("rejects unauthenticated and unauthorized guest access", async () => {
    const { db } = createInMemoryDb({
      "bookings/bk_1": {
        guestId: "guest_owner",
        ownerId: "host_1",
        propertyId: "prop_1",
        status: "confirmed",
        paymentStatus: "paid",
        totalAmount: 10500,
      },
    });

    await expect(
      loadAuthorizedBookingInvoice(db, { uid: "", role: "guest" }, "bk_1"),
    ).rejects.toMatchObject({ code: "unauthenticated" });

    await expect(
      loadAuthorizedBookingInvoice(db, { uid: "other_guest", role: "guest" }, "bk_1"),
    ).rejects.toMatchObject({ code: "permission-denied" });

    await expect(
      loadAuthorizedBookingInvoice(db, { uid: "guest_owner", role: "guest" }, "missing_bk"),
    ).rejects.toMatchObject({ code: "not-found" });
  });

  it("issues an immutable invoice number idempotently once paid and strips internal commission/codes", async () => {
    const { db, store } = createInMemoryDb({
      "bookings/bk_paid": {
        bookingReference: "STO-ABC123",
        guestId: "guest_1",
        ownerId: "host_1",
        propertyId: "prop_1",
        status: "confirmed",
        paymentStatus: "paid",
        confirmedAt: "2026-12-20T12:00:00.000Z",
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
        totalAmount: 12600,
        currency: "INR",
        commissionPercent: 0,
        commissionAmount: 0,
        hostNetAmount: 12600,
        guestDetails: { fullName: "Guest One" },
      },
      "properties/prop_1": {
        name: "Palm Grove",
        address: "Beach Road",
        city: "Alibaug",
        state: "Maharashtra",
        postcode: "402201",
      },
      "payments/bk_paid": {
        status: "paid",
        razorpayOrderId: "order_123",
        razorpayPaymentId: "pay_123",
        amount: 1260000,
        amountRupees: 12600,
      },
      "users/guest_1": {
        email: "guest1@example.com",
        mobileNumber: "+919876543210",
      },
    });

    const first = await loadAuthorizedBookingInvoice(
      db,
      { uid: "guest_1", role: "guest" },
      "bk_paid",
    );
    expect(first.booking.invoiceNumber).toBe("STAYCO-INV-2026-TOABC123");
    expect(first.booking.guestDetails.email).toBe("guest1@example.com");
    expect(first.booking.guestDetails.phone).toBe("+919876543210");
    expect((first.booking as Record<string, unknown>).commissionAmount).toBeUndefined();
    expect((first.booking as Record<string, unknown>).hostNetAmount).toBeUndefined();

    const persisted = store.get("invoices/bk_paid");
    expect(persisted?.invoiceNumber).toBe("STAYCO-INV-2026-TOABC123");

    const second = await loadAuthorizedBookingInvoice(
      db,
      { uid: "guest_1", role: "guest" },
      "bk_paid",
    );
    expect(second.booking.invoiceNumber).toBe(first.booking.invoiceNumber);
  });

  it("withholds tax invoice numbers for unpaid pending bookings and surfaces unitRefunds safely", async () => {
    const { db } = createInMemoryDb({
      "bookings/bk_unpaid": {
        bookingReference: "STO-UNPAID",
        guestId: "guest_1",
        ownerId: "host_1",
        propertyId: "prop_1",
        status: "payment_pending",
        paymentStatus: "pending",
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
        totalAmount: 5250,
      },
      "bookings/bk_refund": {
        bookingReference: "STO-REF1",
        guestId: "guest_1",
        ownerId: "host_1",
        propertyId: "prop_1",
        status: "refund_pending",
        paymentStatus: "paid",
        invoiceNumber: "STAYCO-INV-2026-EXREF1",
        refundAmount: 525000,
        checkIn: "2027-01-15",
        checkOut: "2027-01-17",
        totalAmount: 5250,
      },
      "unitRefunds/bk_refund": {
        status: "submitted",
        amount: 525000,
        refundId: "rfnd_test_55",
        providerStatus: "pending",
      },
    });

    const unpaid = await loadAuthorizedBookingInvoice(
      db,
      { uid: "guest_1", role: "guest" },
      "bk_unpaid",
    );
    expect(unpaid.booking.invoiceNumber).toBeNull();

    const refunded = await loadAuthorizedBookingInvoice(
      db,
      { uid: "guest_1", role: "guest" },
      "bk_refund",
    );
    expect(refunded.booking.invoiceNumber).toBe("STAYCO-INV-2026-EXREF1");
    expect(refunded.refund?.refundId).toBe("rfnd_test_55");
    expect(refunded.refund?.status).toBe("submitted");
  });
});
