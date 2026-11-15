import { useEffect, useRef, useState } from "react";
import {
  sendBookingMessage,
  subscribeToBookingMessages,
  type BookingChatMessage,
} from "@/services/chatService";
import { Loader2, MessageSquare, Send, X, User } from "lucide-react";
import { toast } from "sonner";

interface BookingChatDrawerProps {
  bookingId: string;
  bookingReference?: string;
  propertyId: string;
  propertyName: string;
  currentUserId: string;
  currentUserName: string;
  currentUserRole: "guest" | "owner" | "host" | "admin";
  recipientId: string;
  recipientName: string;
  onClose: () => void;
}

export function BookingChatDrawer({
  bookingId,
  bookingReference,
  propertyId,
  propertyName,
  currentUserId,
  currentUserName,
  currentUserRole,
  recipientId,
  recipientName,
  onClose,
}: BookingChatDrawerProps) {
  const [messages, setMessages] = useState<BookingChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsubscribe = subscribeToBookingMessages(bookingId, (newMsgs) => {
      setMessages(newMsgs);
    });
    return () => unsubscribe();
  }, [bookingId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const textToSend = inputText.trim();
    setInputText("");

    try {
      setSending(true);
      await sendBookingMessage(
        bookingId,
        propertyId,
        recipientId,
        textToSend,
        currentUserId,
        currentUserName,
        currentUserRole,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send message.");
      setInputText(textToSend);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/40 backdrop-blur-xs transition-opacity animate-in fade-in">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1b2e4b] text-white font-bold text-sm shadow-xs">
              {recipientName.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 leading-tight">
                {recipientName}
              </h2>
              <p className="text-[11px] font-medium text-slate-500 mt-0.5 truncate max-w-[220px]">
                {propertyName} · {bookingReference || bookingId.slice(0, 8)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"
            aria-label="Close chat"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#f8fafc]">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center p-6 text-slate-400">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 mb-3">
                <MessageSquare className="h-6 w-6" />
              </span>
              <p className="text-xs font-semibold text-slate-600">Start the conversation</p>
              <p className="mt-1 text-[11px] max-w-xs text-slate-500">
                Coordinate check-in time, ask questions about parking, landmarks, or key collection.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.senderId === currentUserId;
              const formattedTime = msg.createdAt.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              });

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed shadow-2xs ${
                      isMine
                        ? "bg-[#1b2e4b] text-white rounded-br-xs"
                        : "bg-white text-slate-800 border border-slate-200/80 rounded-bl-xs"
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 px-1 text-[10px] text-slate-400">
                    <span>{isMine ? "You" : msg.senderName}</span>
                    <span>•</span>
                    <span>{formattedTime}</span>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Message Input Footer */}
        <form
          onSubmit={handleSend}
          className="border-t border-slate-200 bg-white p-3.5 flex items-center gap-2"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type your message..."
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 outline-none focus:border-[#1b2e4b] focus:bg-white focus:ring-1 focus:ring-[#1b2e4b]"
          />
          <button
            type="submit"
            disabled={sending || !inputText.trim()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1b2e4b] text-white shadow-xs hover:bg-[#243d64] disabled:opacity-40 transition cursor-pointer"
            aria-label="Send message"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

