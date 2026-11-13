import { useAuth } from "@/features/auth/AuthProvider";
import { OwnerShell } from "@/layouts/OwnerShell";
import { getHostPayoutStatement, type HostPayoutStatement } from "@/services/payoutService";
import { useEffect, useState } from "react";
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
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `StayCo-Payout-${statement.receiptNumber}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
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

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={downloadReceipt}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download CSV Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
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

              {statement.rows.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-xs sm:text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500 text-[11px]">
                      <tr>
                        <th className="p-4">Booking Ref</th>
                        <th className="p-4">Property & Dates</th>
                        <th className="p-4 text-right">Gross Paid</th>
                        <th className="p-4 text-right">Fee (8%)</th>
                        <th className="p-4 text-right font-bold text-slate-900">Host Net</th>
                        <th className="p-4 text-center">Payout Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {statement.rows.map((row) => (
                        <tr key={row.id} className="transition hover:bg-slate-50/60">
                          <td className="p-4 font-mono font-bold text-[#1b2e4b]">
                            {row.reference}
                          </td>
                          <td className="p-4">
                            <p className="font-semibold text-slate-900">{row.propertyName}</p>
                            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                              <Calendar className="h-3 w-3 text-slate-400" />
                              {row.checkIn} → {row.checkOut}
                            </p>
                          </td>
                          <td className="p-4 text-right font-medium text-slate-700">
                            {money(row.gross)}
                          </td>
                          <td className="p-4 text-right text-slate-500">
                            - {money(row.commission)}
                          </td>
                          <td className="p-4 text-right font-bold text-emerald-700">
                            {money(row.net)}
                          </td>
                          <td className="p-4 text-center">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                                row.payoutStatus.toLowerCase().includes("completed") ||
                                row.payoutStatus.toLowerCase().includes("paid")
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-amber-50 text-amber-800 border border-amber-200"
                              }`}
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-current" />
                              {row.payoutStatus.replace(/_/g, " ")}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-slate-500">
                  No completed stays found in this statement period.
                </div>
              )}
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
