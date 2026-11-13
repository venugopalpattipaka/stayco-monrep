// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
import {
  AdminBookingsPage,
  AdminPaymentsPage,
  AdminReportsPage,
  AdminSupportDetailPage,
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
  it("filters payments by booking and provider references", async () => {
    api.mockResolvedValue({
      data: {
        rows: [
          {
            id: "payment-1",
            bookingReference: "STAYCO-001",
            bookingId: "booking-1",
            amountRupees: 6480,
            paymentStatus: "paid",
            bookingStatus: "confirmed",
            razorpayOrderId: "order_abc123",
            razorpayPaymentId: "pay_xyz789",
          },
          {
            id: "payment-2",
            bookingReference: "STAYCO-002",
            bookingId: "booking-2",
            amountRupees: 9720,
            paymentStatus: "failed",
            bookingStatus: "payment_pending",
          },
        ],
      },
    });
    mount(AdminPaymentsPage);
    expect(await screen.findByText("STAYCO-001")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "order_abc123" } });
    expect(screen.getByText("STAYCO-001")).toBeTruthy();
    expect(screen.queryByText("STAYCO-002")).toBeNull();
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
