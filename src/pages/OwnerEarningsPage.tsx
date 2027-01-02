import { useAuth } from "@/features/auth/AuthProvider";
import { OwnerShell } from "@/layouts/OwnerShell";
import {
  getHostPayoutStatement,
  type HostPayoutRow,
  type HostPayoutStatement,
} from "@/services/payoutService";
import { useEffect, useMemo, useState } from "react";
import { ColumnDef, ReusableTable } from "@/components/common/table";
import { exportTextFile } from "@/platform";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  IndianRupee,
  Info,
  Loader2,
  Lock,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";

const money = (value: number) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const PAYOUT_LABELS: Record<string, { label: string; style: string }> = {
  held: {
    label: "Held",
    style: "border-amber-200 bg-amber-50 text-amber-800",
  },
  payout_pending: {
    label: "Available for Payout",
    style: "border-blue-200 bg-blue-50 text-blue-800",
  },
  payout_processing: {
    label: "Payout Processing",
    style: "border-indigo-200 bg-indigo-50 text-indigo-800",
  },
  paid_to_host: {
    label: "Paid to Host",
    style: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  payout_failed: {
    label: "Payout Failed",
    style: "border-rose-200 bg-rose-50 text-rose-800",
  },
  payout_reversed: {
    label: "Payout Reversed",
    style: "border-rose-200 bg-rose-50 text-rose-800",
  },
};

const PAYMENT_LABELS: Record<string, { label: string; style: string }> = {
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

export function OwnerEarningsPage() {
  const { user } = useAuth();
  const [statement, setStatement] = useState<HostPayoutStatement | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError("");
    void getHostPayoutStatement()
      .then(setStatement)
      .catch(() => setError("Earnings statements are temporarily unavailable. Please try again."))
      .finally(() => setLoading(false));
  }, [user]);

  const dateAndSearchRows = useMemo(() => {
    const rows = statement?.rows ?? [];
    return rows.filter((row) => {
      if (fromDate && row.checkOut && row.checkOut < fromDate) return false;
      if (toDate && row.checkIn && row.checkIn > toDate) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const haystack = [
          row.reference,
          row.propertyName,
          row.guestName,
          row.checkIn,
          row.checkOut,
          row.settlementReference,
          row.razorpayPaymentId,
          row.payoutStatus,
          row.paymentStatus,
          row.bookingStatus,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [statement, fromDate, toDate, searchQuery]);

  const filteredRows = useMemo(() => {
    if (statusFilter === "all") return dateAndSearchRows;
    return dateAndSearchRows.filter((row) => row.payoutStatus === statusFilter);
  }, [dateAndSearchRows, statusFilter]);

  const kpis = useMemo(() => {
    const toPaise = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
    };
    const fromPaise = (p: number) => Math.round(p) / 100;
    const acc = dateAndSearchRows.reduce(
      (sum, row) => {
        const isCaptured =
          row.paymentStatus === "paid_to_stayco" ||
          row.paymentStatus === "paid" ||
          row.paymentStatus === "captured";
        if (isCaptured) {
          sum.guestPayments += toPaise(row.gross);
          sum.hostEarnings += toPaise(row.net);
        }
        sum.held += toPaise(row.heldAmount);
        sum.available += toPaise(row.eligibleAmount);
        sum.processing += toPaise(row.processingAmount);
        sum.paid += toPaise(row.paidAmount);
        sum.failed += toPaise(row.failedAmount);
        return sum;
      },
      { guestPayments: 0, hostEarnings: 0, held: 0, available: 0, processing: 0, paid: 0, failed: 0 },
    );
    return {
      totalGuestPayments: fromPaise(acc.guestPayments),
      hostEarnings: fromPaise(acc.hostEarnings),
      heldAmount: fromPaise(acc.held),
      availableForPayout: fromPaise(acc.available),
      payoutProcessing: fromPaise(acc.processing),
      paidToHost: fromPaise(acc.paid),
      payoutFailed: fromPaise(acc.failed),
    };
  }, [dateAndSearchRows]);

  const payoutHistoryRows = useMemo(
    () =>
      filteredRows.filter((row) =>
        ["paid_to_host", "payout_processing", "payout_failed", "payout_reversed"].includes(
          row.payoutStatus,
        ),
      ),
    [filteredRows],
  );

  const columns = useMemo<ColumnDef<HostPayoutRow>[]>(
    () => [
      {
        accessorKey: "reference",
        header: "Booking & Property",
        sortable: true,
        cell: ({ row }) => (
          <div>
            <span className="font-mono text-xs font-bold text-[#1b2e4b]">{row.reference}</span>
            <p className="font-semibold text-slate-900">{row.propertyName}</p>
            <p className="text-[11px] text-slate-500">Guest: {row.guestName || "Guest"}</p>
          </div>
        ),
      },
      {
        id: "dates",
        header: "Stay & Eligibility",
        sortable: true,
        sortKey: "checkOut",
        cell: ({ row }) => (
          <div className="text-xs">
            <p className="flex items-center gap-1 font-medium text-slate-800">
              <Calendar className="h-3 w-3 text-slate-400" />
              {row.checkIn} → {row.checkOut}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Eligible: {row.expectedPayoutDate || `${row.checkOut} EOD (IST)`}
            </p>
            {row.settledAt && (
              <p className="text-[11px] font-medium text-emerald-700">
                Settled: {row.settledAt.slice(0, 10)}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "gross",
        header: "Guest Paid",
        align: "right",
        sortable: true,
        cell: ({ row }) => (
          <div className="text-right">
            <p className="font-semibold text-slate-900">{money(row.gross)}</p>
            {row.razorpayPaymentId && (
              <p className="font-mono text-[10px] text-slate-400">{row.razorpayPaymentId}</p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "net",
        header: "Host Earnings",
        align: "right",
        sortable: true,
        cell: ({ row }) => (
          <div className="text-right">
            <p className="font-bold text-emerald-700">{money(row.net)}</p>
            <p className="text-[10px] text-slate-400">
              {row.commissionPercent}% commission
            </p>
          </div>
        ),
      },
      {
        accessorKey: "bookingStatus",
        header: "Booking Status",
        sortable: true,
        cell: ({ row }) => {
          const s = row.bookingStatus.toLowerCase();
          const displayLabel =
            s === "refunded" || s === "refund_pending" ? "cancelled" : s.replace(/_/g, " ");
          const style =
            s === "confirmed" || s === "completed" || s === "checked_in"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : s.includes("cancel") || s === "expired" || s === "refunded" || s === "refund_pending"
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
          const paymentBadge = PAYMENT_LABELS[row.paymentStatus] ?? {
            label: row.paymentStatus.replace(/_/g, " "),
            style: "border-slate-200 bg-slate-50 text-slate-600",
          };
          return (
            <span
              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${paymentBadge.style}`}
            >
              {paymentBadge.label}
            </span>
          );
        },
      },
      {
        accessorKey: "payoutStatus",
        header: "Payout Status",
        sortable: true,
        cell: ({ row }) => {
          const isNotApplicable =
            row.payoutStatus === "held" &&
            (row.paymentStatus !== "paid_to_stayco" ||
              ["refunded", "expired", "cancelled", "cancelled_by_guest", "cancelled_by_owner", "owner_rejected"].includes(
                row.bookingStatus.toLowerCase(),
              ));
          const payoutBadge = isNotApplicable
            ? {
                label: "Not Applicable",
                style: "border-slate-200 bg-slate-50 text-slate-500",
              }
            : (PAYOUT_LABELS[row.payoutStatus] ?? {
                label: row.payoutStatus.replace(/_/g, " "),
                style: "border-amber-200 bg-amber-50 text-amber-800",
              });
          return (
            <div className="space-y-1">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${payoutBadge.style}`}
              >
                {!isNotApplicable && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                {payoutBadge.label}
              </span>
              {row.settlementReference && (
                <p className="font-mono text-[10px] text-slate-500">
                  UTR: {row.settlementReference}
                </p>
              )}
              {row.payoutFailureReason && (
                <p className="text-[11px] font-medium text-rose-700">
                  {row.payoutFailureReason}
                </p>
              )}
            </div>
          );
        },
      },
    ],
    [],
  );

  function downloadReceipt() {
    if (!filteredRows.length) return;
    const rows = [
      [
        "Booking Ref",
        "Property",
        "Guest",
        "Check-In",
        "Check-Out",
        "Guest Paid (INR)",
        "Host Earnings (INR)",
        "Booking Status",
        "Payment Status",
        "Payout Status",
        "Expected Payout",
        "Transfer / UTR Ref",
      ],
      ...filteredRows.map((row) => [
        row.reference,
        row.propertyName,
        row.guestName ?? "",
        row.checkIn,
        row.checkOut,
        row.gross,
        row.net,
        row.bookingStatus,
        row.paymentStatus,
        row.payoutStatus,
        row.expectedPayoutDate ?? "",
        row.settlementReference ?? "",
      ]),
    ];
    const csv = rows
      .map((line) => line.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    void exportTextFile({
      fileName: `StayCo-Host-Earnings-${statement?.receiptNumber ?? "table"}.csv`,
      content: csv,
      mimeType: "text/csv;charset=utf-8",
      title: "StayCo Host Earnings Table",
    }).catch(() => toast.error("Could not export payout statement."));
  }

  return (
    <OwnerShell title="Earnings & Payouts">
      <div className="space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-600">
              Track guest payments captured by StayCo, held earnings, EOD payout eligibility
              (Asia/Kolkata), and verified bank settlements.
            </p>
          </div>
          {statement && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono font-semibold text-slate-700 shadow-xs">
              <Receipt className="h-3.5 w-3.5 text-slate-400" />
              <span>{statement.receiptNumber}</span>
            </div>
          )}
        </div>

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-slate-500 shadow-xs">
            <Loader2 className="h-8 w-8 animate-spin text-[#1b2e4b]" />
            <p className="mt-3 text-sm font-semibold text-slate-700">Reconciling host earnings...</p>
            <p className="text-xs text-slate-400">
              Calculating guest payments, held balances, and settled transfers
            </p>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1 font-semibold underline hover:text-rose-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {statement && !loading && (
          <>
            {/* 7 Clear KPI Summary Cards */}
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Total Guest Payments
                  </span>
                  <TrendingUp className="h-4 w-4 text-slate-400" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-slate-900">
                  {money(kpis.totalGuestPayments)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Captured guest payments received by StayCo
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Host Earnings
                  </span>
                  <IndianRupee className="h-4 w-4 text-[#1b2e4b]" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-slate-900">
                  {money(kpis.hostEarnings)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Your calculated earnings after applicable deductions
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                    Held Amount
                  </span>
                  <Lock className="h-4 w-4 text-amber-600" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-slate-900">
                  {money(kpis.heldAmount)}
                </p>
                <p className="mt-1 text-[11px] text-amber-800">
                  Held until guest checkout & EOD eligibility
                </p>
              </div>

              <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-800">
                    Available for Payout
                  </span>
                  <Wallet className="h-4 w-4 text-blue-600" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-slate-900">
                  {money(kpis.availableForPayout)}
                </p>
                <p className="mt-1 text-[11px] text-blue-800">
                  Eligible post-checkout earnings awaiting transfer
                </p>
              </div>

              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                    Payout Processing
                  </span>
                  <RefreshCw className="h-4 w-4 text-indigo-600" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-slate-900">
                  {money(kpis.payoutProcessing)}
                </p>
                <p className="mt-1 text-[11px] text-indigo-800">
                  Transfers currently being processed
                </p>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    Paid to Host
                  </span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-emerald-800">
                  {money(kpis.paidToHost)}
                </p>
                <p className="mt-1 text-[11px] text-emerald-700">
                  Settled payouts with verified UTR/bank reference
                </p>
              </div>

              <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 shadow-xs sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-rose-800">
                    Payout Failed
                  </span>
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                </div>
                <p className="mt-2 text-2xl font-extrabold text-rose-900">
                  {money(kpis.payoutFailed)}
                </p>
                <p className="mt-1 text-[11px] text-rose-700">
                  Failed transfers requiring bank detail verification or retry
                </p>
              </div>
            </div>

            {/* Policy & Settlement Notice */}
            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1b2e4b]" />
              <p>{statement.note}</p>
            </div>

            {/* Filters: Search, Date Range, Status Tabs */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search booking ref, property, guest, UTR..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-[#1b2e4b] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="flex items-center gap-1.5 text-slate-600">
                    <span>From</span>
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => {
                        setFromDate(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-slate-600">
                    <span>To</span>
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => {
                        setToDate(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                  </label>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "all", label: `All (${statement.rows.length})` },
                  { id: "held", label: "Held" },
                  { id: "payout_pending", label: "Available for Payout" },
                  { id: "payout_processing", label: "Processing" },
                  { id: "paid_to_host", label: "Paid to Host" },
                  { id: "payout_failed", label: "Failed" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter(tab.id);
                      setCurrentPage(1);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      statusFilter === tab.id
                        ? "bg-[#1b2e4b] text-white"
                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Booking-wise Earnings & Payout Table */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Booking-Wise Earnings Breakdown
                  </h2>
                  <p className="text-xs text-slate-500">
                    Independent Booking, Guest Payment, and Host Payout status per reservation.
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-semibold text-slate-500">
                    {filteredRows.length} booking{filteredRows.length === 1 ? "" : "s"}
                  </span>
                  <button
                    type="button"
                    onClick={downloadReceipt}
                    disabled={!filteredRows.length}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>
              <ReusableTable
                data={filteredRows}
                columns={columns}
                getRowKey={(row) => row.id}
                emptyMessage="No earnings records match your selected filters."
                className="border-0 shadow-none rounded-none"
                paginationMode="client"
                pagination={{
                  currentPage,
                  pageSize,
                  totalRecords: filteredRows.length,
                  onPageChange: setCurrentPage,
                  onPageSizeChange: (size) => {
                    setPageSize(size);
                    setCurrentPage(1);
                  },
                  showPageSizeSelector: filteredRows.length > 5,
                  pageSizeOptions: [5, 10, 20, 50],
                }}
              />
            </div>

            {/* Payout History */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">Payout Settlement History</h2>
              </div>
              {payoutHistoryRows.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-500">
                  <Clock className="h-4 w-4 text-slate-400" />
                  <span>
                    No bank transfers have been settled yet. Completed paid stays appear here once
                    processed with a verified UTR reference.
                  </span>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {payoutHistoryRows.map((row) => (
                    <div
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {row.propertyName} ·{" "}
                          <span className="font-mono text-[#1b2e4b]">{row.reference}</span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {row.settlementReference
                            ? `UTR / Ref: ${row.settlementReference}`
                            : "Reference pending"}
                          {row.settledAt ? ` · Settled ${row.settledAt.slice(0, 10)}` : ""}
                        </p>
                        {row.payoutFailureReason && (
                          <p className="mt-0.5 text-[11px] font-medium text-rose-700">
                            Failure: {row.payoutFailureReason}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-slate-900">
                          {money(row.paidAmount || row.net)}
                        </p>
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            (PAYOUT_LABELS[row.payoutStatus] ?? PAYOUT_LABELS.held).style
                          }`}
                        >
                          {(PAYOUT_LABELS[row.payoutStatus] ?? PAYOUT_LABELS.held).label}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </OwnerShell>
  );
}

export default OwnerEarningsPage;
