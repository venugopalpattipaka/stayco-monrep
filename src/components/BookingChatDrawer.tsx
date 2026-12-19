import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  generateAutomatedHostReply,
  sendBookingMessage,
  subscribeToBookingMessages,
  type BookingChatMessage,
  type PropertyChatContext,
} from "@/services/chatService";
import { ArrowLeft, Home, Loader2, MessageSquare, Send, X } from "lucide-react";
import { toast } from "sonner";

export interface BookingChatDrawerProps {
  bookingId: string;
  bookingReference?: string;
  propertyId: string;
  propertyName: string;
  currentUserId: string;
  currentUserName: string;
  currentUserRole: "guest" | "owner" | "host" | "admin";
  recipientId: string;
  recipientName: string;
  propertyDetails?: PropertyChatContext;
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
  propertyDetails,
  onClose,
}: BookingChatDrawerProps) {
  const [messages, setMessages] = useState<BookingChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    const unsubscribe = subscribeToBookingMessages(bookingId, (newMsgs) => {
      setMessages(newMsgs);
    });
    return () => unsubscribe();
  }, [bookingId]);

  useEffect(() => {
    if (typeof messagesEndRef.current?.scrollIntoView === "function") {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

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

      // Automated instant assistant for guest messages
      if (currentUserRole === "guest") {
        setIsTyping(true);
        setTimeout(async () => {
          try {
            const autoReply = generateAutomatedHostReply(
              textToSend,
              propertyName,
              propertyDetails,
            );
            await sendBookingMessage(
              bookingId,
              propertyId,
              currentUserId,
              autoReply,
              recipientId || "host_assistant",
              `${recipientName || "Host"} (Assistant)`,
              "host",
            );
          } catch {
            // Ignore non-critical background auto-reply write failure
          } finally {
            setIsTyping(false);
          }
        }, 750);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send message.");
      setInputText(textToSend);
    } finally {
      setSending(false);
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-modal-title"
      className="fixed inset-x-0 bottom-0 top-16 z-[100] flex items-center justify-center bg-black/60 p-2 sm:p-4 backdrop-blur-xs overscroll-contain transition-opacity animate-in fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex h-[calc(100vh-5.5rem)] sm:h-[600px] max-h-[calc(100vh-5.5rem)] w-full max-w-lg md:max-w-xl flex-col rounded-2xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden border border-slate-200/90 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Navigation & Recipient Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-3.5 sm:px-5 py-3 bg-white gap-2.5 shrink-0 shadow-2xs">
          {/* Left: Back button to return to booking details */}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-100 hover:text-slate-900 transition active:scale-95 cursor-pointer shrink-0"
            aria-label="Back to booking"
            title="Back to booking details"
          >
            <ArrowLeft className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <span>Back</span>
          </button>

          {/* Center: Recipient & Property details */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1 ml-1 sm:ml-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1b2e4b] to-[#2c4a75] text-white font-bold text-xs shadow-xs ring-2 ring-blue-50">
              {recipientName ? recipientName.charAt(0).toUpperCase() : "H"}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 id="chat-modal-title" className="text-xs sm:text-sm font-bold text-slate-900 truncate leading-tight">
                  {recipientName || "Host"}
                </h2>
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-100/80 shrink-0">
                  {currentUserRole === "guest" ? "Host" : "Guest"}
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 truncate max-w-[130px] sm:max-w-[220px]">
                {propertyName} · {bookingReference || bookingId.slice(0, 8)}
              </p>
            </div>
          </div>

          {/* Right: Home navigation & Close button */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-100 hover:text-[#1b2e4b] transition active:scale-95"
              aria-label="Go to Home"
              title="Go to StayCo Home"
            >
              <Home className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span className="hidden sm:inline">Home</span>
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition active:scale-95 cursor-pointer"
              aria-label="Close chat"
              title="Close"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#f8fafc]">
          {messages.length === 0 ? (
            <div className="my-auto flex flex-col items-center justify-center text-center p-6 text-slate-400">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#1b2e4b] mb-3 shadow-xs ring-4 ring-blue-50/50">
                <MessageSquare className="h-6 w-6 text-blue-600" />
              </span>
              <p className="text-xs sm:text-sm font-bold text-slate-800">
                Message {recipientName || (currentUserRole === "guest" ? "Host" : "Guest")}
              </p>
              <p className="mt-1 text-[11px] sm:text-xs max-w-xs text-slate-500 leading-relaxed">
                {currentUserRole === "guest"
                  ? "Coordinate check-in time, ask questions about parking, landmarks, or key collection."
                  : "Share check-in instructions, confirm arrival timing, or assist the guest with stay details."}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-1.5 max-w-xs">
                {(currentUserRole === "guest"
                  ? ["What time is check-in?", "Where can I park?", "Can I drop luggage early?"]
                  : [
                      "Here are your check-in instructions.",
                      "Let us know your estimated arrival time.",
                      "Parking & directions are ready for you.",
                    ]
                ).map((quick) => (
                  <button
                    key={quick}
                    type="button"
                    onClick={() => setInputText(quick)}
                    className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 shadow-2xs hover:border-blue-400 hover:bg-blue-50/60 hover:text-blue-700 transition cursor-pointer"
                  >
                    {quick}
                  </button>
                ))}
              </div>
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
                    className={`max-w-[85%] sm:max-w-[80%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed shadow-2xs ${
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
          {isTyping && (
            <div className="flex flex-col items-start animate-in fade-in duration-200">
              <div className="rounded-2xl rounded-bl-xs bg-white px-3.5 py-2 shadow-2xs border border-slate-200/80 flex items-center gap-2 text-xs text-slate-500">
                <span className="font-medium text-slate-600">{recipientName || "Host"} is typing</span>
                <span className="inline-flex gap-1 items-center">
                  <span className="size-1.5 rounded-full bg-blue-600 animate-bounce [animation-delay:-0.3s]" />
                  <span className="size-1.5 rounded-full bg-blue-600 animate-bounce [animation-delay:-0.15s]" />
                  <span className="size-1.5 rounded-full bg-blue-600 animate-bounce" />
                </span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Message Input Footer */}
        <form
          onSubmit={handleSend}
          className="border-t border-slate-100 bg-white p-3 sm:p-3.5 flex items-center gap-2"
        >
          <input
            ref={inputRef}
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={`Message ${recipientName || (currentUserRole === "guest" ? "host" : "guest")}...`}
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#1b2e4b] focus:bg-white focus:ring-1 focus:ring-[#1b2e4b] transition"
          />
          <button
            type="submit"
            disabled={sending || !inputText.trim()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1b2e4b] text-white shadow-xs hover:bg-[#243d64] disabled:opacity-40 transition active:scale-95 cursor-pointer"
            aria-label="Send message"
            title="Send"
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

  return createPortal(modalContent, document.body);
}

export const BookingChatModal = BookingChatDrawer;
