// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
const state = vi.hoisted(() => ({
  booking: {} as Record<string, unknown>,
  bookingExists: true,
  property: { name: "Legacy stay", slug: "legacy" } as Record<string, unknown>,
  checkInCode: null as string | null,
  backendContact: {} as Record<string, unknown>,
  commandHandler: null as null | ((action: string, input: unknown) => unknown),
  user: { uid: "guest", email: "guest@example.com" },
}));
vi.mock("@/features/auth/AuthProvider", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@/lib/firebase", () => ({ firestore: {}, isFirebaseConfigured: true }));
vi.mock("@/services/individualBookingService", () => ({
  individualCommand: async (action: string, input: unknown) =>
    state.commandHandler ? state.commandHandler(action, input) : state.backendContact,
}));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, col: string, id: string) => ({ col, id }),
  getDocFromCache: async () => ({ exists: () => false }),
  onSnapshot: (_ref: unknown, callback: (value: unknown) => void) => {
    callback({
      id: "legacy-booking",
      exists: () => state.bookingExists,
      data: () => state.booking,
    });
    return () => {};
  },
  getDoc: async (ref: { col?: string }) => {
    if (ref?.col === "bookingCheckInCodes") {
      return {
        exists: () => Boolean(state.checkInCode),
        data: () => (state.checkInCode ? { code: state.checkInCode } : undefined),
      };
    }
    return {
      exists: () => true,
      data: () => state.property,
    };
  },
}));
import { BookingDetailsPage } from "./BookingDetailsPage";
beforeEach(() => {
  state.bookingExists = true;
  state.checkInCode = null;
  state.commandHandler = null;
  state.property = { name: "Legacy stay", slug: "legacy" };
  state.backendContact = {};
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
it("loads legacy guest booking details without units or a quote snapshot and omits review prompts", async () => {
  mount();
  expect(await screen.findByRole("heading", { name: "Legacy stay" })).toBeTruthy();
  expect(screen.getByText("2 adults")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Booking Confirmation" })).toBeTruthy();
  expect(screen.queryByText(/Phone:\s*Not available/i)).toBeNull();
  expect(screen.queryByRole("button", { name: /Write a Review/i })).toBeNull();
});
it("does not render a review section on completed or unpaid bookings", async () => {
  state.booking.status = "completed";
  state.booking.paymentStatus = "paid";
  mount();
  await screen.findByRole("heading", { name: "Legacy stay" });
  expect(screen.queryByRole("button", { name: /Write a Review/i })).toBeNull();
  expect(screen.queryByText(/How was your experience\?/i)).toBeNull();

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
it("renders canonical add-on titles, property mobile, GPS coordinates, omits zero fees, places GST directly above total, and shows real-time cancellation rules", async () => {
  state.property = {
    name: "Legacy stay",
    slug: "legacy",
    contactPhone: "+91 9876543210",
    latitude: 18.6414,
    longitude: 72.8722,
  };
  state.booking = {
    propertyId: "p",
    guestId: "guest",
    status: "confirmed",
    unitName: "2 BHK Cottage",
    guestCount: 2,
    checkIn: "2030-12-25",
    checkOut: "2030-12-27",
    totalAmount: 13800,
    currency: "INR",
    bookingMode: "instant",
    paymentStatus: "paid",
    selectedAddOns: [
      { id: "bonfire", title: "Bonfire & Campfire Setup", quantity: 1, amount: 1200 },
      { id: "bbq_kit", title: "BBQ & Barbeque Grill Setup", quantity: 1, amount: 1500 },
    ],
    quote: {
      nights: 2,
      accommodation: 10000,
      cleaningFee: 0,
      extraGuestFee: 0,
      taxPercent: 5,
      taxes: 1100,
    },
    cancellationPolicySnapshot: {
      name: "moderate",
      checkInTime: "14:00",
      tiers: [
        { hoursBeforeCheckIn: 168, refundPercent: 100 },
        { hoursBeforeCheckIn: 72, refundPercent: 50 },
      ],
    },
  };
  mount();
  await screen.findByRole("heading", { name: "Legacy stay" });

  expect(screen.getByText("Bonfire Setup")).toBeTruthy();
  expect(screen.getByText("Barbeque Grill Setup")).toBeTruthy();
  expect(screen.queryByText("Bonfire & Campfire Setup")).toBeNull();
  expect(screen.queryByText("BBQ & Barbeque Grill Setup")).toBeNull();

  expect(screen.getByText("+91 9876543210")).toBeTruthy();
  expect(screen.queryByRole("link", { name: /\+91 9876543210/i })).toBeNull();

  expect(screen.getByText(/18\.6414,\s*72\.8722/)).toBeTruthy();
  const gpsLink = screen.getByRole("link", { name: /View on map/i });
  expect(gpsLink.getAttribute("href")).toBe("https://www.google.com/maps?q=18.6414,72.8722");

  expect(screen.queryByText("Cleaning charges")).toBeNull();
  expect(screen.queryByText("Extra guest charges")).toBeNull();

  const dts = Array.from(document.querySelectorAll("aside dl dt")).map((el) => el.textContent);
  expect(dts).toEqual([
    "2 BHK Cottage × 1 × 2 nights",
    "Bonfire Setup",
    "Barbeque Grill Setup",
    "GST (5%)",
  ]);
  expect(dts[dts.length - 1]).toBe("GST (5%)");

  expect(screen.getByText("Moderate")).toBeTruthy();
  expect(screen.getByText(/Free cancellation \(100% refund\):/i)).toBeTruthy();
  expect(screen.getByText(/full refund of ₹13,800/i)).toBeTruthy();
  expect(screen.getByText(/Partial refund \(50% refund\):/i)).toBeTruthy();
  expect(screen.getByText(/₹6,900 refunded/i)).toBeTruthy();
  expect(screen.getByText(/Non-refundable \(No refund\):/i)).toBeTruthy();
  expect(screen.getByText(/5–7 business days/i)).toBeTruthy();
});
it("shows Cleaning charges and Extra guest charges when greater than zero", async () => {
  state.booking = {
    propertyId: "p",
    guestId: "guest",
    status: "confirmed",
    unitName: "Villa",
    guestCount: 4,
    checkIn: "2026-12-25",
    checkOut: "2026-12-26",
    totalAmount: 12000,
    currency: "INR",
    bookingMode: "instant",
    paymentStatus: "paid",
    quote: {
      nights: 1,
      accommodation: 9000,
      cleaningFee: 800,
      extraGuestFee: 1200,
      taxPercent: 18,
      taxes: 1000,
    },
  };
  mount();
  await screen.findByRole("heading", { name: "Legacy stay" });
  expect(screen.getByText("Cleaning charges")).toBeTruthy();
  expect(screen.getByText("Extra guest charges")).toBeTruthy();
});
it("never displays expired past cutoff dates as active free cancellation and resolves property mobile from backend contact fallback", async () => {
  const twoDaysLater = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const threeDaysLater = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString().slice(0, 10);
  state.backendContact = {
    propertyPhone: "+91 9012345678",
    propertyEmail: "host@stayco.app",
  };
  state.booking = {
    propertyId: "p",
    guestId: "guest",
    status: "confirmed",
    unitName: "Cottage",
    guestCount: 2,
    checkIn: twoDaysLater,
    checkOut: threeDaysLater,
    totalAmount: 6300,
    currency: "INR",
    bookingMode: "instant",
    paymentStatus: "paid",
    cancellationPolicySnapshot: {
      name: "strict",
      checkInTime: "12:00",
      tiers: [
        { hoursBeforeCheckIn: 336, refundPercent: 100 },
        { hoursBeforeCheckIn: 168, refundPercent: 50 },
      ],
    },
  };
  mount();
  await screen.findByRole("heading", { name: "Legacy stay" });

  expect(await screen.findByText("+91 9012345678")).toBeTruthy();
  expect(screen.queryByRole("link", { name: /\+91 9012345678/i })).toBeNull();
  expect(screen.getByText("Strict")).toBeTruthy();
  expect(screen.getByText("Non-refundable if cancelled now")).toBeTruthy();
  expect(
    screen.getByText(/Full refund \(100%\) if cancelled at least 14 days before check-in/i),
  ).toBeTruthy();
  expect(screen.queryByText(/Free cancellation \(100% refund\) until/i)).toBeNull();
});

it("hydrates authoritative payment, refund, timeline events, cancelPreview refund, and protects secret Check-in PIN from print/PDF while keeping Tax Invoice separate", async () => {
  const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
  state.checkInCode = "482910";
  state.booking = {
    bookingReference: "STO-2030-991",
    propertyId: "p",
    guestId: "guest",
    status: "confirmed",
    unitName: "Forest Villa",
    guestCount: 2,
    checkIn: "2030-12-25",
    checkOut: "2030-12-27",
    totalAmount: 16800,
    currency: "INR",
    bookingMode: "instant",
    paymentStatus: "paid",
    quote: { nights: 2, accommodation: 16000, taxPercent: 5, taxes: 800 },
  };
  state.commandHandler = (action) => {
    if (action === "getBookingDetails") {
      return {
        booking: state.booking,
        property: {
          title: "Mountain Escape Villa",
          propertyType: "villa",
          address: "Hill Crest Road",
          city: "Coorg",
          state: "Karnataka",
          postcode: "571201",
          country: "India",
          amenities: ["Wi-Fi", "Bonfire Pit"],
          checkInInstructions: "Self check-in desk at main gate.",
          houseRules: ["No smoking indoors"],
        },
        contact: { propertyPhone: "+91 9988776655", propertyEmail: "concierge@stayco.test" },
        payment: {
          status: "paid",
          method: "upi",
          provider: "Razorpay",
          amountRupees: 16800,
          razorpayOrderId: "order_test_99",
          razorpayPaymentId: "pay_test_99",
          updatedAt: "2026-12-20T10:15:00.000Z",
        },
        refund: null,
        events: [
          {
            id: "e1",
            type: "booking_created",
            label: "Booking request created",
            timestamp: "2026-12-20T10:10:00.000Z",
          },
          {
            id: "e2",
            type: "booking_confirmed",
            label: "Reservation confirmed",
            timestamp: "2026-12-20T10:15:00.000Z",
          },
        ],
      };
    }
    if (action === "cancelPreview") {
      return { status: "confirmed", refundAmount: 840000 };
    }
    return {};
  };

  mount();
  expect(await screen.findByRole("heading", { name: "Mountain Escape Villa" })).toBeTruthy();

  // Backend-verified payment and contact details
  expect(await screen.findByText("pay_test_99")).toBeTruthy();
  expect(screen.getByText("order_test_99")).toBeTruthy();
  expect(screen.getByText("+91 9988776655")).toBeTruthy();

  // Missing policy snapshot disclosure for legacy records
  expect(
    screen.getByText(/Booking-time policy snapshot is unavailable for this legacy reservation/i),
  ).toBeTruthy();

  // Authoritative server cancellation quote displayed in both policy card and quick summary
  expect((await screen.findAllByText("₹8,400")).length).toBeGreaterThanOrEqual(2);

  // Timeline & property instructions rendered
  expect(screen.getByText("Booking activity timeline")).toBeTruthy();
  expect(screen.getByText("Self check-in desk at main gate.")).toBeTruthy();
  expect(screen.getByText("No smoking indoors")).toBeTruthy();

  // Secret Check-in PIN appears only inside a print-hidden container
  const pinEl = screen.getByText("482910");
  expect(pinEl.closest(".booking-print-hide")).toBeTruthy();

  // Tax Invoice route preserved separately without duplication
  const taxLinks = screen.getAllByRole("link", { name: /Tax Invoice/i });
  expect(taxLinks).toHaveLength(1);
  expect(taxLinks[0].getAttribute("href")).toBe("/booking-invoice?bookingId=legacy-booking");

  // Print-only document marks confirmation header/footer and sets reservation filename on download
  expect(screen.getByText("Reservation Confirmation")).toBeTruthy();
  expect(screen.getByText(/Not a GST Tax Invoice/i)).toBeTruthy();

  const downloadButtons = screen.getAllByRole("button", { name: /Download Reservation PDF/i });
  expect(downloadButtons).toHaveLength(1);
  expect(screen.getAllByRole("button", { name: /Cancel Booking/i })).toHaveLength(1);
  downloadButtons[0].click();
  expect(document.title).toBe("StayCo-Reservation-STO-2030-991");
  expect(printSpy).toHaveBeenCalled();

  printSpy.mockRestore();
});

it("renders cancelled booking refund tracking details and distinguishes pending refund from booking cancellation", async () => {
  state.booking = {
    bookingReference: "STO-CAN-55",
    propertyId: "p",
    guestId: "guest",
    status: "refund_pending",
    paymentStatus: "refund_pending",
    checkIn: "2030-12-25",
    checkOut: "2030-12-26",
    totalAmount: 10000,
    cancellationFee: 2500,
    refundAmount: 7500,
    cancelledAt: "2026-12-21T08:00:00.000Z",
    currency: "INR",
    bookingMode: "instant",
  };
  state.commandHandler = (action) =>
    action === "getBookingDetails"
      ? {
          booking: state.booking,
          property: { name: "Legacy stay" },
          contact: {},
          payment: { status: "paid", amountRupees: 10000, razorpayPaymentId: "pay_can_55" },
          refund: { status: "submitted", amountPaise: 750000, refundId: "rfnd_55" },
          events: [],
        }
      : {};

  mount();
  await screen.findByRole("heading", { name: "Legacy stay" });
  expect(await screen.findByText("rfnd_55")).toBeTruthy();
  expect(screen.getAllByText("Submitted to payment gateway").length).toBeGreaterThanOrEqual(1);
  expect(screen.getByText("₹2,500")).toBeTruthy();
});

it("shows clean not-found error state with navigation back when booking does not exist", async () => {
  state.bookingExists = false;
  mount();
  expect(await screen.findByText("Booking not found")).toBeTruthy();
  expect(screen.getByRole("link", { name: /Back to bookings/i }).getAttribute("href")).toBe(
    "/account/bookings",
  );
});

it("falls back to bookingContact using bookingId when getBookingDetails rejects and displays property mobile", async () => {
  state.commandHandler = (action) => {
    if (action === "getBookingDetails") {
      throw new Error("Function not deployed yet");
    }
    if (action === "bookingContact") {
      return { propertyPhone: "+91 9848012345", propertyEmail: "host@fallback.test" };
    }
    return {};
  };

  mount();
  expect(await screen.findByText("+91 9848012345")).toBeTruthy();
  expect(screen.getByText("host@fallback.test")).toBeTruthy();
});

it.each([
  {
    status: "payment_pending",
    paymentStatus: "pending",
    expectedHeading: /Booking Details/i,
    expectedPayment: "Payment pending",
  },
  {
    status: "payment_failed",
    paymentStatus: "failed",
    expectedHeading: /Payment Failed/i,
    expectedPayment: "Payment failed",
  },
  {
    status: "expired",
    paymentStatus: "pending",
    expectedHeading: /Hold Expired/i,
    expectedPayment: "Payment pending",
  },
])(
  "renders $status state accurately without falsely marking reservation paid",
  async ({ status, paymentStatus, expectedHeading, expectedPayment }) => {
    state.booking = {
      bookingReference: `STO-${status}`,
      propertyId: "p",
      guestId: "guest",
      status,
      paymentStatus,
      checkIn: "2030-12-25",
      checkOut: "2030-12-26",
      totalAmount: 10000,
      currency: "INR",
      bookingMode: "instant",
    };
    mount();
    await screen.findByRole("heading", { name: "Legacy stay" });
    expect(screen.getByRole("heading", { name: "Booking Confirmation" }).textContent).toMatch(
      expectedHeading,
    );
    expect(screen.getAllByText(expectedPayment).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole("button", { name: /Cancel Booking/i })).toBeNull();
  },
);
