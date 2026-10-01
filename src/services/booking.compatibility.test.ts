import { beforeEach, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({ call: vi.fn(), names: [] as string[] }));
vi.mock("@/lib/firebase", () => ({ firebaseFunctions: {}, isFirebaseConfigured: true }));
vi.mock("firebase/functions", () => ({
  httpsCallable: (_: unknown, name: string) => {
    api.names.push(name);
    return api.call;
  },
}));
import { startBooking, decideBookingRequest, verifyBookingPayment } from "./bookingService";
beforeEach(() => {
  api.call.mockReset();
  api.names.length = 0;
});
it("preserves property-only booking requests without a unit selection", async () => {
  const input = {
    propertyId: "legacy",
    checkIn: "2026-10-02",
    checkOut: "2026-10-03",
    guests: 2,
    guestDetails: { fullName: "Guest", email: "guest@example.com", phone: "+919876543210" },
  };
  api.call.mockResolvedValue({ data: { bookingId: "booking", mode: "request" } });
  expect(await startBooking(input)).toEqual({ bookingId: "booking", mode: "request" });
  expect(api.names).toEqual(["createBooking"]);
  expect(api.call).toHaveBeenCalledWith({
    ...input,
    acceptedTerms: true,
    acceptedCancellation: true,
  });
});
it.each(["accept", "reject"] as const)("preserves owner %s command", async (decision) => {
  api.call.mockResolvedValue({ data: { bookingId: "booking", status: "owner_accepted" } });
  await decideBookingRequest({ bookingId: "booking", decision });
  expect(api.names).toEqual(["decideBookingRequest"]);
  expect(api.call).toHaveBeenCalledWith({ bookingId: "booking", decision });
});
it("preserves Razorpay verification identifiers and signature", async () => {
  const input = {
    bookingId: "booking",
    razorpayOrderId: "order",
    razorpayPaymentId: "payment",
    razorpaySignature: "signature",
  };
  api.call.mockResolvedValue({ data: { bookingId: "booking", status: "payment_processing" } });
  expect(await verifyBookingPayment(input)).toEqual({
    bookingId: "booking",
    status: "payment_processing",
  });
  expect(api.names).toEqual(["verifyBookingPayment"]);
  expect(api.call).toHaveBeenCalledWith(input);
});
