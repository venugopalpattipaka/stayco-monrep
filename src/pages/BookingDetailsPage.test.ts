// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
const state = vi.hoisted(() => ({
  booking: {} as Record<string, unknown>,
  user: { uid: "guest", email: "guest@example.com" },
}));
vi.mock("@/features/auth/AuthProvider", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@/lib/firebase", () => ({ firestore: {}, isFirebaseConfigured: true }));
vi.mock("firebase/firestore", () => ({
  doc: () => ({}),
  getDocFromCache: async () => ({ exists: () => false }),
  onSnapshot: (_ref: unknown, callback: (value: unknown) => void) => {
    callback({ id: "legacy-booking", exists: () => true, data: () => state.booking });
    return () => {};
  },
  getDoc: async () => ({
    exists: () => true,
    data: () => ({ name: "Legacy stay", slug: "legacy" }),
  }),
}));
import { BookingDetailsPage } from "./BookingDetailsPage";
beforeEach(() => {
  state.booking = {
    propertyId: "p",
    guestId: "guest",
    status: "confirmed",
    guestCount: 2,
    checkIn: "2026-10-02",
    checkOut: "2026-10-03",
    totalAmount: 10800,
    currency: "INR",
    bookingMode: "instant",
    paymentStatus: "paid",
  };
});
afterEach(cleanup);
function mount() {
  render(
    createElement(
      MemoryRouter,
      { initialEntries: ["/booking/legacy-booking"] },
      createElement(
        Routes,
        null,
        createElement(Route, {
          path: "/booking/:bookingId",
          element: createElement(BookingDetailsPage),
        }),
      ),
    ),
  );
}
it("loads legacy guest booking details without units or a quote snapshot", async () => {
  mount();
  expect(await screen.findByRole("heading", { name: "Legacy stay" })).toBeTruthy();
  expect(screen.getByText("2 adults")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Booking Confirmation" })).toBeTruthy();
  expect(screen.queryByText(/Phone:\s*Not available/i)).toBeNull();
  expect(screen.getByRole("button", { name: /Write a Review/i })).toBeTruthy();
});
it("shows review trigger on paid completed stays and hides it on unpaid or cancelled stays", async () => {
  state.booking.status = "completed";
  state.booking.paymentStatus = "paid";
  mount();
  await screen.findByRole("heading", { name: "Legacy stay" });
  expect(screen.getByRole("button", { name: /Write a Review/i })).toBeTruthy();

  cleanup();
  state.booking.status = "confirmed";
  state.booking.paymentStatus = "pending";
  mount();
  await screen.findByRole("heading", { name: "Legacy stay" });
  expect(screen.queryByRole("button", { name: /Write a Review/i })).toBeNull();
});
it.each(["cancelled", "refund_pending", "refunded"])(
  "keeps legacy %s display read-only",
  async (status) => {
    state.booking.status = status;
    mount();
    await screen.findByRole("heading", { name: "Legacy stay" });
    expect(screen.getByRole("heading", { name: "Booking Confirmation" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /cancel|refund|confirmation/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Write a Review/i })).toBeNull();
  },
);
