import React, { useEffect, useMemo, useState } from "react";
import { OwnerShell } from "@/layouts/OwnerShell";
import { subscribeToHostBookings, type LiveHostBooking } from "./hostReportsData";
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
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

type BookingReport = {
  id: string;
  guest: string;
  property: string;
  dates: string;
  status: "Paid" | "Pending";
  gross: number;
  commission: number;
  payout: number;
};

const sampleRows: BookingReport[] = [
  {
    id: "STO-84A92K",
    guest: "Aarav Mehta",
    property: "The Fern Residency, Goa",
    dates: "18–21 Oct 2026",
    status: "Paid",
    gross: 19306,
    commission: 1931,
    payout: 17375,
  },
  {
    id: "STO-84A76P",
    guest: "Nisha Kapoor",
    property: "The Fern Residency, Goa",
    dates: "23–26 Oct 2026",
    status: "Paid",
    gross: 21240,
    commission: 2124,
    payout: 19116,
  },
  {
    id: "STO-83B11M",
    guest: "Rohan Shah",
    property: "Palm Grove Villa",
    dates: "01–04 Nov 2026",
    status: "Pending",
    gross: 28500,
    commission: 2850,
    payout: 25650,
  },
  {
    id: "STO-82C45R",
    guest: "Diya Iyer",
    property: "Palm Grove Villa",
    dates: "07–10 Nov 2026",
    status: "Paid",
    gross: 31900,
    commission: 3190,
    payout: 28710,
  },
];

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);

