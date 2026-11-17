import { describe, it, expect, vi } from "vitest";
import { sendBookingMessage, subscribeToBookingMessages } from "./chatService";

const mockAddDoc = vi.fn().mockResolvedValue({ id: "msg_123" });
const mockOnSnapshot = vi.fn();

vi.mock("@/lib/firebase", () => ({
  firestore: {},
  firebaseAuth: null,
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
  serverTimestamp: () => "MOCK_TIMESTAMP",
  addDoc: (...args: unknown[]) => mockAddDoc(...args),
  onSnapshot: (...args: unknown[]) => mockOnSnapshot(...args),
}));

describe("Chat Service", () => {
  it("sends booking chat message with author and recipient attributes", async () => {
    const msgId = await sendBookingMessage(
      "b_456",
      "prop_789",
      "host_111",
      "Can we request an early check-in around 11:30 AM?",
      "guest_222",
      "Aarav",
      "guest",
    );

    expect(msgId).toBe("msg_123");
    expect(mockAddDoc).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({
        bookingId: "b_456",
        propertyId: "prop_789",
        recipientId: "host_111",
        senderId: "guest_222",
        senderName: "Aarav",
        senderRole: "guest",
        text: "Can we request an early check-in around 11:30 AM?",
      }),
    );
  });

  it("subscribes to booking messages and transforms documents cleanly", () => {
    const onMessages = vi.fn();
    mockOnSnapshot.mockImplementation((_q, onNext) => {
      onNext({
        docs: [
          {
            id: "msg_1",
            data: () => ({
              bookingId: "b_456",
              propertyId: "prop_789",
              senderId: "host_111",
              senderName: "Vikram (Host)",
              senderRole: "owner",
              recipientId: "guest_222",
              text: "Yes, early check-in at 11:30 AM is fine!",
              createdAt: "2026-11-15T11:00:00Z",
            }),
          },
        ],
      });
      return vi.fn();
    });

    const unsubscribe = subscribeToBookingMessages("b_456", onMessages);
    expect(onMessages).toHaveBeenCalledWith([
      expect.objectContaining({
        id: "msg_1",
        senderName: "Vikram (Host)",
        senderRole: "owner",
        text: "Yes, early check-in at 11:30 AM is fine!",
      }),
    ]);

    expect(typeof unsubscribe).toBe("function");
  });
});

