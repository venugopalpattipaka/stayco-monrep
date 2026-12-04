import { useAuth } from "@/features/auth/AuthProvider";
import { OwnerShell } from "@/layouts/OwnerShell";
import { getHostPayoutStatement, type HostPayoutStatement } from "@/services/payoutService";
import { useEffect, useMemo, useState } from "react";
import { ColumnDef, ReusableTable } from "@/components/common/table";
import { exportTextFile, getPublicSiteOrigin, printOrShareSummary } from "@/platform";
import { toast } from "sonner";
import {
  AlertCircle,
  Building,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  IndianRupee,
  Info,
  Loader2,
  Printer,
  Receipt,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

const money = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;

export function OwnerEarningsPage() {
  const { user } = useAuth();
  const [statement, setStatement] = useState<HostPayoutStatement | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const columns = useMemo<ColumnDef<HostPayoutStatement["rows"][number]>[]>(
    () => [
      {
        accessorKey: "reference",
        header: "Booking Ref",
        sortable: true,
        cell: ({ row }) => (
          <span className="font-mono font-bold text-[#1b2e4b]">{row.reference}</span>
        ),
      },
      {
        id: "property",
        header: "Property & Dates",
        sortable: true,
        sortKey: "propertyName",
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-slate-900">{row.propertyName}</p>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
              <Calendar className="h-3 w-3 text-slate-400" />
              {row.checkIn} → {row.checkOut}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "gross",
        header: "Gross Paid",
        align: "right",
        sortable: true,
        cell: ({ row }) => <span className="font-medium text-slate-700">{money(row.gross)}</span>,
      },
      {
        accessorKey: "commission",
        header: "Fee (8%)",
        align: "right",
        sortable: true,
        cell: ({ row }) => <span className="text-slate-500">- {money(row.commission)}</span>,
      },
      {
        accessorKey: "net",
        header: "Host Net",
        align: "right",
        sortable: true,
        cell: ({ row }) => <span className="font-bold text-emerald-700">{money(row.net)}</span>,
      },
      {
        accessorKey: "payoutStatus",
        header: "Payout Status",
        align: "center",
        sortable: true,
        cell: ({ row }) => {
          const isPaid =
            row.payoutStatus.toLowerCase().includes("completed") ||
            row.payoutStatus.toLowerCase().includes("paid");
          return (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                isPaid
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {row.payoutStatus.replace(/_/g, " ")}
            </span>
          );
        },
      },
    ],
    [],
  );

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setError("");
    void getHostPayoutStatement()
      .then(setStatement)
      .catch(() => setError("Earnings statements are temporarily unavailable. Please try again."))
      .finally(() => setLoading(false));
  }, [user]);

  function downloadReceipt() {
    if (!statement) return;
    const rows = [
      ["StayCo Payout Statement", statement.receiptNumber],
      ["Host Name", statement.owner.name],
      ["Generated At", statement.generatedAt],
      [],
      [
        "Booking Reference",
        "Property Name",
        "Check-In",
        "Check-Out",
        "Gross Value",
        "StayCo Commission",
        "Host Net Payout",
        "Payout Status",
      ],
      ...statement.rows.map((row) => [
        row.reference,
        row.propertyName,
        row.checkIn,
        row.checkOut,
        row.gross,
        row.commission,
        row.net,
        row.payoutStatus,
      ]),
    ];
    const csv = rows
      .map((row) =>
        row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(","),
      )
      .join("\r\n");
    void exportTextFile({
      fileName: `StayCo-Payout-${statement.receiptNumber}.csv`,
      content: csv,
      mimeType: "text/csv;charset=utf-8",
      title: `StayCo Payout Statement ${statement.receiptNumber}`,
    }).catch(() => toast.error("Could not export payout statement."));
  }

  return (
    <OwnerShell title="Earnings & Payout Statements">
      <div className="space-y-6">
        {/* Header & Subtitle */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-500">
              Review completed stays, calculated platform fees, and host net transfers.
            </p>
          </div>
          {statement && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-mono font-semibold text-slate-700 shadow-xs">
              <Receipt className="h-3.5 w-3.5 text-slate-400" />
              <span>Statement: {statement.receiptNumber}</span>
            </div>
          )}
        </div>

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-slate-500 shadow-xs">
            <Loader2 className="h-8 w-8 animate-spin text-[#1b2e4b]" />
            <p className="mt-3 text-sm font-semibold text-slate-700">Calculating host earnings...</p>
            <p className="text-xs text-slate-400">Reconciling eligible reservations and stays</p>
          </div>
        )}

        {/* Error Alert */}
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
            {/* KPI Metric Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {/* Host Net Payout */}
              <div className="relative overflow-hidden rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 to-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Host Net Payout
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <IndianRupee className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                  {money(Number(statement.totals.net))}
                </p>
                <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  After 8% StayCo platform fee
                </p>
              </div>

              {/* Eligible Gross */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Eligible Gross Value
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    <TrendingUp className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                  {money(Number(statement.totals.gross))}
                </p>
                <p className="mt-1 text-xs text-slate-500">Total guest payments received</p>
              </div>

              {/* StayCo Commission */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    StayCo Fee (8%)
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    <Receipt className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-slate-700 sm:text-3xl">
                  {money(Number(statement.totals.commission))}
                </p>
                <p className="mt-1 text-xs text-slate-500">Technology & payment processing</p>
              </div>

              {/* Eligible Bookings Count */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Reconciled Stays
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-[#1b2e4b]">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                  {statement.totals.eligibleBookings}
                </p>
                <p className="mt-1 text-xs text-slate-500">Checked-out bookings</p>
              </div>
            </div>

            {/* Actions Bar */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Info className="h-4 w-4 text-[#1b2e4b]" />
                <span>
                  Statement for <strong className="text-slate-900">{statement.owner.name}</strong> ·
                  Generated {statement.generatedAt}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={downloadReceipt}
                  className="inline-flex min-h-[40px] w-full sm:w-auto justify-center items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64] active:scale-98"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download CSV Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void printOrShareSummary({
                      title: `StayCo Payout Statement - ${statement.receiptNumber}`,
                      text: `Payout statement ${statement.receiptNumber} · Net payout ${money(Number(statement.totals.net))}`,
                      url: `${getPublicSiteOrigin()}/host/earnings`,
                    }).catch(() => toast.error("Could not print or share statement."))
                  }
                  className="inline-flex min-h-[40px] w-full sm:w-auto justify-center items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 active:scale-98"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print Receipt</span>
                </button>
              </div>
            </div>

            {/* Statement Rows Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-100 px-5 py-4">
                <h3 className="text-sm font-bold text-slate-900">Line Item Reconciliation</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Individual booking breakdown with gross, commission, and net amounts.
                </p>
              </div>

              <ReusableTable
                columns={columns}
                data={statement.rows}
                getRowKey={(row) => row.id}
                emptyMessage="No completed stays found in this statement period."
                emptyIcon={<Receipt className="h-8 w-8 text-slate-300" />}
                className="border-0 shadow-none rounded-none"
                paginationMode="client"
                pagination={{
                  currentPage,
                  pageSize,
                  totalRecords: statement.rows.length,
                  onPageChange: setCurrentPage,
                  onPageSizeChange: (newSize) => {
                    setPageSize(newSize);
                    setCurrentPage(1);
                  },
                  showPageSizeSelector: statement.rows.length > 5,
                  pageSizeOptions: [5, 10, 20, 50],
                }}
              />
            </div>

            {/* Note & Policy Footer */}
            {statement.note && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">Important Settlement Notice:</p>
                <p className="mt-1 leading-relaxed text-slate-600">{statement.note}</p>
              </div>
            )}
          </>
        )}
      </div>
    </OwnerShell>
  );
}

export default OwnerEarningsPage;
