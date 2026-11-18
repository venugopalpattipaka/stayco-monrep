import { firebaseAuth, firestore } from "@/lib/firebase";
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";

export interface BookingChatMessage {
  id: string;
  bookingId: string;
  propertyId: string;
  senderId: string;
  senderName: string;
  senderRole: "guest" | "owner" | "host" | "admin";
  recipientId: string;
  text: string;
  createdAt: Date;
}

export interface PropertyChatContext {
  checkInTime?: string;
  checkOutTime?: string;
  location?: string;
  address?: string;
  amenities?: string[];
  hostPhone?: string;
  stayCheckIn?: string;
  stayCheckOut?: string;
}

export function generateAutomatedHostReply(
  userText: string,
  propertyName: string,
  context?: PropertyChatContext,
): string {
  const query = userText.toLowerCase().trim();
  const name = propertyName || "our stay";
  const checkIn = context?.checkInTime || "12:00 PM";
  const checkOut = context?.checkOutTime || "10:00 AM";

  // Check-in / Check-out timing
  if (/\b(check[\s-]?in|check[\s-]?out|timing|timings|what time|arrival time|departure)\b/i.test(query)) {
    const dates = context?.stayCheckIn && context?.stayCheckOut 
      ? ` for your stay dates (${context.stayCheckIn} to ${context.stayCheckOut})`
      : "";
    return `Check-in at ${name} is from ${checkIn} onwards, and check-out is by ${checkOut}${dates}. Early check-in or late check-out is subject to room readiness on the day.`;
  }

  // Parking
  if (/\b(park|parking|car|vehicle|bike|garage)\b/i.test(query)) {
    return `Free guest parking is available on-premise at ${name}. You can pull directly up to the property entrance when you arrive!`;
  }

  // Luggage / Early drop
  if (/\b(luggage|bag|baggage|early drop|drop early|leave luggage|drop bags)\b/i.test(query)) {
    return `Early luggage drop is usually accommodated while the unit is prepared. The host has been notified of your early arrival request and will assist you!`;
  }

  // Directions / Location / Address
  if (/\b(where|location|address|direction|directions|how to reach|how to get|landmark|maps)\b/i.test(query)) {
    const loc = context?.address || context?.location || "";
    return loc
      ? `${name} is located at: ${loc}. Safe travels, and feel free to reach out if you need landmarks on your way!`
      : `${name} location details are listed on your booking page. Safe travels on your way!`;
  }

  // WiFi / Internet
  if (/\b(wifi|wi-fi|internet|password|network)\b/i.test(query)) {
    return `Complimentary high-speed Wi-Fi is available for all guests at ${name}. The network name and password will be shared upon check-in.`;
  }

  // Food / Meals / Kitchen
  if (/\b(food|breakfast|lunch|dinner|meal|meals|kitchen|cook|restaurant|menu)\b/i.test(query)) {
    return `Dining options and meal services are available at ${name}. Please check with the property staff on arrival for meal timings and fresh local preparations!`;
  }

  // Swimming pool
  if (/\b(pool|swimming|swim)\b/i.test(query)) {
    return `The swimming pool at ${name} is open for guests during designated hours. Please adhere to pool safety rules and enjoy your swim!`;
  }

  // Host contact / phone
  if (/\b(contact|phone|call|number|reach|manager)\b/i.test(query)) {
    const phone = context?.hostPhone;
    return phone
      ? `You can reach the property manager at ${phone}. We're excited to host you at ${name}!`
      : `The host has been notified of your message and will reach out to you shortly. You can also view contact details on your booking confirmation!`;
  }

  // Default friendly acknowledgement
  return `Thank you for reaching out! We have notified the host of ${name} about your message: "${userText}". They will reply to you shortly.`;
}

export async function sendBookingMessage(
  bookingId: string,
  propertyId: string,
  recipientId: string,
  text: string,
  senderId: string,
  senderName: string,
  senderRole: "guest" | "owner" | "host" | "admin",
): Promise<string> {
  if (!firestore) throw new Error("Firestore is not configured.");
  if (!text || !text.trim()) throw new Error("Message cannot be empty.");
  if (!bookingId) throw new Error("Booking ID is required.");

  const currentAuthUser = firebaseAuth?.currentUser;
  const effectiveSenderId = senderRole === "host" ? senderId : (currentAuthUser?.uid || senderId);
  if (!effectiveSenderId) throw new Error("Sender ID is required. Please sign in to message.");

  const docRef = await addDoc(collection(firestore, "bookingMessages"), {
    bookingId,
    propertyId: propertyId || "unknown",
    recipientId: recipientId || "unknown",
    senderId: effectiveSenderId,
    senderName: senderName || currentAuthUser?.displayName || "StayCo User",
    senderRole,
    text: text.trim(),
    createdAt: serverTimestamp(),
  });

  return docRef.id;
}

export function subscribeToBookingMessages(
  bookingId: string,
  onMessages: (messages: BookingChatMessage[]) => void,
): () => void {
  if (!firestore || !bookingId) {
    onMessages([]);
    return () => undefined;
  }

  // Simple query without server-side orderBy so that no Firestore composite index is required
  const q = query(
    collection(firestore, "bookingMessages"),
    where("bookingId", "==", bookingId),
    limit(200),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const messages: BookingChatMessage[] = snapshot.docs.map((d) => {
        const data = d.data();
        let createdAtDate = new Date();
        if (data.createdAt && typeof data.createdAt.toDate === "function") {
          createdAtDate = data.createdAt.toDate();
        } else if (data.createdAt && typeof data.createdAt.toMillis === "function") {
          createdAtDate = new Date(data.createdAt.toMillis());
        } else if (data.createdAt) {
          createdAtDate = new Date(data.createdAt);
        }

        return {
          id: d.id,
          bookingId: String(data.bookingId ?? ""),
          propertyId: String(data.propertyId ?? ""),
          senderId: String(data.senderId ?? ""),
          senderName: String(data.senderName ?? "User"),
          senderRole: (data.senderRole as BookingChatMessage["senderRole"]) || "guest",
          recipientId: String(data.recipientId ?? ""),
          text: String(data.text ?? ""),
          createdAt: createdAtDate,
        };
      });

      // Sort client-side by creation time ascending
      messages.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

      onMessages(messages);
    },
    (error) => {
      console.warn("Could not subscribe to booking messages:", error);
    },
  );
}

