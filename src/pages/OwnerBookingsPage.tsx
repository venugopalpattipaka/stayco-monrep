import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import { OwnerShell } from "@/layouts/OwnerShell";
import { checkInBooking, decideBookingRequest } from "@/services/bookingService";
import {
  getSupervisorAssignedProperties,
  getSupervisorBookings,
  recordCheckIn,
  submitApprovalRequest,
} from "@/services/propertyStaffService";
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
  Plus,
  X,
} from "lucide-react";
import { BookingChatDrawer } from "@/components/BookingChatDrawer";
import { Modal } from "@/components/Modal";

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
  selectedAddOns?: Array<{ id?: string; title: string; quantity: number; amount: number }>;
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
  const { user, roles } = useAuth();
  const isHost = roles.includes("owner");
  const isSupervisor = roles.includes("supervisor") && !isHost;

  const [bookings, setBookings] = useState<OwnerBooking[]>([]);
  const [assignedProperties, setAssignedProperties] = useState<any[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    | "all"
    | "requested"
    | "payment_pending"
    | "confirmed"
    | "checked_in"
    | "completed"
    | "cancelled"
    | "expired"
  >("all");
  const [activeChatBooking, setActiveChatBooking] = useState<OwnerBooking | null>(null);
  const [selectedSupervisorBooking, setSelectedSupervisorBooking] = useState<OwnerBooking | null>(
    null,
  );

  // Request New Booking Modal State (Supervisor)
  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [newPropertyId, setNewPropertyId] = useState("");
  const [newGuestName, setNewGuestName] = useState("");
  const [newGuestPhone, setNewGuestPhone] = useState("");
  const [newGuestEmail, setNewGuestEmail] = useState("");
  const [newCheckIn, setNewCheckIn] = useState("");
  const [newCheckOut, setNewCheckOut] = useState("");
  const [newAmount, setNewAmount] = useState<number>(0);
  const [newReason, setNewReason] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const todayStr = useMemo(() => {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  }, []);

  const conflictingBooking = useMemo(() => {
    if (!newPropertyId || !newCheckIn || !newCheckOut || newCheckIn >= newCheckOut) return null;
    return bookings.find(
      (b) =>
        b.propertyId === newPropertyId &&
        ["confirmed", "payment_pending", "checked_in"].includes(b.status) &&
        b.checkIn < newCheckOut &&
        b.checkOut > newCheckIn,
    );
  }, [newPropertyId, newCheckIn, newCheckOut, bookings]);

  // Owner bookings listener
  useEffect(() => {
    if (isSupervisor) return;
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
  }, [user, isSupervisor]);

  // Supervisor bookings loader
  const loadSupervisorData = async () => {
    try {
      const propRes = await getSupervisorAssignedProperties();
      setAssignedProperties(propRes.properties || []);
      if (!newPropertyId && propRes.properties?.length) {
        setNewPropertyId(propRes.properties[0].id);
      }

      const allBookings: OwnerBooking[] = [];
      for (const p of propRes.properties || []) {
        try {
          const bRes = await getSupervisorBookings(p.id);
          allBookings.push(...(bRes.bookings as any[] || []));
        } catch {
          // continue
        }
      }
      setBookings(allBookings);
    } catch (err: any) {
      setError(err?.message || "Failed to load assigned bookings.");
    }
  };

  useEffect(() => {
    if (!isSupervisor) return;
    void loadSupervisorData();
  }, [isSupervisor]);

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

  async function handleSupervisorCheckIn(bookingId: string) {
    setBusy(bookingId);
    setError(null);
    try {
      await recordCheckIn({ bookingId });
      toast.success("Guest check-in recorded successfully!");
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, checkedIn: true } : b)),
      );
    } catch (reason: any) {
      const msg = reason?.message || "Failed to record guest check-in.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(null);
    }
  }

  const handleCreateBookingRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPropertyId) {
      toast.error("Please select a property.");
      return;
    }
    if (!newCheckIn || !newCheckOut) {
      toast.error("Please specify both check-in and check-out dates.");
      return;
    }
    if (newCheckIn < todayStr) {
      toast.error("Check-in date cannot be in the past.");
      return;
    }
    if (newCheckIn >= newCheckOut) {
      toast.error("Check-out date must be strictly after check-in date.");
      return;
    }
    if (conflictingBooking) {
      toast.error(
        `Requested dates (${newCheckIn} to ${newCheckOut}) conflict with confirmed booking #${conflictingBooking.bookingReference || conflictingBooking.id} (${conflictingBooking.checkIn} to ${conflictingBooking.checkOut}). Please select available dates.`,
      );
      return;
    }
    if (!newGuestName.trim() || !newGuestPhone.trim()) {
      toast.error("Please enter guest name and contact number.");
      return;
    }

    setSubmittingRequest(true);
    try {
      await submitApprovalRequest({
        propertyId: newPropertyId,
        action: "CREATE_BOOKING",
        proposedChanges: {
          checkIn: newCheckIn,
          checkOut: newCheckOut,
          guestName: newGuestName.trim(),
          guestPhone: newGuestPhone.trim(),
          guestEmail: newGuestEmail.trim() || undefined,
          totalAmount: Number(newAmount) || 0,
        },
        reason: newReason.trim() || "Supervisor manual booking creation request",
      });

      toast.success("Booking request submitted for Host approval!");
      setActionModalOpen(false);
      setNewGuestName("");
      setNewGuestPhone("");
      setNewGuestEmail("");
      setNewCheckIn("");
      setNewCheckOut("");
      setNewAmount(0);
      setNewReason("");
    } catch (err: any) {
      toast.error(err?.message || "Failed to submit booking request.");
    } finally {
      setSubmittingRequest(false);
    }
  };

  const isCancelledStatus = (status?: string) => {
    const normalized = (status ?? "").toLowerCase();
    return (
      normalized === "cancelled" ||
      normalized === "canceled" ||
      normalized.startsWith("cancelled_") ||
      normalized.startsWith("canceled_") ||
      normalized === "rejected" ||
      normalized === "owner_rejected" ||
      normalized === "refunded" ||
      normalized === "refund_pending"
    );
  };

  const counts = useMemo(() => {
    const isPaymentPending = (status?: string) =>
      status === "payment_pending" || status === "payment_processing" || status === "owner_accepted";
    return {
      all: bookings.length,
      requested: bookings.filter((b) => b.status === "requested").length,
      payment_pending: bookings.filter((b) => isPaymentPending(b.status)).length,
      confirmed: bookings.filter((b) => b.status === "confirmed" && !b.checkedIn).length,
      checked_in: bookings.filter((b) => b.checkedIn).length,
      completed: bookings.filter((b) => b.status === "completed").length,
      cancelled: bookings.filter((b) => isCancelledStatus(b.status)).length,
      expired: bookings.filter((b) => b.status === "expired" || b.status === "payment_expired").length,
    };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((booking) => {
      // Status filter
      if (statusFilter === "requested" && booking.status !== "requested") return false;
      if (
        statusFilter === "payment_pending" &&
        booking.status !== "payment_pending" &&
        booking.status !== "payment_processing" &&
        booking.status !== "owner_accepted"
      )
        return false;
      if (statusFilter === "confirmed" && (booking.status !== "confirmed" || booking.checkedIn))
        return false;
      if (statusFilter === "checked_in" && !booking.checkedIn) return false;
      if (statusFilter === "completed" && booking.status !== "completed") return false;
      if (statusFilter === "cancelled" && !isCancelledStatus(booking.status)) return false;
      if (
        statusFilter === "expired" &&
        booking.status !== "expired" &&
        booking.status !== "payment_expired"
      )
        return false;

      // Text query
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
        unit.includes(q) ||
        (booking.checkIn && booking.checkIn.toLowerCase().includes(q)) ||
        (booking.checkOut && booking.checkOut.toLowerCase().includes(q))
      );
    });
  }, [bookings, statusFilter, searchQuery]);

  return (
    <OwnerShell
      title="Bookings & Operations"
      subtitle={
        isSupervisor
          ? "View guest reservations, record check-ins, and submit booking requests for host review."
          : "Manage booking requests, verify check-in codes, and review stay records."
      }
      action={
        isSupervisor ? (
          <button
            type="button"
            onClick={() => setActionModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#243d64] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Request New Booking</span>
          </button>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {/* Action Alert */}
        {counts.requested > 0 && (
          <div className="flex justify-end">
            <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 shadow-xs">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500"></span>
              </span>
              <span>
                {counts.requested} booking request{counts.requested === 1 ? "" : "s"} awaiting{" "}
                {isSupervisor ? "host approval" : "your review"}
              </span>
            </div>
          </div>
        )}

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
              ...(counts.payment_pending > 0 || statusFilter === "payment_pending"
                ? [{ id: "payment_pending", label: "Payment Pending", count: counts.payment_pending }]
                : []),
              { id: "confirmed", label: "Upcoming Confirmed", count: counts.confirmed },
              { id: "checked_in", label: "Checked In", count: counts.checked_in },
              { id: "completed", label: "Completed", count: counts.completed },
              { id: "cancelled", label: "Cancelled", count: counts.cancelled },
              { id: "expired", label: "Expired", count: counts.expired },
            ].map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() =>
                    setStatusFilter(
                      tab.id as
                      | "all"
                      | "requested"
                      | "payment_pending"
                      | "confirmed"
                      | "checked_in"
                      | "completed"
                      | "cancelled"
                      | "expired",
                    )
                  }
                  className={`flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 transition-all cursor-pointer ${active
                    ? "bg-[#1b2e4b] font-semibold text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${active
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

        {/* Bookings Card List */}
        {filteredBookings.length ? (
          <div className="space-y-4">
            {filteredBookings.map((booking) => {
              const nights = calculateNights(booking.checkIn, booking.checkOut);
              const isBusy = busy === booking.id;
              const inputCode = codes[booking.id] || "";

              return (
                <article
                  key={booking.id}
                  className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:shadow-md"
                >
                  <div className="flex flex-col gap-4">
                    {/* Top Status & Reference Row */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {booking.bookingReference || booking.id.slice(0, 8).toUpperCase()}
                        </span>
                        {booking.propertyName && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            <Building className="h-3 w-3 text-slate-400" />
                            {booking.propertyName}
                          </span>
                        )}
                        {booking.unitName && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                            Unit: {booking.unitName}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {booking.status === "requested" && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 border border-amber-200">
                            <Clock className="h-3.5 w-3.5" />
                            Review Required
                          </span>
                        )}
                        {booking.status === "confirmed" && !booking.checkedIn && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 border border-sky-200">
                            <Calendar className="h-3.5 w-3.5" />
                            Upcoming Stay
                          </span>
                        )}
                        {booking.checkedIn && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Checked In
                          </span>
                        )}
                        {booking.status === "completed" && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                            Completed
                          </span>
                        )}
                        {(booking.status === "cancelled" || booking.status === "rejected" || booking.status === "owner_rejected") && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 border border-rose-200">
                            Cancelled
                          </span>
                        )}
                        {(booking.status === "expired" || booking.status === "payment_expired") && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 border border-slate-200">
                            <Clock className="h-3.5 w-3.5 text-slate-500" />
                            Expired
                          </span>
                        )}
                        {booking.status &&
                          !booking.checkedIn &&
                          ![
                            "requested",
                            "confirmed",
                            "completed",
                            "cancelled",
                            "rejected",
                            "owner_rejected",
                            "expired",
                            "payment_expired",
                          ].includes(booking.status) && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold capitalize text-slate-700 border border-slate-200">
                              {booking.status.replace(/_/g, " ")}
                            </span>
                          )}
                      </div>
                    </div>

                    {/* Middle: Details Grid */}
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      {/* Guest Details */}
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Guest Details
                        </p>
                        <div className="mt-1.5 space-y-0.5">
                          <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                            <User className="h-4 w-4 text-slate-400" />
                            {booking.guestDetails?.fullName || "Guest"}
                          </p>
                          {booking.guestDetails?.email && (
                            <p className="flex items-center gap-1.5 text-xs text-slate-500">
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
                            <p className="flex items-center gap-1.5 text-xs text-slate-500">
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
                            {booking.guestCount || 1} guest{booking.guestCount === 1 ? "" : "s"}
                          </span>
                        </div>
                      </div>

                      {/* Total Amount (Owners & Admins only) */}
                      {!isSupervisor && (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                            Total Amount
                          </p>
                          <div className="mt-1.5">
                            <p className="text-lg font-bold text-slate-900">
                              ₹{Number(booking.totalAmount || 0).toLocaleString("en-IN")}
                            </p>
                            <p className="text-xs text-slate-400">Total reservation value</p>
                          </div>
                        </div>
                      )}
                    </div>

                    {(booking.specialRequests || booking.estimatedArrivalTime || (booking.selectedAddOns && booking.selectedAddOns.length > 0)) && (
                      <div className="mt-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 p-3 text-xs text-slate-800 space-y-1.5">
                        {booking.selectedAddOns && booking.selectedAddOns.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-amber-900">Booked Add-ons:</span>
                            {booking.selectedAddOns.map((addon, idx) => (
                              <span
                                key={`${addon.title}-${idx}`}
                                className="inline-flex items-center rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-[#1b2e4b] border border-amber-200"
                              >
                                {addon.title}{addon.quantity > 1 ? ` × ${addon.quantity}` : ""}{!isSupervisor ? ` (₹${Number(addon.amount || 0).toLocaleString("en-IN")})` : ""}
                              </span>
                            ))}
                          </div>
                        )}
                        {booking.estimatedArrivalTime && (
                          <p className="font-semibold text-amber-900">
                            Estimated Arrival: <span className="font-bold text-slate-900">{booking.estimatedArrivalTime}</span>
                          </p>
                        )}
                        {booking.specialRequests && (
                          <p className="text-slate-700">
                            <span className="font-bold text-amber-900">Special Request: </span>
                            <span className="italic">&ldquo;{booking.specialRequests}&rdquo;</span>
                          </p>
                        )}
                      </div>
                    )}

                    {/* Operational Action Controls */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
                      {/* Left: Decisions or Check-in Controls */}
                      <div className="flex flex-wrap items-center gap-3">
                        {booking.status === "requested" && (
                          isSupervisor ? (
                            <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 border border-amber-200">
                              <Clock className="h-3.5 w-3.5" />
                              <span>Awaiting Host Review</span>
                            </span>
                          ) : (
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
                          )
                        )}

                        {booking.status === "confirmed" && !booking.checkedIn && (
                          isSupervisor ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSupervisorCheckIn(booking.id)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-95 shadow-xs cursor-pointer"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              <span>Record Check-in</span>
                            </button>
                          ) : (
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
                          )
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
                        {/* <button
                          type="button"
                          onClick={() => setActiveChatBooking(booking)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition active:scale-98 cursor-pointer"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-blue-600" />
                          <span>Message Guest</span>
                        </button> */}
                        {isSupervisor ? (
                          <button
                            type="button"
                            onClick={() => setSelectedSupervisorBooking(booking)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] hover:text-[#243d64] hover:underline cursor-pointer"
                          >
                            <span>View Details</span>
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        ) : (
                          <Link
                            to={`/booking/${booking.id}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] hover:text-[#243d64] hover:underline"
                          >
                            <span>View Receipt</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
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
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        )}

        {/* Modal: Request New Booking (Supervisor) */}
        {actionModalOpen && (
          <Modal
            size="lg"
            title="Request New Booking"
            description="Submit a booking reservation request to the property host for approval."
            onClose={() => setActionModalOpen(false)}
          >
            <form onSubmit={handleCreateBookingRequest} className="space-y-4 py-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Property</label>
                <select
                  value={newPropertyId}
                  onChange={(e) => setNewPropertyId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/15"
                  required
                >
                  {assignedProperties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Guest Name</label>
                  <input
                    type="text"
                    value={newGuestName}
                    onChange={(e) => setNewGuestName(e.target.value)}
                    placeholder="Full name"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/15"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Guest Phone</label>
                  <input
                    type="tel"
                    value={newGuestPhone}
                    onChange={(e) => setNewGuestPhone(e.target.value)}
                    placeholder="98765 43210"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/15"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Guest Email (Optional)</label>
                <input
                  type="email"
                  value={newGuestEmail}
                  onChange={(e) => setNewGuestEmail(e.target.value)}
                  placeholder="guest@example.com"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/15"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Check-in Date</label>
                  <input
                    type="date"
                    min={todayStr}
                    value={newCheckIn}
                    onChange={(e) => setNewCheckIn(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/15"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Check-out Date</label>
                  <input
                    type="date"
                    min={newCheckIn || todayStr}
                    value={newCheckOut}
                    onChange={(e) => setNewCheckOut(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/15"
                    required
                  />
                </div>
              </div>

              {conflictingBooking && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                  <div>
                    <p className="font-bold">Dates Already Booked</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed">
                      These dates overlap with existing booking #{conflictingBooking.bookingReference || conflictingBooking.id} ({formatDate(conflictingBooking.checkIn)} → {formatDate(conflictingBooking.checkOut)}). Please choose different dates.
                    </p>
                  </div>
                </div>
              )}

              {!isSupervisor && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={newAmount}
                    onChange={(e) => setNewAmount(Number(e.target.value))}
                    placeholder="0"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/15"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">Reason / Notes for Host</label>
                <textarea
                  rows={2}
                  value={newReason}
                  onChange={(e) => setNewReason(e.target.value)}
                  placeholder="e.g. Walk-in guest direct booking or phone inquiry"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/15"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActionModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRequest || Boolean(conflictingBooking)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] transition disabled:opacity-50"
                >
                  {submittingRequest ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <span>Submit for Approval</span>
                  )}
                </button>
              </div>
            </form>
          </Modal>
        )}

        {/* Supervisor Operational Booking Details Modal (Non-financial) */}
        {selectedSupervisorBooking && (
          <Modal
            size="md"
            title="Reservation Operational Summary"
            onClose={() => setSelectedSupervisorBooking(null)}
          >
            <div className="space-y-4 text-xs text-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Booking Reference
                  </p>
                  <p className="font-mono text-sm font-bold text-slate-900">
                    {selectedSupervisorBooking.bookingReference || selectedSupervisorBooking.id}
                  </p>
                </div>
                <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold capitalize text-slate-800">
                  {selectedSupervisorBooking.checkedIn
                    ? "Checked In"
                    : selectedSupervisorBooking.status.replace(/_/g, " ")}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Property & Unit
                  </p>
                  <p className="mt-1 font-semibold text-slate-900">
                    {selectedSupervisorBooking.propertyName || "Assigned Property"}
                  </p>
                  {selectedSupervisorBooking.unitName && (
                    <p className="mt-0.5 text-slate-600">
                      Unit: {selectedSupervisorBooking.unitName}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Stay & Occupancy
                  </p>
                  <p className="mt-1 font-semibold text-slate-900">
                    {formatDate(selectedSupervisorBooking.checkIn)} →{" "}
                    {formatDate(selectedSupervisorBooking.checkOut)}
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    {calculateNights(
                      selectedSupervisorBooking.checkIn,
                      selectedSupervisorBooking.checkOut,
                    )}{" "}
                    night(s) · {selectedSupervisorBooking.guestCount || 1} guest(s)
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Guest Contact
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {selectedSupervisorBooking.guestDetails?.fullName || "Guest"}
                </p>
                {selectedSupervisorBooking.guestDetails?.email && (
                  <p className="mt-0.5 text-slate-600">
                    {selectedSupervisorBooking.guestDetails.email}
                  </p>
                )}
                {selectedSupervisorBooking.guestDetails?.phone && (
                  <p className="mt-0.5 text-slate-600">
                    {selectedSupervisorBooking.guestDetails.phone}
                  </p>
                )}
              </div>

              {(selectedSupervisorBooking.estimatedArrivalTime ||
                selectedSupervisorBooking.specialRequests ||
                (selectedSupervisorBooking.selectedAddOns &&
                  selectedSupervisorBooking.selectedAddOns.length > 0)) && (
                  <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-slate-800">
                    {selectedSupervisorBooking.estimatedArrivalTime && (
                      <p>
                        <span className="font-semibold text-amber-900">Estimated Arrival:</span>{" "}
                        {selectedSupervisorBooking.estimatedArrivalTime}
                      </p>
                    )}
                    {selectedSupervisorBooking.selectedAddOns &&
                      selectedSupervisorBooking.selectedAddOns.length > 0 && (
                        <p>
                          <span className="font-semibold text-amber-900">Add-ons:</span>{" "}
                          {selectedSupervisorBooking.selectedAddOns
                            .map((a) => `${a.title}${a.quantity > 1 ? ` × ${a.quantity}` : ""}`)
                            .join(", ")}
                        </p>
                      )}
                    {selectedSupervisorBooking.specialRequests && (
                      <p>
                        <span className="font-semibold text-amber-900">Special Requests:</span>{" "}
                        {selectedSupervisorBooking.specialRequests}
                      </p>
                    )}
                  </div>
                )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                {/* <button
                  type="button"
                  onClick={() => {
                    const target = selectedSupervisorBooking;
                    setSelectedSupervisorBooking(null);
                    setActiveChatBooking(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <MessageSquare className="h-3.5 w-3.5 text-blue-600" />
                  <span>Message Guest</span>
                </button> */}
                <button
                  type="button"
                  onClick={() => setSelectedSupervisorBooking(null)}
                  className="rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#243d64]"
                >
                  Close
                </button>
              </div>
            </div>
          </Modal>
        )}

        {/* Guest Chat Drawer */}
        {activeChatBooking && user && (
          <BookingChatDrawer
            bookingId={activeChatBooking.id}
            bookingReference={activeChatBooking.bookingReference}
            propertyId={activeChatBooking.propertyId || "unknown"}
            propertyName={activeChatBooking.propertyName || activeChatBooking.unitName || "StayCo Stay"}
            currentUserId={user.uid}
            currentUserName={user.displayName || (isSupervisor ? "Supervisor" : "Host")}
            currentUserRole={isSupervisor ? "host" : "owner"}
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