export default function HostReports() {
  const [period, setPeriod] = useState("This month");
  const [property, setProperty] = useState("All properties");
  const [activeTab, setActiveTab] = useState<"Overview" | "Bookings" | "Payments">("Overview");
  const [liveRows, setLiveRows] = useState<LiveHostBooking[]>([]);
  const [dataSource, setDataSource] = useState<"live" | "sample">("sample");

  useEffect(() => {
    return subscribeToHostBookings(
      (nextRows) => {
        if (nextRows.length) {
          setLiveRows(nextRows);
          setDataSource("live");
        }
      },
      () => undefined,
    );
  }, []);

  const reportRows = dataSource === "live" ? liveRows : sampleRows;
  const paid = useMemo(() => reportRows.filter((row) => row.status === "Paid"), [reportRows]);
  const gross = paid.reduce((sum, row) => sum + row.gross, 0);
  const commission = paid.reduce((sum, row) => sum + row.commission, 0);
  const payouts = paid.reduce((sum, row) => sum + row.payout, 0);
  const pending = reportRows
    .filter((row) => row.status === "Pending")
    .reduce((sum, row) => sum + row.payout, 0);

  const exportReport = () => {
    const header = "Booking ID,Guest,Property,Dates,Status,Gross,Commission,Host Payout";
    const csv = [
      header,
      ...reportRows.map((row) =>
        [
          row.id,
          `"${row.guest}"`,
          `"${row.property}"`,
          `"${row.dates}"`,
          row.status,
          row.gross,
          row.commission,
          row.payout,
        ].join(","),
      ),
    ].join("\n");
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
              Track multi-month earnings, commission reconciliations, and payout projections.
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
                  : "Pinned demonstration data (live sync pending)"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={exportReport}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV Report</span>
          </button>
        </div>

        {/* Tab Navigation & Filters */}
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-2 sm:flex-row sm:items-center sm:justify-between">
          <nav className="flex gap-2 text-xs sm:text-sm font-semibold">
            {(["Overview", "Bookings", "Payments"] as const).map((tab) => (
              <button
                type="button"
                key={tab}
                onClick={() => setActiveTab(tab)}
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
              onChange={(e) => setPeriod(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs focus:border-[#1b2e4b] focus:outline-none"
            >
              <option>This month</option>
              <option>Last month</option>
              <option>Last 3 months</option>
              <option>This year</option>
            </select>

            <select
              value={property}
              onChange={(e) => setProperty(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs focus:border-[#1b2e4b] focus:outline-none"
            >
              <option>All properties</option>
              <option>The Fern Residency, Goa</option>
              <option>Palm Grove Villa</option>
            </select>
          </div>
        </div>

        {/* 4 Metric Cards */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
              <span>Total Gross Value</span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <TrendingUp className="h-3.5 w-3.5" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{money(gross)}</p>
            <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-emerald-600">
              <ArrowUpRight className="h-3.5 w-3.5" />
              +12.8% vs previous cycle
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-emerald-800">
              <span>Payouts Settled</span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{money(payouts)}</p>
            <p className="mt-1 text-xs font-semibold text-emerald-700">
              {paid.length} bookings reconciled & paid
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-amber-800">
              <span>Upcoming Payouts</span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <Clock className="h-3.5 w-3.5" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{money(pending)}</p>
            <p className="mt-1 text-xs font-semibold text-amber-700">
              Next scheduled batch: 15th of the month
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
              <span>Total Bookings</span>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <BarChart3 className="h-3.5 w-3.5" />
              </div>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{reportRows.length}</p>
            <p className="mt-1 text-xs text-slate-500">
              {paid.length} completed · {reportRows.length - paid.length} upcoming
            </p>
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
                  Consistent Growth
                </span>
              </div>

              {/* Bar Chart Container */}
              <div className="mt-8 flex h-44 items-end gap-2 sm:gap-3">
                {[42, 55, 48, 66, 61, 78, 92, 73, 84, 88, 76, 96].map((height, index) => {
                  const months = [
                    "Nov",
                    "Dec",
                    "Jan",
                    "Feb",
                    "Mar",
                    "Apr",
                    "May",
                    "Jun",
                    "Jul",
                    "Aug",
                    "Sep",
                    "Oct",
                  ];
                  const isCurrent = index === 11;
                  return (
                    <div key={months[index]} className="flex flex-1 flex-col items-center gap-2">
                      <div className="relative group w-full flex items-end justify-center">
                        <div
                          className={`w-full rounded-t-lg transition-all group-hover:opacity-80 ${
                            isCurrent ? "bg-[#1b2e4b]" : "bg-blue-100"
                          }`}
                          style={{ height: `${height * 1.4}px` }}
                        />
                        {/* Tooltip on hover */}
                        <div className="pointer-events-none absolute -top-8 hidden rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm group-hover:block">
                          {height}%
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-semibold ${
                          isCurrent ? "font-bold text-[#1b2e4b]" : "text-slate-400"
                        }`}
                      >
                        {months[index]}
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
                    <div className="h-full rounded-full bg-[#1b2e4b]" style={{ width: "100%" }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-600">Host Net Settlement (90%)</span>
                    <span className="font-bold text-emerald-700">{money(payouts)}</span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: "90%" }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-600">StayCo Platform Fee (10%)</span>
                    <span className="font-bold text-slate-700">{money(commission)}</span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-amber-500" style={{ width: "10%" }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-600">Applicable GST Component</span>
                    <span className="font-bold text-slate-700">{money(gross * 0.18)}</span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-blue-400" style={{ width: "18%" }} />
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
                  ? "Track disbursements, commissions, and bank transfer receipts"
                  : "Per-stay metrics, guest names, and confirmation statuses"}
              </p>
            </div>
            <button
              type="button"
              onClick={exportReport}
              className="text-xs font-semibold text-[#1b2e4b] hover:underline"
            >
              Download CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Booking ID</th>
                  <th className="px-5 py-3.5">Guest & Property</th>
                  <th className="px-5 py-3.5">Stay Dates</th>
                  <th className="px-5 py-3.5 text-right">Gross</th>
                  <th className="px-5 py-3.5 text-right font-bold">
                    {activeTab === "Payments" ? "Commission" : "Host Payout"}
                  </th>
                  <th className="px-5 py-3.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportRows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/60">
                    <td className="px-5 py-4 font-mono font-bold text-[#1b2e4b]">{row.id}</td>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900">{row.guest}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{row.property}</p>
                    </td>
                    <td className="px-5 py-4 text-slate-600">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        {row.dates}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right font-medium text-slate-700">
                      {money(row.gross)}
                    </td>
                    <td className="px-5 py-4 text-right font-bold text-emerald-700">
                      {money(activeTab === "Payments" ? row.commission : row.payout)}
                    </td>
                    <td className="px-5 py-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          row.status === "Paid"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-amber-50 text-amber-800 border border-amber-200"
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Policy footer */}
        <p className="text-xs text-slate-400">
          All financial reports are computed in INR (₹). Payouts are transferred automatically to
          your registered partner bank account within 24 hours of scheduled check-in.
        </p>
      </div>
    </OwnerShell>
  );
}
