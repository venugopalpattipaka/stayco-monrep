import { randomUUID } from "node:crypto";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { IndividualBookingService, type UnitPaymentGateway } from "../src/individualBooking";
import { memoryFirestore } from "./memoryFirestore";
import { InventoryService } from "../src/inventoryService";

const host = process.env.FIRESTORE_EMULATOR_HOST;
if (host && !/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host))
  throw new Error("Unit MVP tests require a local loopback FIRESTORE_EMULATOR_HOST.");
const projectId = process.env.GCLOUD_PROJECT || "demo-stayo-rules-test";
const app = host ? initializeApp({ projectId }, "unit-mvp-tests") : null;
afterAll(async () => {
  if (app) await deleteApp(app);
});

for (const mode of ["memory", "emulator"] as const) {
  describe.skipIf(mode === "emulator" && !host)(`individual MVP (${mode})`, () => {
    let db: Firestore;
    let now: number;
    let propertyId: string;
    let unitTypeId: string;
    let unitId: string;
    let amount: number;
    let orderId: string;
    let orderCalls: number;
    let refundCalls: number;
    let failOrder: boolean;
    let failRefund: boolean;
    let paymentStatus: string;
    let gateway: UnitPaymentGateway;
    let service: IndividualBookingService;
    const actor = { uid: "guest", role: "guest" };
    const worker = () =>
      new IndividualBookingService(db, { uid: "worker", role: "super_admin" }, gateway, () => now);
    const request = () => ({
      propertyId,
      unitTypeId,
      unitId,
      guests: 2,
      checkIn: "2030-01-10",
      checkOut: "2030-01-12",
      idempotencyKey: randomUUID(),
      acceptedTerms: true as const,
      acceptedCancellation: true as const,
      guestDetails: { fullName: "Test Guest", email: "guest@example.test", phone: "1234567890" },
    });
    const read = async (path: string) => (await db.doc(path).get()).data();
    const day = () => `unitInventoryDays/${propertyId}_${unitTypeId}_${unitId}_2030-01-10`;
    const paid = async () => {
      const created = await service.create(request());
      await service.startPayment(created.bookingId);
      await service.confirm(created.bookingId, orderId, "pay_test");
      return created.bookingId;
    };
    beforeEach(async () => {
      process.env.APP_BASE_URL = "https://stayo-staging.web.app";
      db =
        mode === "emulator" && app
          ? getFirestore(app)
          : (memoryFirestore() as unknown as Firestore);
      now = Date.UTC(2030, 0, 1);
      propertyId = `p${randomUUID()}`;
      unitTypeId = `t${randomUUID()}`;
      unitId = `u${randomUUID()}`;
      amount = 0;
      orderId = `order_${randomUUID()}`;
      orderCalls = 0;
      refundCalls = 0;
      failOrder = false;
      failRefund = false;
      paymentStatus = "captured";
      gateway = {
        async createOrder(_bookingId, value) {
          orderCalls++;
          amount = value;
          if (failOrder) throw new Error("ambiguous provider timeout");
          return { id: orderId, amount, currency: "INR" };
        },
        async fetchPayment(id) {
          return { id, order_id: orderId, status: paymentStatus, amount, currency: "INR" };
        },
        async refund() {
          refundCalls++;
          if (failRefund) throw new Error("ambiguous refund timeout");
          return { id: "refund_test", status: "processed" };
        },
        async fetchRefund() {
          return { id: "refund_test", status: "processed" };
        },
      };
      service = new IndividualBookingService(db, actor, gateway, () => now);
      await db.doc("users/guest").set({ role: "guest" });
      await db.doc("users/owner").set({ role: "owner" });
      await db.doc(`properties/${propertyId}`).set({
        ownerId: "owner",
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
        pricePerNight: 1000,
      });
      await db
        .doc(`propertyUnits/${unitId}`)
        .set({ propertyId, unitTypeId, name: "Cottage 1", maxGuests: 4, status: "available" });
    });
    it("creates in-app confirmation notifications for guest and owner exactly once", async () => {
      const bookingId = await paid();
      await service.confirm(bookingId, orderId, "pay_test");
      const notifications = await db
        .collection("notifications")
        .where("bookingId", "==", bookingId)
        .get();
      const recipients = notifications.docs.map((document) => document.get("userId")).sort();
      expect(recipients).toEqual(["guest", "owner"]);
    });
    it("creates an atomic server-priced 15-minute hold and reuses its booking ID", async () => {
      const input = request();
      const result = await service.create(input);
      expect(await service.create(input)).toEqual(result);
      expect((await read(`bookings/${result.bookingId}`))?.holdExpiresAt.toMillis()).toBe(
        now + 900000,
      );
      expect(await read(`bookings/${result.bookingId}`)).toMatchObject({
        totalAmount: 2100,
        status: "payment_pending",
        guestCount: 2,
      });
      expect(await read(day())).toMatchObject({ heldQuantity: 1, bookedQuantity: 0 });
    });
    it("deduplicates confirmation notifications through the captured-webhook worker path", async () => {
      const { bookingId } = await service.create(request());
      await service.startPayment(bookingId);
      await worker().confirm(bookingId, orderId, "pay_test");
      await worker().confirm(bookingId, orderId, "pay_test");
      await service.confirm(bookingId, orderId, "pay_test");
      const rows = await db.collection("notifications").where("bookingId", "==", bookingId).get();
      expect(rows.docs.map((row) => row.get("userId")).sort()).toEqual(["guest", "owner"]);
      expect(await read(day())).toMatchObject({ heldQuantity: 0, bookedQuantity: 1 });
    });
    it("rejects disabled flags, quantity types, and client prices", async () => {
      await expect(service.create({ ...request(), totalAmount: 1 })).rejects.toThrow();
      await db.doc(`properties/${propertyId}`).update({ individualUnitBookingEnabled: false });
      await expect(service.create(request())).rejects.toThrow();
      await db.doc(`properties/${propertyId}`).update({ individualUnitBookingEnabled: true });
      await db.doc(`unitTypes/${unitTypeId}`).update({ inventoryMode: "quantity", quantity: 10 });
      await expect(service.create(request())).rejects.toThrow();
    });
    it("rejects legacy property blocks and invalid unit relationships", async () => {
      await db.doc(`availabilityDays/${propertyId}_2030-01-10`).set({ status: "booked" });
      await expect(service.create(request())).rejects.toThrow();
      await db.doc(`availabilityDays/${propertyId}_2030-01-10`).set({ status: "available" });
      await db.doc(`propertyUnits/${unitId}`).update({ propertyId: "another" });
      await expect(service.create(request())).rejects.toThrow();
    });
    it("reuses a payment order and confirms idempotently", async () => {
      const { bookingId } = await service.create(request());
      const order = await service.startPayment(bookingId);
      expect(await service.startPayment(bookingId)).toEqual(order);
      expect(orderCalls).toBe(1);
      await service.confirm(bookingId, orderId, "pay_test");
      await worker().confirm(bookingId, orderId, "pay_test");
      expect(await read(day())).toMatchObject({ heldQuantity: 0, bookedQuantity: 1 });
      expect(await read(`bookings/${bookingId}`)).toMatchObject({
        status: "confirmed",
        paymentStatus: "paid",
      });
    });
    it("requires captured payment and exact amount/order", async () => {
      const { bookingId } = await service.create(request());
      await service.startPayment(bookingId);
      paymentStatus = "authorized";
      await expect(service.confirm(bookingId, orderId, "pay_test")).rejects.toThrow();
      paymentStatus = "captured";
      amount--;
      await expect(service.confirm(bookingId, orderId, "pay_test")).rejects.toThrow();
      amount++;
      await expect(service.confirm(bookingId, "wrong", "pay_test")).rejects.toThrow();
      expect((await read(`bookings/${bookingId}`))?.status).toBe("payment_processing");
    });
    it("does not retry an ambiguous provider order", async () => {
      const { bookingId } = await service.create(request());
      failOrder = true;
      await expect(service.startPayment(bookingId)).rejects.toThrow();
      await expect(service.startPayment(bookingId)).rejects.toThrow();
      expect(orderCalls).toBe(1);
    });
    it("recovers or resets stuck creating order when gateway supports receipt lookup", async () => {
      let existingReceiptOrder: { id: string; amount: number; currency: string } | null = null;
      gateway.findOrderByReceipt = async () => existingReceiptOrder;

      const { bookingId } = await service.create(request());
      failOrder = true;
      await expect(service.startPayment(bookingId)).rejects.toThrow("ambiguous provider timeout");
      expect((await read(`bookings/${bookingId}`))?.orderState).toBeNull();

      failOrder = false;
      const recovered = await service.startPayment(bookingId);
      expect(recovered.orderId).toBe(orderId);
      expect(orderCalls).toBe(2);

      // Simulate a stuck "creating" state where Razorpay already created the order on receipt.
      await db.doc(`bookings/${bookingId}`).update({
        razorpayOrderId: null,
        orderState: "creating",
      });
      existingReceiptOrder = { id: orderId, amount, currency: "INR" };
      const reconciled = await service.startPayment(bookingId);
      expect(reconciled.orderId).toBe(orderId);
      expect(orderCalls).toBe(2);
    });
    it("retries payment verification after a transient fetch error", async () => {
      const { bookingId } = await service.create(request());
      await service.startPayment(bookingId);
      const fetch = gateway.fetchPayment;
      gateway.fetchPayment = async () => {
        throw new Error("temporary provider failure");
      };
      await expect(worker().confirm(bookingId, orderId, "pay_test")).rejects.toThrow();
      expect((await read(`bookings/${bookingId}`))?.status).toBe("payment_processing");
      gateway.fetchPayment = fetch;
      await worker().confirm(bookingId, orderId, "pay_test");
      expect((await read(`bookings/${bookingId}`))?.status).toBe("confirmed");
    });
    it("uses the saved cancellation policy rather than later property edits", async () => {
      const id = await paid();
      await db.doc(`properties/${propertyId}`).update({ cancellationPolicy: "strict" });
      now = Date.parse("2030-01-09T14:00:00+05:30");
      expect((await service.cancel(id, true)).refundAmount).toBe(105000);
    });
    it("expires only at the deadline and releases once", async () => {
      const { bookingId } = await service.create(request());
      now += 899999;
      await worker().expire(bookingId);
      expect((await read(day()))?.heldQuantity).toBe(1);
      now++;
      await worker().expire(bookingId);
      await worker().expire(bookingId);
      expect((await read(day()))?.heldQuantity).toBe(0);
      expect((await read(`bookings/${bookingId}`))?.status).toBe("expired");
    });
    it("refunds payment arriving exactly at expiry boundary before scheduled expiry runs", async () => {
      const { bookingId } = await service.create(request());
      await service.startPayment(bookingId);
      now += 900000;
      const outcome = await worker().confirm(bookingId, orderId, "pay_boundary");
      expect(outcome).toEqual({ bookingId, status: "refund_pending" });
      await worker().expire(bookingId);
      await worker().confirm(bookingId, orderId, "pay_boundary");
      expect(await read(day())).toMatchObject({ heldQuantity: 0, bookedQuantity: 0 });
      expect(await read(`bookings/${bookingId}`)).toMatchObject({
        status: "refund_pending",
        paymentStatus: "paid",
        razorpayPaymentId: "pay_boundary",
      });
      await worker().processRefund(bookingId);
      await worker().processRefund(bookingId);
      expect(refundCalls).toBe(1);
      expect((await read(`bookings/${bookingId}`))?.status).toBe("refunded");
    });
    it("preserves confirmed booking when confirmation wins right before expiry", async () => {
      const { bookingId } = await service.create(request());
      await service.startPayment(bookingId);
      now += 899999;
      const outcome = await service.confirm(bookingId, orderId, "pay_ontime");
      expect(outcome).toEqual({ bookingId, status: "confirmed" });
      now += 1;
      await worker().expire(bookingId);
      expect(await read(day())).toMatchObject({ heldQuantity: 0, bookedQuantity: 1 });
      expect(await read(`bookings/${bookingId}`)).toMatchObject({
        status: "confirmed",
        paymentStatus: "paid",
      });
    });
    it("rolls back partial multi-unit hold when one unit hold expires before confirmation", async () => {
      const secondUnitId = `u${randomUUID()}`;
      await db.doc(`propertyUnits/${secondUnitId}`).set({
        propertyId,
        unitTypeId,
        name: "Cottage 2",
        maxGuests: 4,
        status: "available",
      });
      const multi = await service.createMultiple({
        propertyId,
        checkIn: "2030-01-10",
        checkOut: "2030-01-12",
        guests: 2,
        unitSelections: [
          { unitTypeId, unitId },
          { unitTypeId, unitId: secondUnitId },
        ],
        idempotencyKey: randomUUID(),
        acceptedTerms: true,
        acceptedCancellation: true,
        guestDetails: { fullName: "Test Guest", email: "guest@example.test", phone: "1234567890" },
      });
      await service.startPayment(multi.bookingId);
      const allocIds = (await read(`bookings/${multi.bookingId}`))
        ?.allocationBookingIds as string[];
      await db
        .doc(`inventoryAllocations/${allocIds[1]}_${unitTypeId}_${secondUnitId}_2030-01-10`)
        .update({ status: "expired" });
      await db
        .doc(`inventoryAllocations/${allocIds[1]}_${unitTypeId}_${secondUnitId}_2030-01-11`)
        .update({ status: "expired" });
      await db.doc(`inventoryHolds/${allocIds[1]}`).update({ status: "expired" });
      await db
        .doc(`unitInventoryDays/${propertyId}_${unitTypeId}_${secondUnitId}_2030-01-10`)
        .update({ heldQuantity: 0 });
      await db
        .doc(`unitInventoryDays/${propertyId}_${unitTypeId}_${secondUnitId}_2030-01-11`)
        .update({ heldQuantity: 0 });

      const outcome = await worker().confirm(multi.bookingId, orderId, "pay_multi_late");
      expect(outcome).toEqual({ bookingId: multi.bookingId, status: "refund_pending" });
      expect((await read(day()))?.bookedQuantity).toBe(0);
      expect(
        (await read(`unitInventoryDays/${propertyId}_${unitTypeId}_${secondUnitId}_2030-01-10`))
          ?.bookedQuantity,
      ).toBe(0);
      await worker().processRefund(multi.bookingId);
      expect(refundCalls).toBe(1);
    });
    it("refunds late capture without confirming or taking reallocated inventory", async () => {
      const { bookingId } = await service.create(request());
      await service.startPayment(bookingId);
      now += 900000;
      await worker().expire(bookingId);
      await service.create(request());
      expect((await worker().confirm(bookingId, orderId, "pay_late")).status).toBe(
        "refund_pending",
      );
      await worker().confirm(bookingId, orderId, "pay_late");
      await worker().processRefund(bookingId);
      await worker().processRefund(bookingId);
      expect(refundCalls).toBe(1);
      expect((await read(day()))?.heldQuantity).toBe(1);
      expect((await read(`bookings/${bookingId}`))?.status).toBe("refunded");
    });
    it("cancels, releases, and refunds only once", async () => {
      const id = await paid();
      const preview = await service.cancel(id, true);
      expect(preview.refundAmount).toBe(210000);
      expect((await read(day()))?.bookedQuantity).toBe(1);
      await service.cancel(id);
      await service.cancel(id);
      await worker().processRefund(id);
      await worker().processRefund(id);
      expect(refundCalls).toBe(1);
      expect((await read(day()))?.bookedQuantity).toBe(0);
    });
    it("keeps uncertain refunds for reconciliation without a second charge reversal", async () => {
      const id = await paid();
      await service.cancel(id);
      failRefund = true;
      await expect(worker().processRefund(id)).rejects.toThrow();
      await worker().processRefund(id);
      expect(refundCalls).toBe(1);
      expect((await read(`unitRefunds/${id}`))?.status).toBe("submitting");
    });
    it("enforces guest/owner/admin cancellation permissions", async () => {
      const id = await paid();
      const other = new IndividualBookingService(
        db,
        { uid: "other", role: "owner" },
        gateway,
        () => now,
      );
      await expect(other.cancel(id)).rejects.toMatchObject({ code: "permission-denied" });
      const owner = new IndividualBookingService(
        db,
        { uid: "owner", role: "owner" },
        gateway,
        () => now,
      );
      expect((await owner.cancel(id)).refundAmount).toBe(210000);
    });
    it("can cancel existing bookings after the feature and unit are disabled", async () => {
      const id = await paid();
      await db.doc(`properties/${propertyId}`).update({ individualUnitBookingEnabled: false });
      await db.doc(`unitTypes/${unitTypeId}`).update({ bookingEnabled: false, status: "inactive" });
      await db.doc(`propertyUnits/${unitId}`).update({ status: "maintenance" });
      await service.cancel(id);
      expect((await read(day()))?.bookedQuantity).toBe(0);
    });
    it("enforces 5% <= ₹7,500/unit/night and 18% > ₹7,500/unit/night regardless of property taxPercent", async () => {
      await db.doc(`properties/${propertyId}`).update({ taxPercent: 8 });
      await db.doc(`unitTypes/${unitTypeId}`).update({ pricePerNight: 8000 });
      const luxury = await service.create(request());
      expect(await read(`bookings/${luxury.bookingId}`)).toMatchObject({
        totalAmount: 18880,
        quote: {
          accommodation: 16000,
          taxPercent: 18,
          taxes: 2880,
        },
      });

      const budgetTypeId = `t${randomUUID()}`;
      const unitA = `u${randomUUID()}`;
      const unitB = `u${randomUUID()}`;
      await db.doc(`unitTypes/${budgetTypeId}`).set({
        propertyId,
        inventoryMode: "individual_units",
        bookingEnabled: true,
        status: "active",
        maxGuests: 3,
        baseGuests: 2,
        pricePerNight: 6000,
      });
      await db.doc(`propertyUnits/${unitA}`).set({
        propertyId,
        unitTypeId: budgetTypeId,
        name: "Budget A",
        maxGuests: 3,
        status: "available",
      });
      await db.doc(`propertyUnits/${unitB}`).set({
        propertyId,
        unitTypeId: budgetTypeId,
        name: "Budget B",
        maxGuests: 3,
        status: "available",
      });
      const multi = await service.createMultiple({
        propertyId,
        guests: 2,
        checkIn: "2030-01-15",
        checkOut: "2030-01-16",
        idempotencyKey: randomUUID(),
        acceptedTerms: true,
        acceptedCancellation: true,
        guestDetails: request().guestDetails,
        unitSelections: [
          { unitId: unitA, unitTypeId: budgetTypeId },
          { unitId: unitB, unitTypeId: budgetTypeId },
        ],
      });
      expect(await read(`bookings/${multi.bookingId}`)).toMatchObject({
        totalAmount: 12600,
        quote: [
          expect.objectContaining({ accommodation: 6000, taxPercent: 5, taxes: 300 }),
          expect.objectContaining({ accommodation: 6000, taxPercent: 5, taxes: 300 }),
        ],
      });
    });
    if (mode === "emulator") {
      it("books distinct units independently", async () => {
        const second = `u${randomUUID()}`;
        await db
          .doc(`propertyUnits/${second}`)
          .set({ propertyId, unitTypeId, name: "Cottage 2", maxGuests: 4, status: "available" });
        const results = await Promise.all([
          service.create(request()),
          service.create({ ...request(), unitId: second }),
        ]);
        expect(results[0].bookingId).not.toBe(results[1].bookingId);
      }, 30000);
      it("serializes an owner block against a guest hold", async () => {
        const inventory = new InventoryService(db, { uid: "owner", role: "owner" }, () => now);
        const results = await Promise.allSettled([
          service.create(request()),
          inventory.blockInventoryDates({
            propertyId,
            unitTypeId,
            unitId,
            quantity: 1,
            checkIn: "2030-01-10",
            checkOut: "2030-01-12",
            blockId: randomUUID(),
            reason: "Owner block",
          }),
        ]);
        expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
        const value = await read(day());
        expect(Number(value?.heldQuantity ?? 0) + Number(value?.blockedQuantity ?? 0)).toBe(1);
      }, 30000);
      it("serializes competing guests for the same unit", async () => {
        const results = await Promise.allSettled(
          Array.from({ length: 5 }, () => service.create(request())),
        );
        expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
        expect((await read(day()))?.heldQuantity).toBe(1);
      }, 30000);
      it("deduplicates concurrent identical hold requests", async () => {
        const input = request();
        const results = await Promise.all(Array.from({ length: 4 }, () => service.create(input)));
        expect(new Set(results.map((result) => result.bookingId)).size).toBe(1);
        expect((await read(day()))?.heldQuantity).toBe(1);
      }, 30000);
      it("settles confirmation versus expiry at the deadline without overbooking", async () => {
        const { bookingId } = await service.create(request());
        await service.startPayment(bookingId);
        now += 900000;
        await Promise.all([
          worker().confirm(bookingId, orderId, "pay_test"),
          worker().expire(bookingId),
        ]);
        expect(await read(day())).toMatchObject({ heldQuantity: 0, bookedQuantity: 0 });
        expect(await read(`bookings/${bookingId}`)).toMatchObject({
          status: "refund_pending",
          paymentStatus: "paid",
          razorpayPaymentId: "pay_test",
        });
        await Promise.all([worker().processRefund(bookingId), worker().processRefund(bookingId)]);
        expect(refundCalls).toBe(1);
        expect((await read(`bookings/${bookingId}`))?.status).toBe("refunded");
      }, 30000);
      it("never creates duplicate confirmed bookings or negative inventory across deadline races and new bookings", async () => {
        const first = await service.create(request());
        await service.startPayment(first.bookingId);
        now += 900000;
        await Promise.all([
          worker().confirm(first.bookingId, orderId, "pay_first_late"),
          worker().expire(first.bookingId),
        ]);
        const second = await new IndividualBookingService(
          db,
          { uid: "guest-2", role: "guest" },
          gateway,
          () => now,
        ).create({ ...request(), idempotencyKey: randomUUID() });
        const secondOrder = await new IndividualBookingService(
          db,
          { uid: "guest-2", role: "guest" },
          gateway,
          () => now,
        ).startPayment(second.bookingId);
        await worker().confirm(second.bookingId, secondOrder.orderId, "pay_second");

        const dayState = await read(day());
        expect(Number(dayState?.heldQuantity ?? 0)).toBeGreaterThanOrEqual(0);
        expect(Number(dayState?.bookedQuantity ?? 0)).toBe(1);
        const confirmedForUnit = await db
          .collection("bookings")
          .where("unitId", "==", unitId)
          .where("status", "==", "confirmed")
          .get();
        expect(confirmedForUnit.size).toBe(1);
        expect(confirmedForUnit.docs[0].id).toBe(second.bookingId);
      }, 30000);
      it("settles cancellation versus payment and creates one refund", async () => {
        const { bookingId } = await service.create(request());
        await service.startPayment(bookingId);
        await Promise.all([
          worker().confirm(bookingId, orderId, "pay_test"),
          service.cancel(bookingId),
        ]);
        expect(await read(day())).toMatchObject({ heldQuantity: 0, bookedQuantity: 0 });
        expect((await read(`bookings/${bookingId}`))?.status).toBe("refund_pending");
        await Promise.all([worker().processRefund(bookingId), worker().processRefund(bookingId)]);
        expect(refundCalls).toBe(1);
      }, 30000);
    }
  });
}
