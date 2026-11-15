import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import { OwnerShell } from "@/layouts/OwnerShell";
import { checkInBooking, decideBookingRequest } from "@/services/bookingService";
import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Filter,
  KeyRound,
  Loader2,
  Mail,
  Phone,
  Search,
  User,
  Users,
  XCircle,
  AlertTriangle,
  Building,
  MessageSquare,
} from "lucide-react";
import { BookingChatDrawer } from "@/components/BookingChatDrawer";

type OwnerBooking = {
  id: string;
  guestId?: string;
  propertyId?: string;
  propertyName?: string;
  status: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  totalAmount: number;
  bookingReference?: string;
  unitName?: string;
  guestDetails?: {
    fullName?: string;
    email?: string;
    phone?: string;
  };
  specialRequests?: string;
  estimatedArrivalTime?: string;
  checkedIn?: boolean;
};

function formatDate(value?: string) {
  if (!value) return "—";
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(parsed);
}

function calculateNights(checkIn?: string, checkOut?: string): number {
  if (!checkIn || !checkOut) return 1;
  const inDate = new Date(`${checkIn}T00:00:00`);
  const outDate = new Date(`${checkOut}T00:00:00`);
  const diffTime = outDate.getTime() - inDate.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays > 0 ? diffDays : 1;
}

