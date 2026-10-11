import { useAuth } from "@/features/auth/AuthProvider";
import { OwnerShell } from "@/pages/OwnerDashboardPage";
import { getHostPayoutStatement, type HostPayoutStatement } from "@/services/payoutService";
import { useEffect, useState } from "react";

const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;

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
      .catch(() => setError("Earnings are temporarily unavailable. Please try again."))
      .finally(() => setLoading(false));
  }, [user]);

  function downloadReceipt() {
    if (!statement) return;
    const rows = [
      ["StayCo payout statement", statement.receiptNumber],
      ["Host", statement.owner.name],
      ["Generated", statement.generatedAt],
      [],
      ["Booking", "Property", "Check-in", "Check-out", "Gross", "Commission", "Owner net", "Status"],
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
    const csv = rows.map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${statement.receiptNumber}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <OwnerShell title="Earnings">
      <p className="max-w-2xl text-sm leading-6 text-[var(--color-muted-text)]">
        This host payout statement is calculated from paid stays whose checkout date has passed.
        It is not proof of bank settlement.
      </p>
      {loading ? <p className="mt-5 rounded-xl bg-[var(--color-surface)] p-4 text-sm text-[var(--color-muted-text)]">Loading earnings…</p> : null}
      {error ? (
        <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">
          {error} <button type="button" onClick={() => window.location.reload()} className="ml-2 font-semibold underline">Retry</button>
        </p>
      ) : null}
      {statement ? <>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {[
          ["Eligible gross", statement.totals.gross],
          ["StayCo commission", statement.totals.commission],
          ["Host net", statement.totals.net],
        ].map(([label, value]) => (
          <article key={label} className="rounded-2xl bg-[var(--color-surface)] p-5">
            <p className="text-sm text-[var(--color-muted-text)]">{label}</p>
            <p className="mt-2 font-display text-3xl text-[var(--color-navy)]">
              {money(Number(value))}
            </p>
          </article>
        ))}
      </div>
      <p className="mt-5 text-xs text-[var(--color-muted-text)]">
        Receipt {statement.receiptNumber} · {statement.totals.eligibleBookings} eligible booking{statement.totals.eligibleBookings === 1 ? "" : "s"}.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" onClick={downloadReceipt} className="focus-ring rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white">
          Download payout receipt
        </button>
        <button type="button" onClick={() => window.print()} className="focus-ring rounded-full border border-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]">
          Print receipt
        </button>
      </div>
      <div className="mt-6 overflow-x-auto rounded-2xl border border-[var(--color-border)] bg-white">
        <table className="min-w-full text-left text-sm">
          <thead><tr className="border-b border-[var(--color-border)]"><th className="p-3">Booking</th><th className="p-3">Stay</th><th className="p-3">Gross</th><th className="p-3">Host net</th><th className="p-3">Status</th></tr></thead>
          <tbody>{statement.rows.map((row) => <tr key={row.id} className="border-b border-[var(--color-border)] last:border-0"><td className="p-3 font-semibold">{row.reference}</td><td className="p-3">{row.propertyName}<br /><span className="text-xs text-[var(--color-muted-text)]">{row.checkIn} to {row.checkOut}</span></td><td className="p-3">{money(row.gross)}</td><td className="p-3">{money(row.net)}</td><td className="p-3 capitalize">{row.payoutStatus.split("_").join(" ")}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-[var(--color-muted-text)]">{statement.note}</p>
      </> : null}
    </OwnerShell>
  );
}

export default OwnerEarningsPage;
