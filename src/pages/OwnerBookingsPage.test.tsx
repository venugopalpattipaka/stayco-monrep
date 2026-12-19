// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({
  authState: {
    user: { uid: "u-1", displayName: "Tester", email: "tester@stayco.app" },
    roles: ["supervisor", "guest"] as string[],
    role: "supervisor",
    permissions: [],
    authorizedApps: ["host", "guest"],
    profileComplete: true,
    isLoading: false,
    isConfigured: true,
  },
  getSupervisorAssignedProperties: vi.fn().mockResolvedValue({
    properties: [{ id: "prop-1", title: "Vruksha Vihaar Nature Stay" }],
    assignments: [],
  }),
  getSupervisorBookings: vi.fn().mockResolvedValue({
    bookings: [
      {
        id: "bk-1",
        bookingReference: "2612162159001",
        propertyId: "prop-1",
        propertyName: "Vruksha Vihaar Nature Stay",
        unitName: "1 BHK Cottage",
        status: "confirmed",
        checkIn: "2027-01-18",
        checkOut: "2027-01-20",
        guestCount: 2,
        totalAmount: 10800,
        guestDetails: {
          fullName: "Ganesh Labhana",
          email: "guest@example.com",
          phone: "+919876543210",
        },
      },
    ],
  }),
  onSnapshot: vi.fn((_q: unknown, onNext: (snap: { docs: Array<{ id: string; data: () => Record<string, unknown> }> }) => void) => {
    onNext({
      docs: [
        {
          id: "bk-1",
          data: () => ({
            bookingReference: "2612162159001",
            propertyId: "prop-1",
            propertyName: "Vruksha Vihaar Nature Stay",
            unitName: "1 BHK Cottage",
            status: "confirmed",
            checkIn: "2027-01-18",
            checkOut: "2027-01-20",
            guestCount: 2,
            totalAmount: 10800,
            guestDetails: {
              fullName: "Ganesh Labhana",
              email: "guest@example.com",
              phone: "+919876543210",
            },
          }),
        },
      ],
    });
    return () => {};
  }),
}));

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => mocks.authState,
}));

vi.mock("@/layouts/OwnerShell", () => ({
  OwnerShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/services/propertyStaffService", () => ({
  getSupervisorAssignedProperties: mocks.getSupervisorAssignedProperties,
  getSupervisorBookings: mocks.getSupervisorBookings,
  recordCheckIn: vi.fn(),
  submitApprovalRequest: vi.fn(),
}));

vi.mock("@/services/bookingService", () => ({
  checkInBooking: vi.fn(),
  decideBookingRequest: vi.fn(),
}));

vi.mock("@/lib/firebase", () => ({
  firestore: {},
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  onSnapshot: mocks.onSnapshot,
}));

vi.mock("@/components/BookingChatDrawer", () => ({
  BookingChatDrawer: () => null,
}));

import { OwnerBookingsPage } from "@/pages/OwnerBookingsPage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("OwnerBookingsPage receipt & supervisor details behavior", () => {
  it("opens non-financial operational summary modal for Supervisors instead of linking to /booking/:id", async () => {
    mocks.authState.roles = ["supervisor", "guest"];
    mocks.authState.role = "supervisor";

    render(
      <MemoryRouter>
        <OwnerBookingsPage />
      </MemoryRouter>,
    );

    const detailsBtn = await screen.findByRole("button", { name: /view details/i });
    expect(screen.queryByRole("link", { name: /view receipt/i })).toBeNull();

    fireEvent.click(detailsBtn);
    await waitFor(() => {
      expect(screen.getByText("Reservation Operational Summary")).toBeDefined();
    });
    expect(screen.getByText("Guest Contact")).toBeDefined();
    expect(screen.getAllByText("2612162159001").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/₹10,800/)).toBeNull();
  });

  it("links Host Owners directly to /booking/:id via View Receipt", async () => {
    mocks.authState.roles = ["owner", "guest"];
    mocks.authState.role = "owner";

    render(
      <MemoryRouter>
        <OwnerBookingsPage />
      </MemoryRouter>,
    );

    const receiptLink = await screen.findByRole("link", { name: /view receipt/i });
    expect(receiptLink.getAttribute("href")).toBe("/booking/bk-1");
  });
});
