// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
import {
  AdminBookingsPage,
  AdminPaymentsPage,
  AdminPayoutsPage,
  AdminReportsPage,
  AdminSupportDetailPage,
  AdminSupportPage,
  AdminSystemHealthPage,
} from "./AdminOperationsPages";

const { api } = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => api }));
vi.mock("@/lib/firebase", () => ({
  firebaseFunctions: {},
  firebaseAuth: {
    currentUser: {
      uid: "admin-user",
      getIdToken: vi.fn().mockResolvedValue("mock-token"),
    },
    onAuthStateChanged: (_auth: unknown, callback: (user: unknown) => void) => {
      callback({
        uid: "admin-user",
        getIdToken: vi.fn().mockResolvedValue("mock-token"),
      });
      return () => {};
    },
  },
}));
beforeEach(() => {
  api.mockReset();
});
afterEach(cleanup);
const mount = (component: Parameters<typeof createElement>[0]) =>
  render(createElement(MemoryRouter, null, createElement(component)));

describe("Admin operational screens", () => {
  it("shows property names, booking references and a working drilldown link", async () => {
    api.mockResolvedValue({
      data: {
        rows: [
          {
            id: "booking-1",
            reference: "STAYCO-001",
            propertyName: "Nature Stay",
            checkIn: "2026-10-01",
            checkOut: "2026-10-02",
            guests: 2,
            status: "confirmed",
            totalAmount: 10800,
          },
        ],
        next: null,
      },
    });
    mount(AdminBookingsPage);
    const link = await screen.findByRole("link", { name: "STAYCO-001" });
    expect(link.getAttribute("href")).toBe("/admin/bookings/booking-1");
    expect(screen.getByText("Nature Stay")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Filter loaded bookings"), {
      target: { value: "missing" },
    });
    expect(screen.getByText("No matching bookings.")).toBeTruthy();
  });
  it("filters bookings by an inclusive stay date range", async () => {
    api.mockResolvedValue({
      data: {
        rows: [
          {
            id: "booking-1",
            reference: "STAYCO-001",
            propertyName: "Nature Stay",
            checkIn: "2026-10-10",
            checkOut: "2026-10-12",
            status: "confirmed",
          },
          {
            id: "booking-2",
            reference: "STAYCO-002",
            propertyName: "City Stay",
            checkIn: "2026-11-10",
            checkOut: "2026-11-12",
            status: "confirmed",
          },
        ],
        next: null,
      },
    });
    mount(AdminBookingsPage);
    expect(await screen.findByText("STAYCO-001")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Stay date from"), {
      target: { value: "2026-10-11" },
    });
    fireEvent.change(screen.getByLabelText("Stay date to"), {
      target: { value: "2026-10-11" },
    });
    expect(screen.getByText("STAYCO-001")).toBeTruthy();
    expect(screen.queryByText("STAYCO-002")).toBeNull();
  });
  it("surfaces backend authorization errors instead of an empty table", async () => {
    api.mockRejectedValue(new Error("Your role does not permit this operation."));
    mount(AdminBookingsPage);
    expect((await screen.findByRole("alert")).textContent).toContain("does not permit");
  });
  it("filters payments by booking, host, property, status chip and opens transaction breakdown", async () => {
    api.mockResolvedValue({
      data: {
        rows: [
          {
            id: "payment-1",
            bookingReference: "STAYCO-001",
            bookingId: "booking-1",
            propertyId: "prop-1",
            propertyName: "Vruksha Vihaar Nature Stay",
            propertyCity: "Hanamkonda, Telangana",
            unitName: "2 BHK Cottage",
            ownerId: "owner-1",
            ownerName: "Venugopal Rao",
            ownerEmail: "host@example.com",
            guestId: "guest-1",
            guestName: "Ananya Reddy",
            guestEmail: "ananya@example.com",
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
            guests: 4,
            amountRupees: 12960,
            commissionPercent: 8,
            commissionAmount: 1037,
            hostNetAmount: 11923,
            paymentStatus: "paid",
            bookingStatus: "confirmed",
            razorpayOrderId: "order_abc123",
            razorpayPaymentId: "pay_xyz789",
            quoteBreakdown: {
              baseSubtotal: 12000,
              taxes: 960,
              serviceFee: 0,
              addOnsTotal: 0,
              discountAmount: 0,
            },
          },
          {
            id: "payment-2",
            bookingReference: "STAYCO-002",
            bookingId: "booking-2",
            propertyId: "prop-2",
            propertyName: "Mango County Stay",
            ownerId: "owner-2",
            ownerName: "Ramesh Kumar",
            guestName: "Vikram Singh",
            amountRupees: 9720,
            paymentStatus: "failed",
            bookingStatus: "payment_pending",
          },
        ],
      },
    });
    mount(AdminPaymentsPage);
    expect(await screen.findByText("STAYCO-001")).toBeTruthy();
    expect(screen.getByText("Vruksha Vihaar Nature Stay")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Venugopal Rao" }).getAttribute("href")).toBe(
      "/admin/owners/owner-1",
    );
    expect(screen.getByRole("link", { name: "Ananya Reddy" }).getAttribute("href")).toBe(
      "/admin/guests/guest-1",
    );

    // Search by provider reference or host name
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "order_abc123" } });
    expect(screen.getByText("STAYCO-001")).toBeTruthy();
    expect(screen.queryByText("STAYCO-002")).toBeNull();

    // Clear search and test View breakdown modal
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "" } });
    fireEvent.click(screen.getAllByRole("button", { name: /View breakdown/i })[0]);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/Platform commission \(8%\)/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close transaction details" }));

    // Status filter pill ("Failed")
    fireEvent.click(screen.getByRole("button", { name: "Failed" }));
    expect(screen.queryByText("STAYCO-001")).toBeNull();
    expect(screen.getByText("STAYCO-002")).toBeTruthy();
  });
  it("keeps internal notes and requester messages separate and sends optimistic version", async () => {
    api.mockResolvedValue({
      data: {
        ticket: {
          id: "ticket-1",
          subject: "Help with booking",
          name: "Sample Guest",
          email: "test@example.com",
          status: "open",
          version: 4,
        },
        assignees: [{ id: "staff-1", name: "Support Member" }],
        history: [],
      },
    });
    mount(AdminSupportDetailPage);
    fireEvent.change(await screen.findByLabelText("Internal note (never emailed)"), {
      target: { value: "Private context" },
    });
    fireEvent.change(screen.getByLabelText("Message to requester (required when resolving)"), {
      target: { value: "Public update" },
    });
    fireEvent.change(screen.getByLabelText("Assigned staff member"), {
      target: { value: "staff-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save update" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "ticket_update",
          expectedVersion: 4,
          note: "Private context",
          publicReply: "Public update",
          assigneeId: "staff-1",
        }),
      ),
    );
  });
  it("passes chosen period/date and distinguishes payment collections from booking value", async () => {
    api.mockResolvedValue({
      data: {
        period: "quarterly",
        start: "2026-09-30T18:30:00Z",
        end: "2026-12-31T18:30:00Z",
        bookings: 3,
        bookingValue: 30000,
        collected: 10800,
        paidCount: 1,
        counts: { confirmed: 1, payment_pending: 2 },
        basis: "Records created in this India-time period.",
      },
    });
    mount(AdminReportsPage);
    fireEvent.change(screen.getByLabelText("Reporting period"), { target: { value: "quarterly" } });
    fireEvent.change(screen.getByLabelText("Date within period"), {
      target: { value: "2026-10-01" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Generate report" }));
    await screen.findByText("Payments currently paid");
    expect(api).toHaveBeenCalledWith({
      action: "reports",
      period: "quarterly",
      date: "2026-10-01",
    });
    expect(screen.getByText(/Booking value:/)).toBeTruthy();
  });
  it("drills down from payouts bookings count to show individual guest, unit and booking links", async () => {
    api.mockResolvedValue({
      data: {
        rows: [
          {
            id: "bk-1",
            reference: "STAYCO-101",
            propertyId: "prop-1",
            propertyName: "Vruksha Vihaar Nature Stay",
            unitName: "1 BHK Cottage",
            ownerId: "owner-1",
            ownerName: "Venugopal Rao",
            ownerPhone: "9876543210",
            guestId: "guest-1",
            guestName: "Srinivas G",
            guestEmail: "srinivas@example.com",
            guests: 2,
            checkIn: "2026-12-01",
            checkOut: "2026-12-02",
            bookingStatus: "confirmed",
            paymentStatus: "paid",
            gross: 5400,
            commissionPercent: 8,
            commission: 432,
            net: 4968,
            gstOut: 0,
            gstIn: 0,
            gstNet: 0,
            payoutStatus: "eligible",
            settlementStatus: "unpaid",
          },
          {
            id: "bk-2",
            reference: "STAYCO-102",
            propertyId: "prop-1",
            propertyName: "Vruksha Vihaar Nature Stay",
            unitName: "2 BHK Cottage",
            ownerId: "owner-1",
            ownerName: "Venugopal Rao",
            guestId: "guest-2",
            guestName: "Deepak K",
            guests: 4,
            checkIn: "2026-12-20",
            checkOut: "2026-12-22",
            bookingStatus: "confirmed",
            paymentStatus: "paid",
            gross: 12960,
            commissionPercent: 8,
            commission: 1037,
            net: 11923,
            gstOut: 0,
            gstIn: 0,
            gstNet: 0,
            payoutStatus: "upcoming",
            settlementStatus: "unpaid",
          },
        ],
        defaultCommissionPercent: 8,
      },
    });
    mount(AdminPayoutsPage);
    expect(await screen.findByText("Venugopal Rao")).toBeTruthy();
    const bookingsTrigger = screen.getByRole("button", {
      name: /View 2 booking details for Vruksha Vihaar Nature Stay/i,
    });
    fireEvent.click(bookingsTrigger);
    expect(screen.getByRole("link", { name: "STAYCO-101" }).getAttribute("href")).toBe(
      "/admin/bookings/bk-1",
    );
    expect(screen.getByRole("link", { name: "Srinivas G" }).getAttribute("href")).toBe(
      "/admin/guests/guest-1",
    );
    expect(screen.getByText("1 BHK Cottage")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Ready to pay \(1\)/i }));
    expect(screen.getByRole("link", { name: "STAYCO-101" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "STAYCO-102" })).toBeNull();
  });
  it("filters support tickets by search query, status, and priority", async () => {
    api.mockResolvedValue({
      data: {
        rows: [
          {
            id: "ticket-urgent-1",
            subject: "Check-in keypad locked",
            name: "Ananya",
            email: "ananya@example.com",
            status: "open",
            priority: "urgent",
            updatedAt: "2026-12-18T06:51:31.000Z",
          },
          {
            id: "ticket-low-2",
            subject: "Invoice copy request",
            name: "Vikram",
            email: "vikram@example.com",
            status: "resolved",
            priority: "low",
            updatedAt: "2026-12-17T06:51:31.000Z",
          },
        ],
      },
    });
    mount(AdminSupportPage);
    expect(await screen.findByText("Check-in keypad locked")).toBeTruthy();
    expect(screen.getByText("Invoice copy request")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Filter by ticket status"), {
      target: { value: "open" },
    });
    expect(screen.getByText("Check-in keypad locked")).toBeTruthy();
    expect(screen.queryByText("Invoice copy request")).toBeNull();

    fireEvent.change(screen.getByLabelText("Filter by ticket status"), {
      target: { value: "all" },
    });
    fireEvent.change(screen.getByLabelText("Filter by ticket priority"), {
      target: { value: "low" },
    });
    expect(screen.queryByText("Check-in keypad locked")).toBeNull();
    expect(screen.getByText("Invoice copy request")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Filter by ticket priority"), {
      target: { value: "all" },
    });
    fireEvent.change(screen.getByLabelText("Search tickets"), {
      target: { value: "ananya@example.com" },
    });
    expect(screen.getByText("Check-in keypad locked")).toBeTruthy();
    expect(screen.queryByText("Invoice copy request")).toBeNull();
  });
  it("does not claim missing job heartbeats are healthy", async () => {
    api.mockResolvedValue({
      data: {
        checkedAt: "2026-09-16",
        firestoreMs: 20,
        auth: "Current staff account verified",
        automaticEmails: false,
        emailQueue: { failed: 1 },
        jobs: [],
        externalStatus: "Provider availability is not probed.",
      },
    });
    mount(AdminSystemHealthPage);
    expect(await screen.findByText(/not a successful health check/)).toBeTruthy();
    expect(screen.getByText("Automatic emails paused")).toBeTruthy();
  });
});
