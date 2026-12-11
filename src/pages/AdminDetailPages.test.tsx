// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AdminOwnerDetailPage } from "./AdminOwnerDetailPage";
import { AdminGuestDetailPage } from "./AdminGuestDetailPage";
import { AdminPage } from "./AdminPage";

const { getAdminDirectoryMock } = vi.hoisted(() => ({
  getAdminDirectoryMock: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

vi.mock("@/lib/firebase", () => ({
  firestore: {},
  firebaseFunctions: null,
  firebaseAuth: null,
  firebaseStorage: null,
  isGoogleAuthEnabled: false,
  isPhoneAuthEnabled: false,
}));

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({ role: "super_admin" }),
}));

vi.mock("@/services/operationsService", () => ({
  adminOperation: vi.fn(),
  getAdminDirectory: getAdminDirectoryMock,
}));

const mockDocData = {
  id: "user_123",
  displayName: "Devendra Verma",
  email: "devendra@example.com",
  mobileNumber: "+91 98765 43210",
  alternateMobileNumber: "+91 98765 43211",
  status: "active",
  role: "owner",
  hostRecordId: "HOST-1001",
};

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  doc: vi.fn((_fs, _c, id) => ({ id })),
  query: vi.fn(),
  where: vi.fn(),
  limit: vi.fn(),
  orderBy: vi.fn(),
  getDoc: vi.fn().mockResolvedValue({
    exists: () => true,
    id: "user_123",
    data: () => mockDocData,
  }),
  getDocs: vi.fn().mockResolvedValue({
    forEach: vi.fn(),
    docs: [],
  }),
  updateDoc: vi.fn().mockResolvedValue(undefined),
}));

describe("Admin Detail Pages", () => {
  it("renders AdminOwnerDetailPage with host profile and summary stats", async () => {
    render(
      <MemoryRouter initialEntries={["/admin/owners/user_123"]}>
        <Routes>
          <Route path="/admin/owners/:id" element={<AdminOwnerDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Devendra Verma")).toBeInTheDocument();
      expect(screen.getByText("devendra@example.com")).toBeInTheDocument();
      expect(screen.getByText(/Properties Portfolio/)).toBeInTheDocument();
      expect(screen.getByText(/Bookings Activity/)).toBeInTheDocument();
    });
  });

  it("renders AdminGuestDetailPage with guest profile and reservation table", async () => {
    render(
      <MemoryRouter initialEntries={["/admin/guests/user_123"]}>
        <Routes>
          <Route path="/admin/guests/:id" element={<AdminGuestDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Devendra Verma")).toBeInTheDocument();
      expect(screen.getByText("devendra@example.com")).toBeInTheDocument();
      expect(screen.getByText(/Reservation History/)).toBeInTheDocument();
      expect(screen.getByText(/Total Reservations/)).toBeInTheDocument();
    });
  });

  it("links guests in AdminPage directory to guest profile and opens guest bookings history modal", async () => {
    getAdminDirectoryMock.mockResolvedValue([
      {
        id: "guest-1",
        displayName: "Venugopal Pattipaka",
        email: "",
        phone: "+919876543210",
        status: "active",
        role: "guest",
        propertyCount: 0,
        bookingCount: 2,
        confirmedBookingCount: 1,
        totalSpent: 12960,
        lastBooking: {
          id: "bk-9",
          reference: "STAYCO-900",
          propertyId: "prop-1",
          propertyName: "Vruksha Vihaar Nature Stay",
          checkIn: "2026-12-10",
          checkOut: "2026-12-12",
          status: "confirmed",
          paymentStatus: "paid",
          totalAmount: 12960,
        },
        recentBookings: [
          {
            id: "bk-9",
            reference: "STAYCO-900",
            propertyId: "prop-1",
            propertyName: "Vruksha Vihaar Nature Stay",
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
            status: "confirmed",
            paymentStatus: "paid",
            totalAmount: 12960,
          },
        ],
      },
    ]);

    render(
      <MemoryRouter initialEntries={["/admin/guests"]}>
        <Routes>
          <Route
            path="/admin/guests"
            element={<AdminPage title="Guests" collectionName="users" directory="guests" />}
          />
        </Routes>
      </MemoryRouter>,
    );

    const profileLink = await screen.findByRole("link", { name: /Venugopal Pattipaka/i });
    expect(profileLink.getAttribute("href")).toBe("/admin/guests/guest-1");
    expect(screen.getByText("+919876543210")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /2 bookings/i }));
    expect(screen.getByText("Venugopal Pattipaka — Bookings History")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "STAYCO-900" }).getAttribute("href")).toBe(
      "/admin/bookings/bk-9",
    );
    expect(
      screen.getByRole("link", { name: "Vruksha Vihaar Nature Stay" }).getAttribute("href"),
    ).toBe("/admin/properties/prop-1");
  });
});
