// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { AccountBookingsPage, classifyBookingTab } from "./AccountBookingsPage";

const state = vi.hoisted(() => ({
  user: { uid: "guest-1", email: "guest@example.com" },
  bookings: [] as Array<Record<string, unknown>>,
  properties: {} as Record<
    string,
    { title?: string; name?: string; checkIn?: string; checkOut?: string }
  >,
}));

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({ user: state.user }),
}));

vi.mock("@/lib/firebase", () => ({
  firestore: {},
  isFirebaseConfigured: true,
}));

vi.mock("@/pages/AccountProfilePage", () => ({
  AccountShell: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  doc: (_db: unknown, _col: string, id: string) => ({ id }),
  getDoc: async (ref: { id: string }) => {
    const prop = state.properties[ref.id];
    return {
      exists: () => Boolean(prop),
      data: () => prop,
    };
  },
  onSnapshot: (
    _q: unknown,
    cb: (snap: { docs: Array<{ id: string; data: () => unknown }> }) => void,
  ) => {
    cb({
      docs: state.bookings.map((b) => ({
        id: String(b.id),
        data: () => b,
      })),
    });
    return () => {};
  },
}));

afterEach(() => {
  cleanup();
  state.bookings = [];
  state.properties = {};
});

describe("classifyBookingTab", () => {
  const today = "2026-12-20";

  it("keeps future, current, and checkout-day confirmed bookings in active (Upcoming)", () => {
    expect(classifyBookingTab({ status: "confirmed", checkOut: "2026-12-28" }, today)).toBe(
      "active",
    );
    expect(classifyBookingTab({ status: "confirmed", checkOut: "2026-12-20" }, today)).toBe(
      "active",
    );
    expect(classifyBookingTab({ status: "payment_pending", checkOut: "2026-12-25" }, today)).toBe(
      "active",
    );
  });

  it("classifies past-dated confirmed and completed bookings as past", () => {
    expect(classifyBookingTab({ status: "confirmed", checkOut: "2026-12-19" }, today)).toBe("past");
    expect(classifyBookingTab({ status: "completed", checkOut: "2026-12-22" }, today)).toBe("past");
    expect(
      classifyBookingTab(
        { status: "confirmed", checkOut: "2026-12-20", checkOutTime: "10:00" },
        new Date("2026-12-20T09:30:00+05:30"),
      ),
    ).toBe("active");
    expect(
      classifyBookingTab(
        { status: "confirmed", checkOut: "2026-12-20", checkOutTime: "10:00" },
        new Date("2026-12-20T12:00:00+05:30"),
      ),
    ).toBe("past");
  });

  it("classifies cancelled, rejected, expired, failed, and refunded bookings under cancelled", () => {
    for (const status of [
      "cancelled",
      "cancelled_by_guest",
      "cancelled_by_owner",
      "owner_rejected",
      "expired",
      "payment_failed",
      "refund_pending",
      "refunded",
    ]) {
      expect(classifyBookingTab({ status, checkOut: "2026-12-25" }, today)).toBe("cancelled");
    }
  });
});

describe("AccountBookingsPage", () => {
  it("resolves missing property titles, check-in/out times, booked time, and Upcoming vs Past tabs", async () => {
    state.properties = {
      prop_live: { title: "Vruksha Vihaar Nature Stay", checkIn: "12:00 PM", checkOut: "10:00 AM" },
    };
    state.bookings = [
      {
        id: "bk_future",
        propertyId: "prop_live",
        status: "confirmed",
        checkIn: "2099-01-10",
        checkOut: "2099-01-12",
        guestCount: 2,
        totalAmount: 15552,
        createdAt: "2026-12-19T07:43:00Z",
        bookingMode: "instant",
      },
      {
        id: "bk_past",
        propertyId: "prop_deleted",
        status: "confirmed",
        checkIn: "2020-01-10",
        checkOut: "2020-01-12",
        guestCount: 2,
        totalAmount: 5000,
        bookingMode: "instant",
      },
    ];

    render(
      <MemoryRouter>
        <AccountBookingsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Vruksha Vihaar Nature Stay")).toBeTruthy();
    expect(
      screen.getByText(/2099-01-10 \(from 12:00 PM\) to 2099-01-12 \(until 10:00 AM\)/),
    ).toBeTruthy();
    expect(screen.getByText(/Booked .*19 Dec 2026/i)).toBeTruthy();
    expect(screen.getByText("StayCo booking")).toBeTruthy();
    expect(
      screen.getByText(/2020-01-10 \(from 2:00 PM\) to 2020-01-12 \(until 11:00 AM\)/),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Upcoming" }));
    expect(screen.getByText("Vruksha Vihaar Nature Stay")).toBeTruthy();
    expect(screen.queryByText("StayCo booking")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Past" }));
    expect(screen.getByText("StayCo booking")).toBeTruthy();
    expect(screen.queryByText("Vruksha Vihaar Nature Stay")).toBeNull();
  });
});
