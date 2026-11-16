// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { BookingChatDrawer } from "./BookingChatDrawer";
import * as chatService from "@/services/chatService";

vi.mock("@/services/chatService", () => ({
  sendBookingMessage: vi.fn().mockResolvedValue("msg_123"),
  subscribeToBookingMessages: vi.fn((_bookingId, callback) => {
    callback([
      {
        id: "m1",
        bookingId: "b_1",
        propertyId: "p_1",
        senderId: "host_1",
        senderName: "Ramesh (Host)",
        senderRole: "host",
        recipientId: "guest_1",
        text: "Welcome to Vruksha Vihaar! Check-in starts at 1:00 PM.",
        createdAt: new Date("2026-11-16T10:00:00Z"),
      },
    ]);
    return () => {};
  }),
}));

describe("BookingChatDrawer / BookingChatModal", () => {
  const onClose = vi.fn();
  const defaultProps = {
    bookingId: "b_1",
    bookingReference: "BK-12345",
    propertyId: "p_1",
    propertyName: "Vruksha Vihaar Nature Stay",
    currentUserId: "guest_1",
    currentUserName: "Aarav",
    currentUserRole: "guest" as const,
    recipientId: "host_1",
    recipientName: "Ramesh",
    onClose,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders recipient details, existing messages, Back button, and Home button", () => {
    render(
      <MemoryRouter>
        <BookingChatDrawer {...defaultProps} />
      </MemoryRouter>,
    );

    // Verify recipient info
    expect(screen.getByText("Ramesh")).toBeTruthy();
    expect(screen.getByText(/Vruksha Vihaar Nature Stay/)).toBeTruthy();
    expect(screen.getByText(/BK-12345/)).toBeTruthy();

    // Verify Back button
    const backBtn = screen.getByRole("button", { name: /Back to booking/i });
    expect(backBtn).toBeTruthy();

    // Verify Home link
    const homeLink = screen.getByRole("link", { name: /Go to Home/i });
    expect(homeLink).toBeTruthy();
    expect(homeLink.getAttribute("href")).toBe("/");

    // Verify Close button
    const closeBtn = screen.getByRole("button", { name: /Close chat/i });
    expect(closeBtn).toBeTruthy();

    // Verify existing message is shown
    expect(screen.getByText("Welcome to Vruksha Vihaar! Check-in starts at 1:00 PM.")).toBeTruthy();
  });

  it("calls onClose when Back button is clicked", () => {
    render(
      <MemoryRouter>
        <BookingChatDrawer {...defaultProps} />
      </MemoryRouter>,
    );

    const backBtn = screen.getByRole("button", { name: /Back to booking/i });
    fireEvent.click(backBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when Close (X) button is clicked", () => {
    render(
      <MemoryRouter>
        <BookingChatDrawer {...defaultProps} />
      </MemoryRouter>,
    );

    const closeBtn = screen.getByRole("button", { name: /Close chat/i });
    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when Escape key is pressed", () => {
    render(
      <MemoryRouter>
        <BookingChatDrawer {...defaultProps} />
      </MemoryRouter>,
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when clicking the modal backdrop", () => {
    render(
      <MemoryRouter>
        <BookingChatDrawer {...defaultProps} />
      </MemoryRouter>,
    );

    const dialogBackdrop = screen.getByRole("dialog");
    fireEvent.click(dialogBackdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("sends message when submitting form", async () => {
    render(
      <MemoryRouter>
        <BookingChatDrawer {...defaultProps} />
      </MemoryRouter>,
    );

    const input = screen.getByPlaceholderText(/Message Ramesh/i);
    fireEvent.change(input, { target: { value: "Can we request early check-in?" } });

    const sendBtn = screen.getByRole("button", { name: /Send message/i });
    fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(chatService.sendBookingMessage).toHaveBeenCalledWith(
        "b_1",
        "p_1",
        "host_1",
        "Can we request early check-in?",
        "guest_1",
        "Aarav",
        "guest",
      );
    });
  });
});
