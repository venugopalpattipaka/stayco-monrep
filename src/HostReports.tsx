import React, { useEffect, useMemo, useState } from "react";
import { OwnerShell } from "@/layouts/OwnerShell";
import { subscribeToHostBookings, type LiveHostBooking } from "./hostReportsData";
import { ColumnDef, ReusableTable } from "@/components/common/table";
import {
  ArrowUpRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Filter,
  IndianRupee,
  Layers,
  PieChart,
  Search,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

type BookingReport = {
  id: string;
  bookingReference?: string;
  guest: string;
  property: string;
  dates: string;
  checkInIso?: string;
  checkOutIso?: string;
  status: "Paid" | "Pending" | "Inactive";
  bookingStatus?: string;
  paymentStatus?: string;
  payoutStatus?: string;
  settlementReference?: string;
  gross: number;
  commission: number;
  payout: number;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);

export default function HostReports() {
  const [period, setPeriod] = useState("All time");
  const [property, setProperty] = useState("All properties");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"Overview" | "Bookings" | "Payments">("Overview");
  const [liveRows, setLiveRows] = useState<LiveHostBooking[]>([]);
  const [dataSource, setDataSource] = useState<"live" | "loading">("loading");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    return subscribeToHostBookings(
      (nextRows) => {
        setLiveRows(nextRows);
        setDataSource("live");
      },
      () => setDataSource("live"),
    );
  }, []);

  const propertyOptions = useMemo(
    () => Array.from(new Set(liveRows.map((row) => row.property).filter(Boolean))),
    [liveRows],
  );

  const reportRows = useMemo(() => {
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthKey = `${lastMonthDate.getFullYear()}-${String(lastMonthDate.getMonth() + 1).padStart(2, "0")}`;
    const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString().slice(0, 10);
    const currentYear = String(now.getFullYear());

    return liveRows.filter((row) => {
      if (property !== "All properties" && row.property !== property) return false;
      if (period === "All time" || !row.checkInIso) return true;
      if (period === "This month") return row.checkInIso.startsWith(currentMonthKey);
      if (period === "Last month") return row.checkInIso.startsWith(lastMonthKey);
      if (period === "Last 3 months") return row.checkInIso >= threeMonthsAgo;
      if (period === "This year") return row.checkInIso.startsWith(currentYear);
      return true;
    });
  }, [liveRows, property, period]);

  const toPaise = (value: unknown) => {
    const num = Number(value);
    return Number.isFinite(num) && num > 0 ? Math.round(num * 100) : 0;
  };
  const fromPaise = (paise: number) => Math.round(paise) / 100;

  const paid = useMemo(
    () => reportRows.filter((row) => row.paymentStatus === "paid_to_stayco" || row.status === "Paid"),
    [reportRows],
  );
  const pendingRows = useMemo(
    () => reportRows.filter((row) => row.status === "Pending"),
    [reportRows],
  );

  const financialSummary = useMemo(() => {
    const acc = reportRows.reduce(
      (sum, row) => {
        const grossP = toPaise(row.gross);
        const payoutP = toPaise(row.payout);
        const gstP = toPaise(row.gst);
        const isCaptured = row.paymentStatus === "paid_to_stayco" || row.status === "Paid";
        const isRefunded =
          row.paymentStatus === "refunded" || row.paymentStatus === "partially_refunded";

        if (isCaptured) {
          sum.gross += grossP;
          sum.gst += gstP;
          sum.hostEarnings += payoutP;
        }
        if (row.status === "Pending") {
          sum.pending += payoutP;
        }
        if (row.payoutStatus === "held" && isCaptured) {
          sum.held += payoutP;
        } else if (row.payoutStatus === "payout_pending") {
          sum.eligible += payoutP;
        } else if (row.payoutStatus === "paid_to_host") {
          sum.paidToHost += payoutP;
        } else if (row.payoutStatus === "payout_failed") {
          sum.failed += payoutP;
        }
        if (isRefunded) {
          sum.refunded += grossP;
        }
        return sum;
      },
      {
        gross: 0,
        gst: 0,
        hostEarnings: 0,
        pending: 0,
        held: 0,
        eligible: 0,
        paidToHost: 0,
        failed: 0,
        refunded: 0,
      },
    );
    return {
      gross: fromPaise(acc.gross),
      totalGst: fromPaise(acc.gst),
      payouts: fromPaise(acc.hostEarnings),
      pending: fromPaise(acc.pending),
      held: fromPaise(acc.held),
      eligible: fromPaise(acc.eligible),
      paidToHost: fromPaise(acc.paidToHost),
      failed: fromPaise(acc.failed),
      refunded: fromPaise(acc.refunded),
    };
  }, [reportRows]);

  const { gross, totalGst, payouts, pending } = financialSummary;

  const monthlyTrend = useMemo(() => {
    const now = new Date();
    const buckets: Array<{ key: string; label: string; payout: number; isCurrent: boolean }> = [];
    for (let offset = 11; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-IN", { month: "short" });
      buckets.push({ key, label, payout: 0, isCurrent: offset === 0 });
    }
    const byKey = new Map(buckets.map((b) => [b.key, b]));
    for (const row of paid) {
      const monthKey = row.checkInIso?.slice(0, 7);
      const bucket = monthKey ? byKey.get(monthKey) : undefined;
      if (bucket) bucket.payout += row.payout;
    }
    const maxPayout = Math.max(...buckets.map((b) => b.payout), 0);
    const currentMonthPayout = buckets[buckets.length - 1]?.payout ?? 0;
    const prevMonthPayout = buckets[buckets.length - 2]?.payout ?? 0;
    let trendLabel = "No revenue yet";
    if (currentMonthPayout > 0 && prevMonthPayout > 0) {
      const pct = Math.round(((currentMonthPayout - prevMonthPayout) / prevMonthPayout) * 100);
      trendLabel = `${pct >= 0 ? "+" : ""}${pct}% vs last month`;
    } else if (currentMonthPayout > 0) {
      trendLabel = "Active this month";
    } else if (maxPayout > 0) {
      trendLabel = "Live 12-month data";
    }
    return { buckets, maxPayout, trendLabel };
  }, [paid]);

  const baseTableRows = activeTab === "Payments" ? paid : reportRows;
  const tableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseTableRows;
    return baseTableRows.filter((row) => {
      const haystack = [
        row.bookingReference,
        row.id,
        row.guest,
        row.property,
        row.dates,
        row.bookingStatus,
        row.paymentStatus,
        row.payoutStatus,
        row.settlementReference,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [baseTableRows, searchQuery]);

  const columns = useMemo<ColumnDef<BookingReport>[]>(
    () => [
      {
        accessorKey: "bookingReference",
        header: "Booking Ref",
        sortable: true,
        cell: ({ row }) => (
          <span className="font-mono font-bold text-[#1b2e4b]">
            {row.bookingReference || row.id}
          </span>
        ),
      },
      {
        id: "guestProperty",
        header: "Guest & Property",
        sortable: true,
        sortKey: "guest",
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-slate-900">{row.guest}</p>
            <p className="mt-0.5 text-xs text-slate-500">{row.property}</p>
          </div>
        ),
      },
      {
        accessorKey: "dates",
        header: "Stay Dates",
        sortable: true,
        cell: ({ row }) => (
          <span className="flex items-center gap-1.5 text-slate-600">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            {row.dates}
          </span>
        ),
      },
      {
        accessorKey: "gross",
        header: "Gross",
        align: "right",
        sortable: true,
        cell: ({ row }) => <span className="font-medium text-slate-700">{money(row.gross)}</span>,
      },
      {
        id: "hostPayout",
        header: "Host Payout",
        align: "right",
        sortable: true,
        cell: ({ row }) => (
          <span className="font-bold text-emerald-700">{money(row.payout)}</span>
        ),
      },
      {
        accessorKey: "bookingStatus",
        header: "Booking Status",
        sortable: true,
        cell: ({ row }) => {
          const s = (row.bookingStatus ?? row.status).toLowerCase();
          const displayLabel =
            s === "refunded" || s === "refund_pending" ? "cancelled" : s.replace(/_/g, " ");
          const style =
            s === "confirmed" || s === "completed" || s === "checked_in" || s === "paid"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : s.includes("cancel") || s === "expired" || s === "refunded" || s === "refund_pending" || s === "inactive"
                ? "border-slate-200 bg-slate-100 text-slate-600"
                : "border-amber-200 bg-amber-50 text-amber-800";
          return (
            <span
              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${style}`}
            >
              {displayLabel}
            </span>
          );
        },
      },
      {
        accessorKey: "paymentStatus",
        header: "Payment Status",
        sortable: true,
        cell: ({ row }) => {
          const ps = (row.paymentStatus ?? "pending").toLowerCase();
          const map: Record<string, { label: string; style: string }> = {
            paid_to_stayco: {
              label: "Paid to StayCo",
              style: "border-emerald-200 bg-emerald-50 text-emerald-700",
            },
            pending: {
              label: "Pending",
              style: "border-slate-200 bg-slate-50 text-slate-600",
            },
            failed: {
              label: "Failed",
              style: "border-rose-200 bg-rose-50 text-rose-700",
            },
            refund_pending: {
              label: "Refund Pending",
              style: "border-amber-200 bg-amber-50 text-amber-800",
            },
            refunded: {
              label: "Refunded",
              style: "border-slate-200 bg-slate-100 text-slate-700",
            },
            partially_refunded: {
              label: "Partially Refunded",
              style: "border-amber-200 bg-amber-50 text-amber-800",
            },
          };
          const badge = map[ps] ?? {
            label: ps.replace(/_/g, " "),
            style: "border-slate-200 bg-slate-50 text-slate-600",
          };
          return (
            <span
              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.style}`}
            >
              {badge.label}
            </span>
          );
        },
      },
      {
        accessorKey: "payoutStatus",
        header: "Payout Status",
        sortable: true,
        cell: ({ row }) => {
          const pStatus = (row.payoutStatus ?? "not_applicable").toLowerCase();
          const map: Record<string, { label: string; style: string; dot?: boolean }> = {
            held: {
              label: "Held",
              style: "border-amber-200 bg-amber-50 text-amber-800",
              dot: true,
            },
            payout_pending: {
              label: "Available for Payout",
              style: "border-blue-200 bg-blue-50 text-blue-800",
              dot: true,
            },
            payout_processing: {
              label: "Payout Processing",
              style: "border-indigo-200 bg-indigo-50 text-indigo-800",
              dot: true,
            },
            paid_to_host: {
              label: "Paid to Host",
              style: "border-emerald-200 bg-emerald-50 text-emerald-800",
              dot: true,
            },
            payout_failed: {
              label: "Payout Failed",
              style: "border-rose-200 bg-rose-50 text-rose-800",
              dot: true,
            },
            payout_reversed: {
              label: "Payout Reversed",
              style: "border-rose-200 bg-rose-50 text-rose-800",
              dot: true,
            },
            not_applicable: {
              label: "Not Applicable",
              style: "border-slate-200 bg-slate-50 text-slate-500",
              dot: false,
            },
          };
          const badge = map[pStatus] ?? map.not_applicable;
          return (
            <div>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.style}`}
              >
                {badge.dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                {badge.label}
              </span>
              {row.settlementReference && (
                <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                  UTR: {row.settlementReference}
                </p>
              )}
            </div>
          );
        },
      },
    ],
    [activeTab],
  );

  const exportReport = () => {
    if (!tableRows.length) return;
    const header = [
      "Booking Ref",
      "Guest",
      "Property",
      "Stay Dates",
      "Booking Status",
      "Payment Status",
      "Payout Status",
      "UTR Reference",
      "Gross (INR)",
      "Host Earnings (INR)",
    ];
    const csv = [
      header,
      ...tableRows.map((row) => [
        row.bookingReference || row.id,
        row.guest,
        row.property,
        row.dates,
        row.bookingStatus ?? row.status,
        row.paymentStatus ?? "",
        row.payoutStatus ?? "",
        row.settlementReference ?? "",
        row.gross,
        row.payout,
      ]),
    ]
      .map((line) => line.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const link = document.createElement("a");
    link.href = `data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`;
    link.download = `StayCo-Host-Report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  return (
    <OwnerShell title="Analytics & Revenue Reports">
      <div className="space-y-6">
        {/* Header & Subtitle */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-500">
              Track multi-month earnings, stay activity, and payout projections.
            </p>
            <div className="mt-2 inline-flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  dataSource === "live"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-amber-50 text-amber-800 border border-amber-200"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {dataSource === "live"
                  ? "Live account data connected"
                  : "Loading live account bookings..."}
              </span>
            </div>
          </div>
        </div>

        {/* Tab Navigation & Filters */}
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-2 sm:flex-row sm:items-center sm:justify-between">
          <nav className="flex gap-2 text-xs sm:text-sm font-semibold">
            {(["Overview", "Bookings", "Payments"] as const).map((tab) => (
              <button
                type="button"
                key={tab}
                onClick={() => {
                  setActiveTab(tab);
                  setCurrentPage(1);
                }}
                className={`rounded-xl px-4 py-2 transition ${
                  activeTab === tab
                    ? "bg-[#1b2e4b] text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {tab}
              </button>
            ))}
          </nav>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs focus:border-[#1b2e4b] focus:outline-none"
            >
              <option>All time</option>
              <option>This month</option>
              <option>Last month</option>
              <option>Last 3 months</option>
              <option>This year</option>
            </select>

            <select
              value={property}
              onChange={(e) => {
                setProperty(e.target.value);
                setCurrentPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs focus:border-[#1b2e4b] focus:outline-none"
            >
              <option>All properties</option>
              {propertyOptions.map((propName) => (
                <option key={propName} value={propName}>
                  {propName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4 Metric Cards */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
              <span>Total Guest Payments</span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <TrendingUp className="h-3.5 w-3.5" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{money(gross)}</p>
            <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-emerald-600">
              <ArrowUpRight className="h-3.5 w-3.5" />
              Captured by StayCo across {paid.length} paid {paid.length === 1 ? "stay" : "stays"}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-emerald-800">
              <span>Host Earnings</span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{money(payouts)}</p>
            <p className="mt-1 text-xs font-semibold text-emerald-700">
              Calculated host earnings (eligible post-checkout EOD)
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-amber-800">
              <span>Awaiting Confirmation / Payment</span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <Clock className="h-3.5 w-3.5" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{money(pending)}</p>
            <p className="mt-1 text-xs font-semibold text-amber-700">
              {pendingRows.length} pending {pendingRows.length === 1 ? "request" : "requests"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
              <span>Total Reservations</span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <BarChart3 className="h-3.5 w-3.5" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{reportRows.length}</p>
            <p className="mt-1 text-xs text-slate-500">
              {paid.length} paid · {pendingRows.length} pending ·{" "}
              {Math.max(0, reportRows.length - paid.length - pendingRows.length)} cancelled / expired
            </p>
          </div>
        </div>

        {/* Reconciliation Breakdown Strip (Consistent with Earnings & Payouts) */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
              Held Earnings
            </p>
            <p className="mt-1 text-lg font-extrabold text-slate-900">
              {money(financialSummary.held)}
            </p>
            <p className="text-[11px] text-amber-800">Awaiting checkout / EOD</p>
          </div>
          <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-800">
              Eligible Payout
            </p>
            <p className="mt-1 text-lg font-extrabold text-slate-900">
              {money(financialSummary.eligible)}
            </p>
            <p className="text-[11px] text-blue-800">Ready for bank transfer</p>
          </div>
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
              Paid to Host
            </p>
            <p className="mt-1 text-lg font-extrabold text-emerald-800">
              {money(financialSummary.paidToHost)}
            </p>
            <p className="text-[11px] text-emerald-700">Settled with UTR</p>
          </div>
          <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-rose-800">
              Failed Payouts
            </p>
            <p className="mt-1 text-lg font-extrabold text-rose-900">
              {money(financialSummary.failed)}
            </p>
            <p className="text-[11px] text-rose-700">Needs retry / attention</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
              Refunds & Deductions
            </p>
            <p className="mt-1 text-lg font-extrabold text-slate-900">
              {money(financialSummary.refunded)}
            </p>
            <p className="text-[11px] text-slate-500">Refunded guest bookings</p>
          </div>
        </div>

        {/* Overview Tab: Bar Chart + Breakdown */}
        {activeTab === "Overview" && (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* 12-Month Bar Chart (7 cols) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Monthly Revenue Trend</h3>
                  <p className="text-xs text-slate-500">
                    Net host payouts over the last 12 calendar months
                  </p>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  {monthlyTrend.trendLabel}
                </span>
              </div>

              {/* Bar Chart Container */}
              <div className="mt-8 flex h-44 items-end gap-2 sm:gap-3">
                {monthlyTrend.buckets.map((bucket) => {
                  const barHeightPx =
                    monthlyTrend.maxPayout > 0
                      ? Math.max(bucket.payout > 0 ? 12 : 4, Math.round((bucket.payout / monthlyTrend.maxPayout) * 136))
                      : 4;
                  return (
                    <div key={bucket.key} className="flex flex-1 flex-col items-center gap-2">
                      <div className="relative group w-full flex items-end justify-center">
                        <div
                          className={`w-full rounded-t-lg transition-all group-hover:opacity-80 ${
                            bucket.isCurrent
                              ? "bg-[#1b2e4b]"
                              : bucket.payout > 0
                                ? "bg-blue-200"
                                : "bg-slate-100"
                          }`}
                          style={{ height: `${barHeightPx}px` }}
                        />
                        {/* Tooltip on hover */}
                        <div className="pointer-events-none absolute -top-8 z-10 hidden whitespace-nowrap rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm group-hover:block">
                          {money(bucket.payout)}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-semibold ${
                          bucket.isCurrent ? "font-bold text-[#1b2e4b]" : "text-slate-400"
                        }`}
                      >
                        {bucket.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Payout Breakdown Progress Bars (5 cols) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900">Revenue Allocation Breakdown</h3>
                <p className="text-xs text-slate-500">Gross receipts, fees, and government taxes</p>
              </div>

              <div className="mt-6 space-y-5">
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-600">Gross Booking Volume</span>
                    <span className="font-bold text-slate-900">{money(gross)}</span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#1b2e4b]"
                      style={{ width: gross > 0 ? "100%" : "0%" }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-600">Host Settlement</span>
                    <span className="font-bold text-emerald-700">{money(payouts)}</span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{
                        width: gross > 0 ? `${Math.min(100, Math.round((payouts / gross) * 100))}%` : "0%",
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-600">Applicable GST Component</span>
                    <span className="font-bold text-slate-700">{money(totalGst)}</span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-400"
                      style={{
                        width: gross > 0 ? `${Math.min(100, Math.round((totalGst / gross) * 100))}%` : "0%",
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Detailed Bookings / Payments Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {activeTab === "Payments"
                  ? "Host Settlement Line Items"
                  : activeTab === "Bookings"
                    ? "All Reservation Records"
                    : "Recent Activity"}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {activeTab === "Payments"
                  ? "Track disbursements and bank transfer receipts"
                  : "Per-stay metrics, guest names, and confirmation statuses"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search ref, guest, property, status..."
                  aria-label="Search report bookings"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1b2e4b] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={exportReport}
                disabled={!tableRows.length}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] transition active:scale-95 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          <ReusableTable
            columns={columns}
            data={tableRows}
            getRowKey={(row) => row.id}
            emptyMessage="No booking records found for the selected filter."
            className="border-0 shadow-none rounded-none"
            paginationMode="client"
            pagination={{
              currentPage,
              pageSize,
              totalRecords: tableRows.length,
              onPageChange: setCurrentPage,
              onPageSizeChange: (size) => {
                setPageSize(size);
                setCurrentPage(1);
              },
              showPageSizeSelector: tableRows.length > 5,
              pageSizeOptions: [5, 10, 20, 50],
            }}
          />
        </div>

        {/* Policy footer */}
        <p className="text-xs text-slate-400">
          All financial reports are computed in INR (₹). Host earnings become eligible for payout at
          EOD (Asia/Kolkata) after guest payment capture and checkout completion. Bank settlements
          are tracked separately with verified UTR references on the Earnings & Payouts page.
        </p>
      </div>
    </OwnerShell>
  );
}
