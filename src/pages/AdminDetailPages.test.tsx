// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AdminOwnerDetailPage } from "./AdminOwnerDetailPage";
import { AdminGuestDetailPage } from "./AdminGuestDetailPage";

afterEach(() => {
  cleanup();
});

vi.mock("@/lib/firebase", () => ({
  firestore: {},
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
});
