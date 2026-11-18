import { describe, it, expect, vi } from "vitest";
import {
  generateAutomatedHostReply,
  sendBookingMessage,
  subscribeToBookingMessages,
} from "./chatService";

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

  describe("Automated Host Reply Assistant", () => {
    const context = {
      checkInTime: "01:00 PM",
      checkOutTime: "11:00 AM",
      location: "Vikarabad, Telangana",
      address: "Survey 42, Ananthagiri Hills",
      hostPhone: "+91 98765 43210",
      stayCheckIn: "2026-11-20",
      stayCheckOut: "2026-11-22",
    };

    it("accurately answers check-in and check-out timing queries", () => {
      const reply = generateAutomatedHostReply("What time is check-in?", "Mango County", context);
      expect(reply).toContain("Check-in at Mango County is from 01:00 PM onwards");
      expect(reply).toContain("check-out is by 11:00 AM");
      expect(reply).toContain("2026-11-20 to 2026-11-22");
    });

    it("accurately answers parking queries", () => {
      const reply = generateAutomatedHostReply("Where can I park my car?", "Mango County", context);
      expect(reply).toContain("Free guest parking is available on-premise at Mango County");
    });

    it("accurately answers luggage queries", () => {
      const reply = generateAutomatedHostReply("Can I drop luggage early?", "Mango County", context);
      expect(reply).toContain("Early luggage drop is usually accommodated");
    });

    it("accurately answers directions and location queries", () => {
      const reply = generateAutomatedHostReply("How to reach the property?", "Mango County", context);
      expect(reply).toContain("Survey 42, Ananthagiri Hills");
    });

    it("accurately answers wifi queries", () => {
      const reply = generateAutomatedHostReply("What is the wifi password?", "Mango County", context);
      expect(reply).toContain("Complimentary high-speed Wi-Fi is available");
    });

    it("provides polite fallback acknowledgment for other inquiries", () => {
      const reply = generateAutomatedHostReply("Can we have a bonfire?", "Mango County", context);
      expect(reply).toContain("We have notified the host of Mango County");
    });
  });
});

