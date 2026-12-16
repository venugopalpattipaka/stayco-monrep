import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/features/auth/AuthProvider";
import { OwnerShell } from "@/layouts/OwnerShell";
import {
  getSupervisorAssignedProperties,
  getSupervisorBookings,
  submitApprovalRequest,
  recordCheckIn,
  recordCheckOut,
  getOwnerApprovalRequests,
} from "@/services/propertyStaffService";
import type {
  BookingApprovalAction,
  BookingApprovalRequestDocument,
  PropertyStaffDocument,
} from "@/types/propertyStaff";
import { toast } from "sonner";
import { formatINR } from "@/utils/format";
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  FileCheck2,
  FilePlus,
  HelpCircle,
  Home,
  LogOut,
  Moon,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  User,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { signOutAcrossApplications } from "@/services/sessionService";

export function SupervisorOperationsPage() {
  const { user, roles } = useAuth();
  const navigate = useNavigate();
  const isHost = roles.includes("owner");

  const [properties, setProperties] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<PropertyStaffDocument[]>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>("");
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [approvalRequests, setApprovalRequests] = useState<BookingApprovalRequestDocument[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab: "home" | "bookings" | "checkin" | "requests" =
    tabParam === "bookings" || tabParam === "checkin" || tabParam === "requests"
      ? tabParam
      : "home";

  const setActiveTab = (tab: "home" | "bookings" | "checkin" | "requests") => {
    setSearchParams(tab === "home" ? {} : { tab });
  };

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bookings;
    return bookings.filter(
      (b) =>
        (b.bookingReference?.toLowerCase() || "").includes(q) ||
        (b.guestDetails?.fullName?.toLowerCase() || "").includes(q) ||
        (b.guestDetails?.phone?.toLowerCase() || "").includes(q) ||
        (b.guestDetails?.email?.toLowerCase() || "").includes(q),
    );
  }, [bookings, searchQuery]);

  // Booking action request modal
  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [requestedAction, setRequestedAction] = useState<BookingApprovalAction>("CREATE_BOOKING");
  const [targetBookingId, setTargetBookingId] = useState<string>("");
  const [targetBookingRef, setTargetBookingRef] = useState<string>("");
  const [requestReason, setRequestReason] = useState("");
  const [proposedCheckIn, setProposedCheckIn] = useState("");
  const [proposedCheckOut, setProposedCheckOut] = useState("");
  const [proposedGuestName, setProposedGuestName] = useState("");
  const [proposedGuestPhone, setProposedGuestPhone] = useState("");
  const [proposedGuestEmail, setProposedGuestEmail] = useState("");
  const [proposedAmount, setProposedAmount] = useState<number>(0);
  const [busySubmitting, setBusySubmitting] = useState(false);

  // Load properties
  useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      try {
        const res = await getSupervisorAssignedProperties();
        if (!active) return;
        setProperties(res.properties);
        setAssignments(res.assignments);
        if (res.properties.length > 0) {
          setSelectedPropertyId(res.properties[0].id);
        }
      } catch {
        if (active) toast.error("Could not load assigned properties.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Load bookings for selected property
  useEffect(() => {
    if (!selectedPropertyId) return;
    let active = true;
    void (async () => {
      setBookingsLoading(true);
      try {
        const res = await getSupervisorBookings(selectedPropertyId);
        if (active) setBookings(res.bookings);
      } catch {
        if (active) setBookings([]);
      } finally {
        if (active) setBookingsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedPropertyId]);

  const loadRequests = async () => {
    setRequestsLoading(true);
    try {
      const res = await getOwnerApprovalRequests(selectedPropertyId || undefined);
      setApprovalRequests(res);
    } catch {
      setApprovalRequests([]);
    } finally {
      setRequestsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "requests") {
      void loadRequests();
    }
  }, [selectedPropertyId, activeTab]);

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

  // Operational metrics (Strictly NO revenue / financial metrics)
  const todayArrivals = bookings.filter((b) => b.checkIn === today && b.status === "confirmed");
  const todayDepartures = bookings.filter((b) => b.checkOut === today && b.status === "confirmed");
  const pendingCheckIns = todayArrivals.filter((b) => !b.checkedIn);
  const activeStays = bookings.filter((b) => b.checkedIn && !b.checkedOut);

  const selectedProperty = properties.find((p) => p.id === selectedPropertyId);
  const currentAssignment = assignments.find((a) => a.propertyId === selectedPropertyId);

  const handleCheckIn = async (bookingId: string) => {
    try {
      await recordCheckIn({ bookingId });
      toast.success("Guest successfully marked as checked in!");
      const res = await getSupervisorBookings(selectedPropertyId);
      setBookings(res.bookings);
    } catch (err: any) {
      toast.error(err.message || "Failed to record check-in.");
    }
  };

  const handleCheckOut = async (bookingId: string) => {
    try {
      await recordCheckOut({ bookingId });
      toast.success("Guest marked as checked out.");
      const res = await getSupervisorBookings(selectedPropertyId);
      setBookings(res.bookings);
    } catch (err: any) {
      toast.error(err.message || "Failed to record check-out.");
    }
  };

  const openActionRequest = (action: BookingApprovalAction, booking?: any) => {
    setRequestedAction(action);
    setTargetBookingId(booking?.id || "");
    setTargetBookingRef(booking?.bookingReference || "");
    setRequestReason("");
    setProposedCheckIn(booking?.checkIn || today);
    setProposedCheckOut(booking?.checkOut || "");
    setProposedGuestName(booking?.guestDetails?.fullName || "");
    setProposedGuestPhone(booking?.guestDetails?.phone || "");
    setProposedGuestEmail(booking?.guestDetails?.email || "");
    setProposedAmount(booking?.totalAmount || 0);
    setActionModalOpen(true);
  };

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPropertyId) {
      toast.error("Please select a property first.");
      return;
    }
    if (!requestReason.trim()) {
      toast.error("Please provide a reason for the request.");
      return;
    }

    setBusySubmitting(true);
    try {
      const payload: {
        propertyId: string;
        action: BookingApprovalAction;
        reason: string;
        bookingId?: string;
        bookingReference?: string;
        proposedChanges: Record<string, unknown>;
      } = {
        propertyId: selectedPropertyId,
        action: requestedAction,
        reason: requestReason.trim(),
        proposedChanges: {
          checkIn: proposedCheckIn,
          checkOut: proposedCheckOut,
          guestDetails: {
            fullName: proposedGuestName,
            phone: proposedGuestPhone,
            email: proposedGuestEmail,
          },
          totalAmount: proposedAmount || 0,
        },
      };

      if (targetBookingId && targetBookingId.trim()) {
        payload.bookingId = targetBookingId.trim();
      }
      if (targetBookingRef && targetBookingRef.trim()) {
        payload.bookingReference = targetBookingRef.trim();
      }

      await submitApprovalRequest(payload as any);

      toast.success(
        "Approval request submitted! The property owner has been notified to review and approve.",
      );
      setActionModalOpen(false);
      setActiveTab("requests");
      void loadRequests();
    } catch (err: any) {
      toast.error(err.message || "Failed to submit approval request.");
    } finally {
      setBusySubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <Building2 className="mx-auto size-8 animate-pulse text-[#1b2e4b]" />
          <p className="mt-3 text-xs font-semibold text-slate-500">Loading Property Operations...</p>
        </div>
      </div>
    );
  }

  if (properties.length === 0) {
    return (
      <OwnerShell title="Supervisor Operations" subtitle="Operations & Guest Management">
        <div className="flex flex-col items-center justify-center py-12">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 text-center shadow-xs">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
              <Building2 className="size-7" />
            </div>

            {isHost ? (
              <>
                <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
                  <ShieldCheck className="size-3.5" />
                  <span>Host / Property Owner Account</span>
                </div>
                <h2 className="mt-3 font-display text-xl font-bold text-slate-900">
                  No Supervisor Assignments for this Account
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                  You are signed in as a Property Owner. This Operations Portal is designed specifically for your <strong>Property Supervisors</strong> to manage on-ground check-ins, check-outs, and submit booking requests for your approval.
                </p>

                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left">
                  <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    How to delegate to a supervisor:
                  </p>
                  <ol className="mt-2 space-y-1.5 text-xs text-slate-600 list-decimal list-inside">
                    <li>Go to <strong>Host Portal → My Properties</strong>.</li>
                    <li>Click <strong>Staff & Access</strong> on your property card.</li>
                    <li>Click <strong>+ Add Staff Member</strong> and enter your supervisor&apos;s details.</li>
                    <li>Send them the secure invite link to accept their role.</li>
                  </ol>
                </div>

                <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  <Link
                    to="/host/properties"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#203759] transition"
                  >
                    <Users className="size-4" />
                    <span>Go to My Properties (Invite Staff)</span>
                  </Link>
                  <Link
                    to="/host/approvals"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
                  >
                    <FileCheck2 className="size-4" />
                    <span>View Staff Approvals</span>
                  </Link>
                </div>
              </>
            ) : (
              <>
                <h2 className="mt-4 font-display text-lg font-bold text-slate-900">
                  No Active Property Assignments
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                  You do not currently have an active supervisor assignment for any property. If a host has invited you, please use the invitation link provided to accept your role.
                </p>
                <div className="mt-6 flex flex-col gap-2">
                  <Link
                    to="/"
                    className="rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#203759] transition"
                  >
                    Back to Home
                  </Link>
                  <button
                    type="button"
                    onClick={() => void signOutAcrossApplications((to) => navigate(to))}
                    className="text-xs text-slate-500 hover:text-slate-800 underline"
                  >
                    Sign out
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </OwnerShell>
    );
  }

  const propertySelector =
    properties.length > 1 ? (
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold text-slate-500">Property:</span>
        <select
          value={selectedPropertyId}
          onChange={(e) => setSelectedPropertyId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#1b2e4b]"
        >
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </div>
    ) : undefined;

  return (
    <OwnerShell
      title="Property Operations"
      subtitle={selectedProperty ? `${selectedProperty.title} • Operations & Guest Management` : "Operations & Guest Management"}
      action={propertySelector}
    >
      <div className="space-y-6">
        {/* Tab Navigation */}
        <div className="flex gap-2 border-b border-slate-200 pb-3 overflow-x-auto">
          {[
            { id: "home", label: "Operational Home", icon: Home },
            { id: "bookings", label: "Bookings", icon: Calendar },
            { id: "checkin", label: "Guest Check-In/Out", icon: UserCheck },
            { id: "requests", label: "Approval Requests", icon: FileCheck2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer shrink-0 ${
                  active
                    ? "bg-[#1b2e4b] text-white shadow-xs"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon className="size-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Banner with Mandatory Approval Rule Reminder */}
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 shadow-2xs">
          <ShieldCheck className="size-4 text-amber-700 shrink-0" />
          <span>
            <strong>Supervisor Operations Mode:</strong> You can record guest check-ins. All booking creation, date modification, or cancellation requests require <strong>Owner Approval</strong> before taking effect.
          </span>
        </div>

        {activeTab === "home" && (
          <div className="space-y-6">
            {/* Operational Counters Grid (No Revenue Metrics!) */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Today's Arrivals
                </p>
                <p className="mt-1 font-display text-2xl font-black text-slate-900">
                  {todayArrivals.length}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">Scheduled for today</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Pending Check-Ins
                </p>
                <p className="mt-1 font-display text-2xl font-black text-amber-600">
                  {pendingCheckIns.length}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">Arriving today</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Today's Departures
                </p>
                <p className="mt-1 font-display text-2xl font-black text-slate-900">
                  {todayDepartures.length}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">Check-out expected</p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Currently In-House
                </p>
                <p className="mt-1 font-display text-2xl font-black text-emerald-700">
                  {activeStays.length}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">Checked-in guests</p>
              </div>
            </div>

            {/* Quick Check-in Queue */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <UserCheck className="size-4 text-emerald-600" />
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Today's Guest Arrival Queue
                  </h3>
                </div>
                <span className="text-xs text-slate-500 font-medium">{today}</span>
              </div>

              {pendingCheckIns.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No pending arrivals remaining for today!
                </div>
              ) : (
                <div className="mt-3 divide-y divide-slate-100">
                  {pendingCheckIns.map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3"
                    >
                      <div>
                        <p className="font-bold text-sm text-slate-900">
                          {b.guestDetails?.fullName || "Guest"}
                        </p>
                        <p className="text-xs text-slate-500">
                          Ref: {b.bookingReference} • 📱 {b.guestDetails?.phone || "No phone"} • Check-out: {b.checkOut}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCheckIn(b.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 transition cursor-pointer"
                      >
                        <CheckCircle2 className="size-3.5" />
                        <span>Confirm Check-In</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "bookings" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Property Bookings ({filteredBookings.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 size-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search ref, guest, phone..."
                    className="w-48 sm:w-60 rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#1b2e4b] focus:outline-none focus:ring-1 focus:ring-[#1b2e4b]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1.5 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => openActionRequest("CREATE_BOOKING")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#203759] transition cursor-pointer"
                >
                  <Plus className="size-4" />
                  <span>Request New Booking</span>
                </button>
              </div>
            </div>

            {bookingsLoading ? (
              <div className="py-12 text-center text-xs text-slate-400">Loading bookings...</div>
            ) : filteredBookings.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
                {searchQuery ? "No bookings match your search query." : "No bookings found for this property."}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                {filteredBookings.map((b) => (
                  <div key={b.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">
                          {b.guestDetails?.fullName || "Guest"}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-mono font-semibold text-slate-700">
                          {b.bookingReference}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            b.status === "confirmed"
                              ? "bg-emerald-100 text-emerald-800"
                              : b.status === "cancelled"
                                ? "bg-red-100 text-red-800"
                                : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {b.checkIn} → {b.checkOut} • Contact: {b.guestDetails?.phone} ({b.guestDetails?.email})
                      </p>
                      <div className="flex items-center gap-3 text-xs text-slate-600">
                        <span>Amount: <strong>{formatINR(b.totalAmount || 0)}</strong></span>
                        <span>• Payment: <strong className="uppercase">{b.paymentStatus || "pending"}</strong></span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openActionRequest("MODIFY_BOOKING", b)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                      >
                        Request Modification
                      </button>
                      <button
                        type="button"
                        onClick={() => openActionRequest("CANCEL_BOOKING", b)}
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 transition cursor-pointer"
                      >
                        Request Cancellation
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "checkin" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Guest Check-In / Check-Out Management
                </h3>
                <p className="text-xs text-slate-500">
                  Verify guest arrival, check booking reference or phone, and record check-in / check-out.
                </p>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 size-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Quick search ref / phone..."
                  className="w-48 sm:w-60 rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#1b2e4b] focus:outline-none focus:ring-1 focus:ring-[#1b2e4b]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1.5 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            {filteredBookings.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                {searchQuery ? "No bookings match your search query." : "No bookings found for this property."}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredBookings.map((b) => (
                  <div key={b.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5">
                    <div>
                      <p className="font-bold text-sm text-slate-900">{b.guestDetails?.fullName}</p>
                      <p className="text-xs text-slate-500">
                        Dates: {b.checkIn} to {b.checkOut} • Ref: <strong>{b.bookingReference}</strong>
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Status: {b.checkedIn ? (b.checkedOut ? "Checked out" : "Checked in") : "Awaiting check-in"}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {!b.checkedIn ? (
                        <button
                          type="button"
                          onClick={() => handleCheckIn(b.id)}
                          className="rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 transition cursor-pointer"
                        >
                          Record Check-In
                        </button>
                      ) : !b.checkedOut ? (
                        <button
                          type="button"
                          onClick={() => handleCheckOut(b.id)}
                          className="rounded-xl bg-slate-800 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-black transition cursor-pointer"
                        >
                          Record Check-Out
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-slate-400">Completed</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Requests Tab */}
        {activeTab === "requests" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Staff Approval Requests ({approvalRequests.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Booking requests submitted to the property host for review and approval.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadRequests()}
                disabled={requestsLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                <RotateCcw className={`size-3.5 ${requestsLoading ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>

            {requestsLoading ? (
              <div className="py-12 text-center text-xs text-slate-400">Loading approval requests...</div>
            ) : approvalRequests.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
                No approval requests submitted for this property yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                {approvalRequests.map((req) => (
                  <div key={req.id} className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">
                          {req.action.replace("_", " ")}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            req.status === "APPROVED"
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              : req.status === "REJECTED"
                              ? "bg-rose-100 text-rose-800 border border-rose-200"
                              : "bg-amber-100 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {req.status}
                        </span>
                        {req.bookingReference && (
                          <span className="font-mono text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                            Ref: {req.bookingReference}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-700">
                        Reason: <em>&ldquo;{req.reason}&rdquo;</em>
                      </p>

                      {req.proposedChanges && (
                        <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1 mt-1">
                          {req.proposedChanges.guestDetails?.fullName && (
                            <span>Guest: <strong>{req.proposedChanges.guestDetails.fullName}</strong></span>
                          )}
                          {req.proposedChanges.checkIn && (
                            <span>Check-in: <strong>{req.proposedChanges.checkIn}</strong></span>
                          )}
                          {req.proposedChanges.checkOut && (
                            <span>Check-out: <strong>{req.proposedChanges.checkOut}</strong></span>
                          )}
                          {req.proposedChanges.totalAmount ? (
                            <span>Amount: <strong>{formatINR(req.proposedChanges.totalAmount)}</strong></span>
                          ) : null}
                        </div>
                      )}

                      {req.reviewReason && (
                        <p className="text-xs font-semibold text-slate-600 mt-1">
                          Owner Response: <span className="font-normal italic">{req.reviewReason}</span>
                        </p>
                      )}
                    </div>

                    <div className="text-right text-[11px] text-slate-400 shrink-0">
                      {req.createdAt && (
                        <p>Submitted: {typeof req.createdAt === "string" ? req.createdAt.split("T")[0] : "Recently"}</p>
                      )}
                      {req.reviewedByName && (
                        <p className="font-medium text-slate-600">Reviewed by {req.reviewedByName}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Action Request Modal */}
      {actionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Request {requestedAction.replace("_", " ")}
                </h3>
                <p className="text-xs text-slate-500">
                  This request will be sent to the owner for approval.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={submitRequest} className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block">Check-in Date *</label>
                  <input
                    required
                    type="date"
                    value={proposedCheckIn}
                    onChange={(e) => setProposedCheckIn(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block">Check-out Date *</label>
                  <input
                    required
                    type="date"
                    value={proposedCheckOut}
                    onChange={(e) => setProposedCheckOut(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-900"
                  />
                </div>

                <div className="col-span-2">
                  <label className="font-bold text-slate-700 block">Guest Full Name *</label>
                  <input
                    required
                    type="text"
                    value={proposedGuestName}
                    onChange={(e) => setProposedGuestName(e.target.value)}
                    placeholder="Guest name"
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block">Guest Phone *</label>
                  <input
                    required
                    type="tel"
                    value={proposedGuestPhone}
                    onChange={(e) => setProposedGuestPhone(e.target.value)}
                    placeholder="10-digit mobile"
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block">Guest Email</label>
                  <input
                    type="email"
                    value={proposedGuestEmail}
                    onChange={(e) => setProposedGuestEmail(e.target.value)}
                    placeholder="guest@example.com"
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-900"
                  />
                </div>

                <div className="col-span-2">
                  <label className="font-bold text-slate-700 block">Quoted Amount (INR)</label>
                  <input
                    type="number"
                    min={0}
                    value={proposedAmount}
                    onChange={(e) => setProposedAmount(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Reason for Request *
                </label>
                <textarea
                  required
                  rows={2}
                  value={requestReason}
                  onChange={(e) => setRequestReason(e.target.value)}
                  placeholder="Explain why this booking action is requested for owner review..."
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-900 outline-none focus:border-[#1b2e4b]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActionModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busySubmitting}
                  className="rounded-xl bg-[#1b2e4b] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#203759] disabled:opacity-50"
                >
                  {busySubmitting ? "Submitting..." : "Submit for Approval"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </OwnerShell>
  );
}

export default SupervisorOperationsPage;
