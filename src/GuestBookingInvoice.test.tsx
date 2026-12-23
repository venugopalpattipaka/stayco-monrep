// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  user: { uid: "guest_123", displayName: "Aarav Mehta", email: "aarav@example.com" } as {
    uid: string;
    displayName: string;
    email: string;
  } | null,
  authLoading: false,
  roles: ["guest"] as string[],
  fetchInvoice: vi.fn(),
  previewCancel: vi.fn(),
  printOrShare: vi.fn().mockResolvedValue(undefined),
  firestore: {} as Record<string, unknown> | null,
  getDoc: vi.fn(),
}));

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({
    user: mocks.user,
    isLoading: mocks.authLoading,
    roles: mocks.roles,
  }),
}));

vi.mock("@/lib/firebase", () => ({
  get firestore() {
    return mocks.firestore;
  },
}));

vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, col: string, id: string) => ({ col, id }),
  getDoc: (...args: unknown[]) => mocks.getDoc(...args),
}));

vi.mock("@/services/individualBookingService", () => ({
  fetchAuthoritativeBookingInvoice: (...args: unknown[]) => mocks.fetchInvoice(...args),
  previewCancellationRefund: (...args: unknown[]) => mocks.previewCancel(...args),
}));

vi.mock("@/platform", () => ({
  getPublicSiteOrigin: () => "https://stayco.app",
  printOrShareSummary: (...args: unknown[]) => mocks.printOrShare(...args),
}));

import GuestBookingInvoice, { computeLiveInvoiceBreakdown } from "./GuestBookingInvoice";

beforeEach(() => {
  mocks.user = { uid: "guest_123", displayName: "Aarav Mehta", email: "aarav@example.com" };
  mocks.authLoading = false;
  mocks.roles = ["guest"];
  mocks.firestore = {};
  mocks.fetchInvoice.mockReset();
  mocks.previewCancel.mockReset().mockResolvedValue({ status: "confirmed", refundAmount: 1380000 });
  mocks.printOrShare.mockClear();
  mocks.getDoc.mockReset();
});

afterEach(() => {
  cleanup();
});

