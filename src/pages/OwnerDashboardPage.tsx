import { useAuth } from "@/features/auth/AuthProvider";
import { OwnerShell } from "@/layouts/OwnerShell";
import { useOwnerPropertiesQuery, useOwnerBookingsQuery } from "@/hooks/useOwnerQueries";
import { Skeleton } from "@/components/ui/Skeleton";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Coins,
  DollarSign,
  Plus,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";

export function OwnerDashboardPage() {
  const { user } = useAuth();
  const { data: properties = [], isLoading: propertiesLoading } = useOwnerPropertiesQuery(user?.uid);
  const { data: bookings = [], isLoading: bookingsLoading } = useOwnerBookingsQuery(user?.uid);
  const loading = propertiesLoading || bookingsLoading;

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());

  const confirmed = bookings.filter((booking) => booking.status === "confirmed");
  const requested = bookings.filter((booking) => booking.status === "requested");
  const inHouse = confirmed.filter(
    (booking) => booking.checkIn <= today && booking.checkOut > today,
  );
  const upcomingArrivals = confirmed.filter((booking) => booking.checkIn >= today);
  const upcomingDepartures = confirmed.filter((booking) => booking.checkOut >= today);

  const gross = confirmed.reduce((total, booking) => total + (booking.totalAmount || 0), 0);
  const commission = Math.round(gross * 0.08);
  const estimatedPayout = gross - commission;

  const hostName = user?.displayName || user?.email?.split("@")[0] || "Host";

  return (
    <OwnerShell title="Dashboard">
      <div className="space-y-6">
        {/* Welcome Hero Banner */}
        <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-r from-[#1b2e4b] to-[#243d64] p-6 text-white shadow-sm sm:flex-row sm:items-center sm:p-8">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 border border-amber-400/30">
                Partner Overview
              </span>
              <span className="text-xs text-white/50">·</span>
              <span className="text-xs text-white/70">India Standard Time</span>
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Welcome back, {hostName}
            </h2>
            <p className="mt-1 text-xs text-slate-300 max-w-xl">
              Here is what is happening across your listings, guest arrivals, and earnings today.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/host/properties/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-amber-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add property</span>
            </Link>
            <Link
              to="/host/calendar"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Calendar</span>
            </Link>
          </div>
        </div>

        {/* Action Needed: Pending Requests Alert */}
        {requested.length > 0 && (
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/80 p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-200 text-amber-800">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-amber-950">
                  {requested.length} pending booking {requested.length === 1 ? "request" : "requests"} awaiting your decision
                </p>
                <p className="text-[11px] text-amber-800">
                  Respond promptly to maintain high acceptance ratings on the StayCo platform.
                </p>
              </div>
            </div>
            <Link
              to="/host/bookings"
              className="inline-flex items-center gap-1.5 self-start sm:self-center rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-700 shadow-xs"
            >
              <span>Review requests</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        )}

        {/* Operational Metrics Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {loading ? (
            Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-32 rounded-2xl" />
            ))
          ) : (
            <>
              {/* Properties Card */}
              <Link
                to="/host/properties"
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">My Properties</span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                      <Building2 className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-3xl font-extrabold text-slate-900">{properties.length}</p>
                  <p className="mt-1 text-[11px] text-slate-500">Active and draft listings</p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] font-semibold text-[#1b2e4b]">
                  <span>Manage listings</span>
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>

              {/* In-House Guests */}
              <Link
                to="/host/bookings"
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">Current Guests</span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <Users className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-3xl font-extrabold text-emerald-700">{inHouse.length}</p>
                  <p className="mt-1 text-[11px] text-slate-500">Currently in-house stays</p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] font-semibold text-emerald-800">
                  <span>View active guests</span>
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>

              {/* Upcoming Arrivals */}
              <Link
                to="/host/bookings"
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">Upcoming Arrivals</span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                      <UserCheck className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-3xl font-extrabold text-slate-900">{upcomingArrivals.length}</p>
                  <p className="mt-1 text-[11px] text-slate-500">Confirmed upcoming check-ins</p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] font-semibold text-[#1b2e4b]">
                  <span>Check-in schedule</span>
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>

              {/* Pending Requests */}
              <Link
                to="/host/bookings"
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">Pending Requests</span>
                    <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                      requested.length ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"
                    }`}>
                      <Clock className="h-4 w-4" />
                    </div>
                  </div>
                  <p className={`mt-3 text-3xl font-extrabold ${requested.length ? "text-amber-700" : "text-slate-900"}`}>
                    {requested.length}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">Awaiting your approval</p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] font-semibold text-amber-800">
                  <span>Review requests</span>
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            </>
          )}
        </div>

        {/* Financial Overview Cards */}
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Gross Bookings */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Total Confirmed Value
                </span>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  ₹{gross.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1b2e4b]">
                <TrendingUp className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Across {confirmed.length} confirmed {confirmed.length === 1 ? "booking" : "bookings"}
            </p>
          </div>

          {/* Estimated Payout */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Estimated Net Payout
                </span>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  ₹{estimatedPayout.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Coins className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              StayCo platform fee (8%): ₹{commission.toLocaleString("en-IN")}
            </p>
          </div>
        </div>

        {/* Quick Links & Shortcuts */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Host Navigation Shortcuts</h3>
          <div className="grid gap-2.5 sm:grid-cols-3">
            <Link
              to="/host/properties"
              className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition hover:bg-slate-100 hover:border-slate-200"
            >
              <Building2 className="h-4 w-4 text-[#1b2e4b]" />
              <div>
                <p className="text-xs font-bold text-slate-900">Manage Properties</p>
                <p className="text-[10px] text-slate-500">Update rates, photos & rules</p>
              </div>
            </Link>

            <Link
              to="/host/calendar"
              className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition hover:bg-slate-100 hover:border-slate-200"
            >
              <Calendar className="h-4 w-4 text-[#1b2e4b]" />
              <div>
                <p className="text-xs font-bold text-slate-900">Availability Calendar</p>
                <p className="text-[10px] text-slate-500">Block dates & set pricing</p>
              </div>
            </Link>

            <Link
              to="/host/earnings"
              className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition hover:bg-slate-100 hover:border-slate-200"
            >
              <Coins className="h-4 w-4 text-[#1b2e4b]" />
              <div>
                <p className="text-xs font-bold text-slate-900">Payout Statements</p>
                <p className="text-[10px] text-slate-500">Download CSV payout records</p>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </OwnerShell>
  );
}

export { OwnerShell } from "@/layouts/OwnerShell";
export default OwnerDashboardPage;
