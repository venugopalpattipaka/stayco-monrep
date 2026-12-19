// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GuestBookingInvoice, { computeLiveInvoiceBreakdown } from "./GuestBookingInvoice";

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({
    user: { uid: "guest_123", displayName: "Aarav Mehta", email: "aarav@example.com" },
  }),
}));

vi.mock("@/lib/firebase", () => ({
  firestore: null,
}));

describe("GuestBookingInvoice Component", () => {
  it("renders sample tax invoice cleanly with StayCo header and GST details", () => {
    render(
      <MemoryRouter initialEntries={["/booking-invoice"]}>
        <GuestBookingInvoice />
      </MemoryRouter>,
    );

    expect(screen.getByText("TAX INVOICE")).toBeInTheDocument();
    expect(screen.getByText(/StayCo Technologies Private Limited/)).toBeInTheDocument();
    expect(screen.getByText(/29AABCS1234F1ZQ/)).toBeInTheDocument();
    expect(screen.getByText("Aarav Mehta")).toBeInTheDocument();
    expect(screen.getByText("Paid in full")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /print/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /download pdf/i })).toBeInTheDocument();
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
});
