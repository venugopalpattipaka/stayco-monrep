import { useState, useEffect } from "react";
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
  Sparkles,
  ShieldCheck,
  CreditCard,
  Percent,
  ChevronRight,
  ListChecks,
  FileCheck2,
} from "lucide-react";
import { getHostSubscription, calculateDaysRemaining } from "@/services/subscriptionService";
import { SUBSCRIPTION_PLANS } from "@/services/subscriptionPlans";
import type { HostSubscriptionDocument } from "@/types/subscription";
import {
  getSupervisorAssignedProperties,
  getSupervisorBookings,
  getOwnerApprovalRequests,
  recordCheckIn,
} from "@/services/propertyStaffService";
import {
  DEFAULT_PLATFORM_COMMISSION_PERCENT,
  calculateCommissionSplit,
  resolveCommissionPercent,
} from "../../functions/src/domain/commission";
import { toast } from "sonner";

export function OwnerDashboardPage() {
  const { user, roles } = useAuth();
  const isHost = roles.includes("owner");
  const isSupervisor = roles.includes("supervisor") && !isHost;

  const { data: ownerProperties = [], isLoading: propertiesLoading } = useOwnerPropertiesQuery(
    isHost ? user?.uid : undefined,
  );
  const { data: ownerBookings = [], isLoading: bookingsLoading } = useOwnerBookingsQuery(
    isHost ? user?.uid : undefined,
  );

  const [supervisorProperties, setSupervisorProperties] = useState<any[]>([]);
  const [supervisorBookings, setSupervisorBookings] = useState<any[]>([]);
  const [pendingApprovalRequestsCount, setPendingApprovalRequestsCount] = useState(0);
  const [supervisorStaffName, setSupervisorStaffName] = useState<string>(() => {
    return (
      (typeof window !== "undefined" && sessionStorage.getItem("stayco_staff_name")) || ""
    );
  });
  const [supervisorLoading, setSupervisorLoading] = useState(isSupervisor);

  const [subscription, setSubscription] = useState<HostSubscriptionDocument | null>(null);
  const [subLoading, setSubLoading] = useState(isHost);

  useEffect(() => {
    if (!isSupervisor) return;
    let active = true;
    (async () => {
      setSupervisorLoading(true);
      try {
        const propRes = await getSupervisorAssignedProperties({ includeDashboardData: true });
        if (!active) return;
        setSupervisorProperties(propRes.properties || []);
        if (propRes.assignments && propRes.assignments.length > 0) {
          const sName = propRes.assignments.find((a: any) => a.staffName)?.staffName;
          if (sName) {
            setSupervisorStaffName(sName);
            if (typeof window !== "undefined") {
              sessionStorage.setItem("stayco_staff_name", sName);
            }
          }
        }

        if (Array.isArray(propRes.bookings) && Array.isArray(propRes.approvalRequests)) {
          setSupervisorBookings(propRes.bookings);
          setPendingApprovalRequestsCount(
            propRes.approvalRequests.filter((r) => r.status === "PENDING").length,
          );
          return;
        }

        const propList = propRes.properties || [];
        const [bookingsPerProperty, approvalReqs] = await Promise.all([
          Promise.all(
            propList.map((p) =>
              getSupervisorBookings(p.id)
                .then((bRes) => bRes.bookings || [])
                .catch(() => [] as any[]),
            ),
          ),
          getOwnerApprovalRequests().catch(() => []),
        ]);
        if (!active) return;
        setSupervisorBookings(bookingsPerProperty.flat());
        setPendingApprovalRequestsCount(
          approvalReqs.filter((r) => r.status === "PENDING").length,
        );
      } catch (err) {
        console.error("Failed to load supervisor dashboard data", err);
      } finally {
        if (active) setSupervisorLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isSupervisor]);

  useEffect(() => {
    if (!user || isSupervisor) {
      setSubLoading(false);
      return;
    }
    let isMounted = true;
    getHostSubscription(user.uid)
      .then((sub) => {
        if (isMounted) setSubscription(sub);
      })
      .catch(() => undefined)
      .finally(() => {
        if (isMounted) setSubLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [user, isSupervisor]);

  const properties = isSupervisor ? supervisorProperties : ownerProperties;
  const bookings = isSupervisor ? supervisorBookings : ownerBookings;
  const loading = isSupervisor ? supervisorLoading : (propertiesLoading || bookingsLoading);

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
  const commission = confirmed.reduce((total, booking) => {
    const rate = resolveCommissionPercent(
      booking.commissionPercent,
      null,
      DEFAULT_PLATFORM_COMMISSION_PERCENT,
    );
    return total + calculateCommissionSplit(booking.totalAmount, rate).commissionAmount;
  }, 0);
  const estimatedPayout = Math.max(0, gross - commission);

  const hostName =
    (isSupervisor && supervisorStaffName) ||
    user?.displayName?.trim() ||
    supervisorStaffName ||
    (isSupervisor ? "Supervisor" : "Host Partner");

  // Trial calculations
  const isTrial = !subscription || subscription.status === "trialing";
  const planConfig = SUBSCRIPTION_PLANS[subscription?.planId || "growth"];
  const daysRemaining = subscription ? calculateDaysRemaining(subscription) : 60;
  const daysUsed = Math.max(0, 60 - daysRemaining);
  const progressPercent = Math.min(100, Math.round((daysUsed / 60) * 100));
  const planRate = subscription?.billingCycle === "annual" ? planConfig.annualPrice : planConfig.monthlyPrice;
  const cycleLabel = subscription?.billingCycle === "annual" ? "Annual" : "Monthly";

  // Checklist items completion
  const hasPhotos = properties.some((p) => p.images && p.images.length >= 3);
  const hasUnits = properties.some((p) => p.units && p.units.length > 0);
  const isPublished = properties.some((p) => p.status === "published");
  const totalCompletedChecklist = (properties.length > 0 ? 1 : 0) + (hasPhotos ? 1 : 0) + (hasUnits ? 1 : 0) + (isPublished ? 1 : 0) + 1;

  const totalPendingActionCount = isSupervisor
    ? (requested.length + pendingApprovalRequestsCount)
    : requested.length;

  return (
    <OwnerShell title="Dashboard">
      <div className="space-y-6">
        {/* Welcome Hero Banner */}
        <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-r from-[#1b2e4b] to-[#243d64] p-6 text-white shadow-sm sm:flex-row sm:items-center sm:p-8">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 border border-amber-400/30">
                {isSupervisor ? "Supervisor Operations" : "Partner Overview"}
              </span>
              <span className="text-xs text-white/50">·</span>
              <span className="text-xs text-white/70">India Standard Time</span>
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Welcome back, {hostName}
            </h2>
            <p className="mt-1 text-xs text-slate-300 max-w-xl">
              {isSupervisor
                ? "Here is what is happening across your assigned properties and guest arrivals today."
                : "Here is what is happening across your listings, guest arrivals, and earnings today."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isSupervisor && (
              <Link
                to="/host/properties/new"
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-amber-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add property</span>
              </Link>
            )}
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
        {totalPendingActionCount > 0 && (
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/80 p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-200 text-amber-800">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-amber-950">
                  {totalPendingActionCount} pending {totalPendingActionCount === 1 ? "action / request" : "actions / requests"}
                </p>
                <p className="text-[11px] text-amber-800">
                  {isSupervisor
                    ? "Pending approval requests submitted to property host."
                    : "Respond promptly to maintain high acceptance ratings on the StayCo platform."}
                </p>
              </div>
            </div>
            <Link
              to={isSupervisor ? "/host/approvals" : "/host/bookings"}
              className="inline-flex items-center gap-1.5 self-start sm:self-center rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-700 shadow-xs"
            >
              <span>{isSupervisor ? "View approvals" : "Review requests"}</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        )}

        {/* Free Trial Status Card (Host/Owner Only) */}
        {!isSupervisor && isTrial && (
          <div className="overflow-hidden rounded-3xl border border-blue-200 bg-gradient-to-br from-blue-50/70 via-indigo-50/40 to-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              {/* Left Column: Trial Countdown & Plan Info */}
              <div className="space-y-3 max-w-xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1 text-xs font-bold text-white shadow-xs">
                    <Sparkles className="h-3.5 w-3.5" />
                    60-Day Free Trial Active
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800">
                    <Percent className="h-3 w-3" />
                    8% StayCo Platform Commission
                  </span>
                </div>

                <div>
                  <div className="flex items-baseline gap-2">
                    <h3 className="text-2xl font-extrabold text-slate-900 sm:text-3xl">
                      {daysRemaining} Days
                    </h3>
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Remaining in Free Trial
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {daysUsed} of 60 free trial days elapsed. No credit card or upfront charge needed during your trial period.
                  </p>
                </div>

                {/* Trial Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                    <span>Trial Progress</span>
                    <span>{progressPercent}% elapsed</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-500"
                      style={{ width: `${Math.max(5, progressPercent)}%` }}
                    />
                  </div>
                </div>

                {/* Plan Terms Summary */}
                <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-700 pt-1">
                  <div>
                    <span className="text-slate-400">Selected Plan: </span>
                    <strong className="text-slate-900">{planConfig.name} ({cycleLabel})</strong>
                  </div>
                  <div className="h-3 w-px bg-slate-200" />
                  <div>
                    <span className="text-slate-400">After Free Trial: </span>
                    <strong className="text-slate-900">₹{planRate.toLocaleString("en-IN")}/{cycleLabel === "Annual" ? "year" : "month"} + GST</strong>
                  </div>
                </div>
              </div>

              {/* Right Column: Actions */}
              <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col lg:items-end shrink-0">
                <Link
                  to={`/host/subscription?plan=${subscription?.planId || "growth"}&billing=${subscription?.billingCycle || "monthly"}`}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1b2e4b] px-5 py-3 text-xs font-bold text-white shadow-xs transition hover:bg-[#14233a] cursor-pointer"
                >
                  <CreditCard className="h-4 w-4 text-amber-400" />
                  <span>Subscribe Now</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to="/host/pricing"
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-900"
                >
                  <span>Compare / Change Plan</span>
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Onboarding Completion Checklist (Host/Owner Only) */}
        {!isSupervisor && (
          <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                  <ListChecks className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                    Host Launch Checklist
                  </h3>
                  <p className="text-xs text-slate-500">
                    {totalCompletedChecklist} of 5 milestones ready · Complete all steps to maximize guest bookings
                  </p>
                </div>
              </div>

              <Link
                to="/host/properties"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#1b2e4b] hover:underline"
              >
                <span>View Listings</span>
                <ChevronRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-emerald-950">1. Account & Trial</p>
                  <p className="text-[11px] text-emerald-800">60-day trial activated</p>
                </div>
              </div>

              <div className={`flex items-start gap-2.5 rounded-2xl border p-3.5 ${
                properties.length > 0 ? "border-emerald-200 bg-emerald-50/60" : "border-slate-200 bg-slate-50"
              }`}>
                {properties.length > 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                ) : (
                  <div className="h-4 w-4 rounded-full border-2 border-slate-400 mt-0.5 shrink-0" />
                )}
                <div>
                  <p className={`text-xs font-bold ${properties.length > 0 ? "text-emerald-950" : "text-slate-800"}`}>
                    2. Property Listing
                  </p>
                  <p className={`text-[11px] ${properties.length > 0 ? "text-emerald-800" : "text-slate-500"}`}>
                    {properties.length > 0 ? `${properties.length} property added` : "Add initial property"}
                  </p>
                </div>
              </div>

              <div className={`flex items-start gap-2.5 rounded-2xl border p-3.5 ${
                hasPhotos ? "border-emerald-200 bg-emerald-50/60" : "border-slate-200 bg-slate-50"
              }`}>
                {hasPhotos ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                ) : (
                  <div className="h-4 w-4 rounded-full border-2 border-slate-400 mt-0.5 shrink-0" />
                )}
                <div>
                  <p className={`text-xs font-bold ${hasPhotos ? "text-emerald-950" : "text-slate-800"}`}>
                    3. Photos & Details
                  </p>
                  <p className={`text-[11px] ${hasPhotos ? "text-emerald-800" : "text-slate-500"}`}>
                    {hasPhotos ? "High-res photos added" : "Upload 3+ photos"}
                  </p>
                </div>
              </div>

              <div className={`flex items-start gap-2.5 rounded-2xl border p-3.5 ${
                isPublished ? "border-emerald-200 bg-emerald-50/60" : "border-slate-200 bg-slate-50"
              }`}>
                {isPublished ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                ) : (
                  <div className="h-4 w-4 rounded-full border-2 border-slate-400 mt-0.5 shrink-0" />
                )}
                <div>
                  <p className={`text-xs font-bold ${isPublished ? "text-emerald-950" : "text-slate-800"}`}>
                    4. Admin Approval
                  </p>
                  <p className={`text-[11px] ${isPublished ? "text-emerald-800" : "text-slate-500"}`}>
                    {isPublished ? "Published & bookable" : "Review in progress"}
                  </p>
                </div>
              </div>
            </div>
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
                    <span className="text-xs font-semibold text-slate-500">
                      {isSupervisor ? "Assigned Properties" : "My Properties"}
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                      <Building2 className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-3xl font-extrabold text-slate-900">{properties.length}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {isSupervisor ? "Properties under supervision" : "Active and draft listings"}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] font-semibold text-[#1b2e4b]">
                  <span>{isSupervisor ? "View properties" : "Manage listings"}</span>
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
                to={isSupervisor ? "/host/approvals" : "/host/bookings"}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">Pending Requests</span>
                    <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                      totalPendingActionCount ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"
                    }`}>
                      <Clock className="h-4 w-4" />
                    </div>
                  </div>
                  <p className={`mt-3 text-3xl font-extrabold ${totalPendingActionCount ? "text-amber-700" : "text-slate-900"}`}>
                    {totalPendingActionCount}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {isSupervisor ? "Awaiting host approval" : "Awaiting your approval"}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] font-semibold text-amber-800">
                  <span>{isSupervisor ? "View approval status" : "Review requests"}</span>
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            </>
          )}
        </div>

        {/* Supervisor Quick Arrivals Section */}
        {isSupervisor && (
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <UserCheck className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Today&apos;s Guest Arrivals</h3>
                  <p className="text-[11px] text-slate-500">Record check-ins for arriving guests</p>
                </div>
              </div>
              <Link
                to="/host/bookings"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] hover:underline"
              >
                <span>View all bookings</span>
                <ChevronRight className="h-3 w-3" />
              </Link>
            </div>

            {upcomingArrivals.filter((b) => b.checkIn === today).length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No guest arrivals scheduled for today ({today}).
              </div>
            ) : (
              <div className="mt-2 divide-y divide-slate-100">
                {upcomingArrivals.filter((b) => b.checkIn === today).map((b) => (
                  <div key={b.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-xs font-bold text-slate-900">
                        {b.guestDetails?.fullName || "Guest"} ({b.bookingReference || b.id.slice(0, 8)})
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {b.guestDetails?.phone || "No phone"} · {b.checkIn} to {b.checkOut}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {b.checkedIn ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Checked In
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await recordCheckIn({ bookingId: b.id });
                              toast.success("Guest checked in successfully!");
                              setSupervisorBookings((prev) =>
                                prev.map((item) => item.id === b.id ? { ...item, checkedIn: true } : item)
                              );
                            } catch (err: any) {
                              toast.error(err.message || "Failed to check in guest.");
                            }
                          }}
                          className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 shadow-xs transition cursor-pointer"
                        >
                          Check In
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Financial Overview Cards (Host/Owner Only - Strictly Hidden for Supervisors) */}
        {!isSupervisor && (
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
              <p className="mt-2 text-xs font-semibold text-slate-600">
                StayCo platform commission: 8% (−₹{commission.toLocaleString("en-IN")}) · 92% net payout to host
              </p>
            </div>
          </div>
        )}

        {/* Quick Links & Shortcuts */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            {isSupervisor ? "Supervisor Shortcuts" : "Host Navigation Shortcuts"}
          </h3>
          <div className="grid gap-2.5 sm:grid-cols-3">
            <Link
              to="/host/properties"
              className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition hover:bg-slate-100 hover:border-slate-200"
            >
              <Building2 className="h-4 w-4 text-[#1b2e4b]" />
              <div>
                <p className="text-xs font-bold text-slate-900">
                  {isSupervisor ? "Assigned Properties" : "Manage Properties"}
                </p>
                <p className="text-[10px] text-slate-500">
                  {isSupervisor ? "View assigned property details" : "Update rates, photos & rules"}
                </p>
              </div>
            </Link>

            <Link
              to="/host/calendar"
              className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition hover:bg-slate-100 hover:border-slate-200"
            >
              <Calendar className="h-4 w-4 text-[#1b2e4b]" />
              <div>
                <p className="text-xs font-bold text-slate-900">Availability Calendar</p>
                <p className="text-[10px] text-slate-500">
                  {isSupervisor ? "View property room availability" : "Block dates & set pricing"}
                </p>
              </div>
            </Link>

            {isSupervisor ? (
              <Link
                to="/host/approvals"
                className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition hover:bg-slate-100 hover:border-slate-200"
              >
                <FileCheck2 className="h-4 w-4 text-[#1b2e4b]" />
                <div>
                  <p className="text-xs font-bold text-slate-900">Approval Requests</p>
                  <p className="text-[10px] text-slate-500">Track booking approvals & status</p>
                </div>
              </Link>
            ) : (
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
            )}
          </div>
        </div>
      </div>
    </OwnerShell>
  );
}

export { OwnerShell } from "@/layouts/OwnerShell";
export default OwnerDashboardPage;
