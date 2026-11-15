// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { BookingCancellationModal } from "./BookingCancellationModal";

afterEach(() => {
  cleanup();
});

const mockCancel = vi.fn().mockResolvedValue({ outcome: "cancelled" });

vi.mock("@/services/individualBookingService", () => ({
  cancelGuestBooking: (...args: unknown[]) => mockCancel(...args),
}));

describe("BookingCancellationModal", () => {
  it("renders transparent refund estimate and requires agreement before cancelling", async () => {
    const onCancelled = vi.fn();
    const onClose = vi.fn();

    render(
      <BookingCancellationModal
        bookingId="b_test_123"
        bookingReference="STAY-456"
        propertyName="Vruksha Vihaar Nature Stay"
        checkIn="2026-12-01"
        totalAmount={12000}
        cancellationPolicyDescription="Free cancellation up to 48 hours before check-in."
        refundableAmount={12000}
        onClose={onClose}
        onCancelled={onCancelled}
      />,
    );

    expect(screen.getByText(/Are you sure you want to cancel your stay/)).toBeInTheDocument();
    expect(screen.getByText("₹12,000", { selector: ".text-slate-900" })).toBeInTheDocument();
    expect(screen.getByText("Free cancellation up to 48 hours before check-in.")).toBeInTheDocument();

    const submitBtn = screen.getByRole("button", { name: /confirm & cancel booking/i });
    expect(submitBtn).toBeDisabled();

    // Check agreement checkbox
    const checkbox = screen.getByRole("checkbox");
    fireEvent.click(checkbox);
    expect(submitBtn).toBeEnabled();

    // Click cancel
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockCancel).toHaveBeenCalledWith("b_test_123");
      expect(onCancelled).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });
});