function mountInvoice(entry = "/booking-invoice?bookingId=bk_123") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/booking-invoice" element={<GuestBookingInvoice />} />
        <Route path="/login" element={<p>Login Redirect Screen</p>} />
        <Route path="/booking/:id" element={<p>Booking Details Screen</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("GuestBookingInvoice Dynamic Production Implementation", () => {
  it("never renders hardcoded sample data or fake GSTIN when bookingId is missing", () => {
    mountInvoice("/booking-invoice");

    expect(screen.getByText("Booking Reference Missing")).toBeInTheDocument();
    expect(screen.queryByText(/STAYCO-INV-2026-0107/)).not.toBeInTheDocument();
    expect(screen.queryByText(/29AABCS1234F1ZQ/)).not.toBeInTheDocument();
    expect(screen.queryByText(/StayCo Technologies Private Limited/)).not.toBeInTheDocument();
    expect(screen.queryByText(/The Fern Residency/)).not.toBeInTheDocument();
  });

  it("redirects unauthenticated visitors to login", () => {
    mocks.user = null;
    mountInvoice("/booking-invoice?bookingId=bk_123");
    expect(screen.getByText("Login Redirect Screen")).toBeInTheDocument();
  });

  it("renders authoritative booking, guest, property, GST, payment, and cancellation snapshot details", async () => {
    mocks.fetchInvoice.mockResolvedValue({
      booking: {
        id: "iu_9ed0433c",
        bookingReference: "STO-9ED043",
        guestId: "guest_123",
        status: "confirmed",
        paymentStatus: "paid",
        invoiceNumber: "STAYCO-INV-2026-STO9ED04",
        invoiceIssuedAt: "2026-12-20T10:30:00.000Z",
        createdAt: "2026-12-20T10:15:00.000Z",
        confirmedAt: "2026-12-20T10:30:00.000Z",
        checkIn: "2027-02-10",
        checkOut: "2027-02-12",
        currency: "INR",
        totalAmount: 13800,
        propertyId: "prop_vruksha",
        propertyName: "Vruksha Vihaar Villa",
        unitSelections: [{ unitName: "2 BHK Cottage", quantity: 1, pricePerNight: 5000 }],
        guestCount: { adults: 2, children: 1, childAges: [8] },
        guestDetails: {
          fullName: "Rohan Sharma",
          email: "rohan@example.com",
          phone: "+91 9848012345",
        },
        selectedAddOns: [{ id: "bonfire", title: "Bonfire Setup", quantity: 1, amount: 1000 }],
        quote: {
          accommodation: 10000,
          cleaningFee: 1000,
          extraGuestFee: 0,
          taxPercent: 5,
          taxes: 550,
          discount: 0,
        },
        cancellationPolicySnapshot: {
          name: "moderate",
          version: "individual-mvp-1",
          timezone: "Asia/Kolkata",
          checkInTime: "14:00",
          checkOutTime: "11:00",
          tiers: [
            { hoursBeforeCheckIn: 168, refundPercent: 100 },
            { hoursBeforeCheckIn: 72, refundPercent: 50 },
          ],
        },
      },
      property: {
        id: "prop_vruksha",
        propertyRecordId: "PR000042",
        title: "Vruksha Vihaar Villa",
        address: "12 Hill View Road",
        city: "Warangal",
        state: "Telangana",
        postcode: "506001",
        country: "India",
      },
      payment: {
        status: "paid",
        provider: "Razorpay",
        method: "upi",
        razorpayOrderId: "order_test_001",
        razorpayPaymentId: "pay_test_001",
        amountRupees: 13800,
        updatedAt: "2026-12-20T10:30:00.000Z",
      },
      refund: null,
    });
    mocks.previewCancel.mockResolvedValue({ status: "confirmed", refundAmount: 1380000 });

    mountInvoice("/booking-invoice?bookingId=iu_9ed0433c");

    expect(await screen.findByText("TAX INVOICE")).toBeInTheDocument();
    expect(screen.queryAllByText("StayCo")).toHaveLength(0);
    expect(screen.getByTestId("invoice-header").tagName).toBe("DIV");
    expect(screen.getByTestId("invoice-payment-footer").tagName).toBe("DIV");
    expect(screen.getByText("STAYCO-INV-2026-STO9ED04")).toBeInTheDocument();
    expect(screen.getByText("STO-9ED043")).toBeInTheDocument();
    expect(screen.getByText("Rohan Sharma")).toBeInTheDocument();
    expect(screen.getByText("Mobile: +91 9848012345")).toBeInTheDocument();
    expect(screen.getByText(/2 adults, 1 child \(ages 8\)/)).toBeInTheDocument();
    expect(screen.getByText("Vruksha Vihaar Villa")).toBeInTheDocument();
    expect(screen.getByText("Unit: 2 BHK Cottage")).toBeInTheDocument();
    expect(
      screen.getByText(/12 Hill View Road, Warangal, Telangana, 506001, India/),
    ).toBeInTheDocument();
    expect(screen.getByText("Payment: Paid & Verified")).toBeInTheDocument();
    expect(screen.getByText(/Payment ID: pay_test_001/)).toBeInTheDocument();
    expect(screen.getByText(/Order ID: order_test_001/)).toBeInTheDocument();
    expect(
      screen.queryByText(/Booking-Time Cancellation Policy Snapshot/i),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Print Invoice/i }));
    fireEvent.click(screen.getByRole("button", { name: /Download PDF/i }));
    expect(mocks.printOrShare).toHaveBeenCalledTimes(2);
    expect(mocks.fetchInvoice).toHaveBeenCalledTimes(1);
  });

  it("blocks unauthorized guests from seeing another user's invoice", async () => {
    mocks.fetchInvoice.mockRejectedValue(
      Object.assign(new Error("forbidden"), { code: "functions/permission-denied" }),
    );
    mountInvoice("/booking-invoice?bookingId=bk_other_guest");

    expect(await screen.findByText("Access Restricted")).toBeInTheDocument();
    expect(screen.queryByText("TAX INVOICE")).not.toBeInTheDocument();
  });

  it("shows Retry on network failure and reloads when clicked", async () => {
    mocks.fetchInvoice.mockRejectedValueOnce(new Error("network offline")).mockResolvedValueOnce({
      booking: {
        id: "bk_retry",
        guestId: "guest_123",
        status: "payment_pending",
        paymentStatus: "pending",
        checkIn: "2027-03-01",
        checkOut: "2027-03-02",
        totalAmount: 5250,
        propertyId: "prop_1",
        quote: { accommodation: 5000, taxes: 250, taxPercent: 5 },
      },
      property: { name: "Oak Retreat" },
      payment: null,
      refund: null,
    });
    mocks.getDoc.mockRejectedValueOnce(new Error("network offline"));

    mountInvoice("/booking-invoice?bookingId=bk_retry");
    const retryBtn = await screen.findByRole("button", { name: /Retry/i });
    fireEvent.click(retryBtn);

    expect(await screen.findByText("PROFORMA INVOICE")).toBeInTheDocument();
    expect(screen.getByText("Payment: Pending Payment")).toBeInTheDocument();
    expect(screen.queryByText(/Paid in full/i)).not.toBeInTheDocument();
  });

  it("displays cancellation and refund ledger details accurately when refund is pending or processed", async () => {
    mocks.fetchInvoice.mockResolvedValue({
      booking: {
        id: "bk_refund",
        bookingReference: "STO-REFUND1",
        guestId: "guest_123",
        status: "refunded",
        paymentStatus: "partially_refunded",
        invoiceNumber: "STAYCO-INV-2026-REFUND1",
        cancelledAt: "2026-12-21T09:00:00.000Z",
        checkIn: "2027-01-10",
        checkOut: "2027-01-12",
        totalAmount: 10500,
        refundAmount: 525000,
        propertyId: "prop_1",
        quote: { accommodation: 10000, taxes: 500, taxPercent: 5 },
        cancellationPolicySnapshot: {
          name: "moderate",
          checkInTime: "14:00",
          tiers: [
            { hoursBeforeCheckIn: 168, refundPercent: 100 },
            { hoursBeforeCheckIn: 72, refundPercent: 50 },
          ],
        },
      },
      property: { name: "Lakefront Villa", city: "Udaipur" },
      payment: {
        status: "partially_refunded",
        provider: "Razorpay",
        razorpayPaymentId: "pay_ref_1",
        amountRupees: 10500,
      },
      refund: {
        status: "processed",
        amountPaise: 525000,
        refundId: "rfnd_gateway_999",
        providerStatus: "processed",
      },
    });

    mountInvoice("/booking-invoice?bookingId=bk_refund");

    expect(await screen.findByText("Invoice: Credit Adjusted — Refunded")).toBeInTheDocument();
    expect(screen.getByText("Cancellation & Refund Ledger")).toBeInTheDocument();
    expect(screen.getByText("Processed to Original Payment Method")).toBeInTheDocument();
    expect(screen.getByText("rfnd_gateway_999")).toBeInTheDocument();
  });

  it("matches BookingQuote accommodation, add-ons, and zero tax without ₹24 rounding inflation", () => {
    const breakdown = computeLiveInvoiceBreakdown(
      {
        id: "bk_bug02",
        propertyId: "prop_1",
        checkIn: "2026-12-20",
        checkOut: "2026-12-21",
        guestCount: 2,
        totalAmount: 6400,
        status: "confirmed",
        unitSelections: [{ unitName: "1 BHK Cottage", quantity: 1 }],
        quote: {
          accommodation: 5400,
          serviceFee: 400,
          taxes: 0,
          discount: 0,
        },
        selectedAddOns: [{ title: "Bonfire Setup", quantity: 1, amount: 1000 }],
      },
      1,
    );

    expect(breakdown.invoiceLines).toHaveLength(2);
    expect(breakdown.invoiceLines[0].amount).toBe(5400);
    expect(breakdown.invoiceLines[1].amount).toBe(1000);
    expect(breakdown.subtotal).toBe(6400);
    expect(breakdown.taxes).toBe(0);
    expect(breakdown.subtotal + breakdown.taxes - breakdown.discount).toBe(breakdown.totalAmount);
  });

  it("balances quote cleaning, extra guest, service fee, GST, and discount cleanly", () => {
    const breakdown = computeLiveInvoiceBreakdown(
      {
        id: "bk_full",
        propertyId: "prop_1",
        checkIn: "2026-12-20",
        checkOut: "2026-12-22",
        guestCount: 4,
        totalAmount: 12180,
        status: "confirmed",
        quote: {
          accommodation: 10000,
          cleaningFee: 500,
          extraGuestFee: 1000,
          serviceFee: 500,
          taxes: 1180,
          discount: 1000,
        },
      },
      2,
      "StayCo Retreat",
    );

    expect(breakdown.subtotal).toBe(12000);
    expect(breakdown.taxes).toBe(1180);
    expect(breakdown.discount).toBe(1000);
    expect(breakdown.subtotal + breakdown.taxes - breakdown.discount).toBe(12180);
  });

  it("reconciles multi-unit mixed 5% and 18% GST slabs", () => {
    const multiUnit = computeLiveInvoiceBreakdown(
      {
        id: "bk_multi_slab",
        propertyId: "prop_1",
        checkIn: "2026-12-20",
        checkOut: "2026-12-21",
        guestCount: 4,
        totalAmount: 29592,
        status: "confirmed",
        unitSelections: [
          { unitName: "Standard Cottage", quantity: 2, pricePerNight: 6000 },
          { unitName: "Luxury Villa", quantity: 1, pricePerNight: 14400 },
        ],
        quote: [
          {
            accommodation: 6000,
            cleaningFee: 0,
            extraGuestFee: 0,
            taxPercent: 5,
            taxes: 300,
            discount: 0,
          },
          {
            accommodation: 6000,
            cleaningFee: 0,
            extraGuestFee: 0,
            taxPercent: 5,
            taxes: 300,
            discount: 0,
          },
          {
            accommodation: 14400,
            cleaningFee: 0,
            extraGuestFee: 0,
            taxPercent: 18,
            taxes: 2592,
            discount: 0,
          },
        ],
      },
      1,
    );

    expect(multiUnit.subtotal).toBe(26400);
    expect(multiUnit.taxes).toBe(3192);
    expect(multiUnit.gstSlabLabel).toBe("5% / 18%");
  });
});
