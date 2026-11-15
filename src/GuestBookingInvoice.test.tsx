// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GuestBookingInvoice from "./GuestBookingInvoice";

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
});