export function OwnerBookingsPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<OwnerBooking[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "requested" | "confirmed" | "checked_in" | "completed" | "cancelled"
  >("all");
  const [activeChatBooking, setActiveChatBooking] = useState<OwnerBooking | null>(null);

  useEffect(() => {
    if (!firestore || !user) return;
    return onSnapshot(
      query(
        collection(firestore, "bookings"),
        where("ownerId", "==", user.uid),
        orderBy("createdAt", "desc"),
      ),
      (snapshot) =>
        setBookings(
          snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as OwnerBooking),
        ),
      (reason) => setError(reason.message),
    );
  }, [user]);

  async function decide(bookingId: string, decision: "accept" | "reject") {
    setBusy(bookingId);
    setError(null);
    try {
      await decideBookingRequest({ bookingId, decision });
      toast.success(
        decision === "accept"
          ? "Booking request accepted! Guest has been confirmed."
          : "Booking request declined.",
      );
    } catch (reason) {
      const msg = reason instanceof Error ? reason.message : "Could not update this booking.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(null);
    }
  }

  async function checkIn(bookingId: string) {
    const code = codes[bookingId]?.trim();
    if (!code || code.length !== 6) {
      const msg = "Please enter the 6-digit confirmation code provided by the guest.";
      setError(msg);
      toast.error(msg);
      return;
    }
    setBusy(bookingId);
    setError(null);
    try {
      await checkInBooking({ bookingId, code });
      setCodes((current) => ({ ...current, [bookingId]: "" }));
      toast.success("Guest check-in confirmed successfully!");
    } catch (reason) {
      const msg = reason instanceof Error ? reason.message : "Could not confirm check-in.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(null);
    }
  }

  const counts = useMemo(() => {
    return {
      all: bookings.length,
      requested: bookings.filter((b) => b.status === "requested").length,
      confirmed: bookings.filter((b) => b.status === "confirmed" && !b.checkedIn).length,
      checked_in: bookings.filter((b) => b.checkedIn).length,
      completed: bookings.filter((b) => b.status === "completed").length,
      cancelled: bookings.filter((b) => b.status === "cancelled" || b.status === "rejected").length,
    };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((booking) => {
      // Status filter
      if (statusFilter === "requested" && booking.status !== "requested") return false;
      if (statusFilter === "confirmed" && (booking.status !== "confirmed" || booking.checkedIn))
        return false;
      if (statusFilter === "checked_in" && !booking.checkedIn) return false;
      if (statusFilter === "completed" && booking.status !== "completed") return false;
      if (
        statusFilter === "cancelled" &&
        booking.status !== "cancelled" &&
        booking.status !== "rejected"
      )
        return false;

      // Text search
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const ref = (booking.bookingReference ?? booking.id).toLowerCase();
      const guest = (booking.guestDetails?.fullName ?? "").toLowerCase();
      const email = (booking.guestDetails?.email ?? "").toLowerCase();
      const phone = (booking.guestDetails?.phone ?? "").toLowerCase();
      const unit = (booking.unitName ?? "").toLowerCase();

      return (
        ref.includes(q) ||
        guest.includes(q) ||
        email.includes(q) ||
        phone.includes(q) ||
        unit.includes(q)
      );
    });
  }, [bookings, statusFilter, searchQuery]);

  return (
    <OwnerShell title="Booking Requests & Stays">
      <div className="space-y-6">
        {/* Header & Subtitle */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-500">
              Manage booking requests, verify 6-digit check-in confirmation codes, and view stay
              histories.
            </p>
          </div>
          {counts.requested > 0 && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 shadow-xs">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500"></span>
              </span>
              <span>
                {counts.requested} booking request{counts.requested === 1 ? "" : "s"} awaiting your
                review
              </span>
            </div>
          )}
        </div>

        {/* Global Error Banner */}
        {error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-xs font-semibold text-red-700 underline hover:text-red-900"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Search and Filter Tabs */}
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search guest, reference code, or unit..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 shadow-xs transition focus:border-[#1b2e4b] focus:outline-none focus:ring-2 focus:ring-[#1b2e4b]/10"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 hover:text-slate-600"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Quick Summary Pill */}
            <div className="text-xs text-slate-500">
              Showing <span className="font-semibold text-slate-900">{filteredBookings.length}</span>{" "}
              of {bookings.length} reservations
            </div>
          </div>

          {/* Status Tabs */}
          <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-2 text-xs font-medium sm:text-sm">
            {[
              { id: "all", label: "All Stays", count: counts.all },
              { id: "requested", label: "Action Required", count: counts.requested, highlight: true },
              { id: "confirmed", label: "Upcoming Confirmed", count: counts.confirmed },
              { id: "checked_in", label: "Checked In", count: counts.checked_in },
              { id: "completed", label: "Completed", count: counts.completed },
              { id: "cancelled", label: "Cancelled", count: counts.cancelled },
            ].map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() =>
                    setStatusFilter(
                      tab.id as "all" | "requested" | "confirmed" | "checked_in" | "completed" | "cancelled",
                    )
                  }
                  className={`flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 transition-all ${
                    active
                      ? "bg-[#1b2e4b] font-semibold text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      active
                        ? "bg-white/20 text-white"
                        : tab.highlight && tab.count > 0
                          ? "bg-amber-100 font-bold text-amber-800"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bookings List / Cards */}
        {filteredBookings.length > 0 ? (
          <div className="space-y-4">
            {filteredBookings.map((booking) => {
              const nights = calculateNights(booking.checkIn, booking.checkOut);
              const isBusy = busy === booking.id;
              const inputCode = codes[booking.id] ?? "";

              return (
                <article
                  key={booking.id}
                  className={`overflow-hidden rounded-2xl border bg-white shadow-xs transition hover:shadow-md ${
                    booking.status === "requested"
                      ? "border-amber-300 ring-1 ring-amber-200"
                      : "border-slate-200"
                  }`}
                >
                  <div className="p-5 sm:p-6">
                    {/* Header: Reference, Unit, Dates & Status */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                          to={`/booking/${booking.id}`}
                          className="group inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[#1b2e4b] hover:text-[#243d64] hover:underline"
                        >
                          <span>{booking.bookingReference ?? booking.id}</span>
                          <ExternalLink className="h-3.5 w-3.5 text-slate-400 group-hover:text-slate-600" />
                        </Link>

                        {booking.unitName && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                            <Building className="h-3 w-3 text-slate-500" />
                            {booking.unitName}
                          </span>
                        )}
                      </div>

                      {/* Status Badge */}
                      <div>
                        {booking.checkedIn ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            Checked In
                          </span>
                        ) : booking.status === "requested" ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 border border-amber-200">
                            <Clock className="h-3.5 w-3.5 text-amber-600 animate-spin" />
                            Request Pending
                          </span>
                        ) : booking.status === "confirmed" ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 border border-blue-200">
                            <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" />
                            Confirmed Stay
                          </span>
                        ) : booking.status === "completed" ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 border border-slate-200">
                            Completed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 border border-rose-200">
                            <XCircle className="h-3.5 w-3.5 text-rose-600" />
                            {booking.status}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Body: Guest details, stay timeline, pricing */}
                    <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                      {/* Guest details */}
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Guest Details
                        </p>
                        <div className="mt-1.5 space-y-1">
                          <p className="flex items-center gap-2 font-semibold text-slate-900">
                            <User className="h-4 w-4 text-slate-400" />
                            {booking.guestDetails?.fullName ?? "Guest"}
                          </p>
                          {booking.guestDetails?.email && (
                            <p className="flex items-center gap-2 text-xs text-slate-500">
                              <Mail className="h-3.5 w-3.5 text-slate-400" />
                              <a
                                href={`mailto:${booking.guestDetails.email}`}
                                className="hover:underline"
                              >
                                {booking.guestDetails.email}
                              </a>
                            </p>
                          )}
                          {booking.guestDetails?.phone && (
                            <p className="flex items-center gap-2 text-xs text-slate-500">
                              <Phone className="h-3.5 w-3.5 text-slate-400" />
                              <a
                                href={`tel:${booking.guestDetails.phone}`}
                                className="hover:underline"
                              >
                                {booking.guestDetails.phone}
                              </a>
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Stay dates */}
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Stay Duration
                        </p>
                        <div className="mt-1.5 space-y-1">
                          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <Calendar className="h-4 w-4 text-slate-400" />
                            {formatDate(booking.checkIn)} → {formatDate(booking.checkOut)}
                          </p>
                          <p className="text-xs text-slate-500">
                            {nights} night{nights === 1 ? "" : "s"} stay
                          </p>
                        </div>
                      </div>

                      {/* Occupancy */}
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Occupancy
                        </p>
                        <div className="mt-1.5 flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <Users className="h-4 w-4 text-slate-400" />
                          <span>
                            {booking.guestCount} guest{booking.guestCount === 1 ? "" : "s"}
                          </span>
                        </div>
                      </div>

                      {/* Total Amount */}
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Total Amount
                        </p>
                        <div className="mt-1.5">
                          <p className="text-lg font-bold text-slate-900">
                            ₹{Number(booking.totalAmount || 0).toLocaleString("en-IN")}
                          </p>
                          <p className="text-xs text-slate-400">Gross reservation value</p>
                        </div>
                      </div>
                    </div>

                    {(booking.specialRequests || booking.estimatedArrivalTime) && (
                      <div className="mt-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 p-3 text-xs text-slate-800">
                        {booking.estimatedArrivalTime && (
                          <p className="font-semibold text-amber-900">
                            Estimated Arrival: <span className="font-bold text-slate-900">{booking.estimatedArrivalTime}</span>
                          </p>
                        )}
                        {booking.specialRequests && (
                          <p className="mt-1 text-slate-700">
                            <span className="font-bold text-amber-900">Special Request: </span>
                            <span className="italic">"{booking.specialRequests}"</span>
                          </p>
                        )}
                      </div>
                    )}

                    {/* Operational Action Controls */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
                      {/* Left: Request Decisions OR Check-in Verification Form */}
                      <div className="flex flex-wrap items-center gap-3">
                        {booking.status === "requested" && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void decide(booking.id, "reject")}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5" />
                              )}
                              <span>Decline</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void decide(booking.id, "accept")}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              <span>Accept Request</span>
                            </button>
                          </div>
                        )}

                        {booking.status === "confirmed" && !booking.checkedIn && (
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="relative">
                              <KeyRound className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                value={inputCode}
                                onChange={(e) => {
                                  const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                                  setCodes((prev) => ({ ...prev, [booking.id]: val }));
                                }}
                                placeholder="6-digit code"
                                className="w-32 rounded-xl border border-slate-300 bg-white py-1.5 pl-8 pr-3 font-mono text-xs font-semibold tracking-wider text-slate-900 placeholder-slate-400 focus:border-[#1b2e4b] focus:outline-none focus:ring-1 focus:ring-[#1b2e4b]"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={isBusy || inputCode.length !== 6}
                              title={inputCode.length !== 6 ? "Enter the complete 6-digit check-in code" : undefined}
                              onClick={() => void checkIn(booking.id)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#243d64] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 active:scale-95"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              <span>Confirm Check-in</span>
                            </button>
                            <span className="text-[11px] text-slate-400">
                              (Provided on guest invoice)
                            </span>
                          </div>
                        )}

                        {booking.checkedIn && (
                          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            <span>Guest successfully checked in on property</span>
                          </div>
                        )}
                      </div>

                      {/* Right: Message Guest & Link to full details */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveChatBooking(booking)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition active:scale-98 cursor-pointer"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-blue-600" />
                          <span>Message Guest</span>
                        </button>
                        <Link
                          to={`/booking/${booking.id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] hover:text-[#243d64] hover:underline"
                        >
                          <span>View Receipt</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Filter className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-bold text-slate-900">No bookings match your filter</h3>
            <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
              {searchQuery
                ? `No reservations matching "${searchQuery}". Try clearing the search keyword.`
                : "No bookings found in this category yet. When guests make reservations, they will appear here."}
            </p>
            {(searchQuery || statusFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("all");
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
              >
                Reset filters
              </button>
            )}
          </div>
        )}
        {activeChatBooking && user && (
          <BookingChatDrawer
            bookingId={activeChatBooking.id}
            bookingReference={activeChatBooking.bookingReference}
            propertyId={activeChatBooking.propertyId || "unknown"}
            propertyName={activeChatBooking.propertyName || activeChatBooking.unitName || "StayCo Stay"}
            currentUserId={user.uid}
            currentUserName={user.displayName || "Host"}
            currentUserRole="owner"
            recipientId={activeChatBooking.guestId || "guest"}
            recipientName={activeChatBooking.guestDetails?.fullName || "Guest"}
            onClose={() => setActiveChatBooking(null)}
          />
        )}
      </div>
    </OwnerShell>
  );
}

export default OwnerBookingsPage;
