import { expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({ call: vi.fn(), names: [] as string[] }));
vi.mock("@/lib/firebase", () => ({ firebaseFunctions: {} }));
vi.mock("firebase/functions", () => ({
  httpsCallable: (_: unknown, name: string) => {
    api.names.push(name);
    return api.call;
  },
}));
import { startIndividualBooking } from "./individualBookingService";

it("creates a named-unit hold before starting payment and preserves the retry key", async () => {
  api.call.mockResolvedValueOnce({ data: { bookingId: "unit-booking" } }).mockResolvedValueOnce({
    data: { bookingId: "unit-booking", orderId: "order", amount: 216000 },
  });
  const input = {
    propertyId: "property",
    unitId: "cottage-1",
    unitTypeId: "cottages",
    checkIn: "2030-01-10",
    checkOut: "2030-01-12",
    guests: 2,
    idempotencyKey: "same-key",
    guestDetails: { fullName: "Test Guest", email: "guest@example.test", phone: "1234567890" },
  };
  expect(await startIndividualBooking(input)).toMatchObject({
    bookingId: "unit-booking",
    orderId: "order",
  });
  expect(api.names).toEqual(["individualBooking", "individualBooking"]);
  expect(api.call).toHaveBeenNthCalledWith(1, {
    action: "create",
    input: { ...input, acceptedTerms: true, acceptedCancellation: true },
  });
  expect(api.call).toHaveBeenNthCalledWith(2, {
    action: "startPayment",
    input: { bookingId: "unit-booking" },
  });
});
