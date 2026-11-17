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
  const effectiveSenderId = currentAuthUser?.uid || senderId;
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

  const q = query(
    collection(firestore, "bookingMessages"),
    where("bookingId", "==", bookingId),
    orderBy("createdAt", "asc"),
    limit(100),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const messages: BookingChatMessage[] = snapshot.docs.map((d) => {
        const data = d.data();
        let createdAtDate = new Date();
        if (data.createdAt && typeof data.createdAt.toDate === "function") {
          createdAtDate = data.createdAt.toDate();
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

      onMessages(messages);
    },
    () => {
      onMessages([]);
    },
  );
}

