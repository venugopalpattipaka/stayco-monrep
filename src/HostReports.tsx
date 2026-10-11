import React, { useEffect, useMemo, useState } from "react";
import { OwnerShell } from "@/pages/OwnerDashboardPage";
import { subscribeToHostBookings, type LiveHostBooking } from "./hostReportsData";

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

const rows: BookingReport[] = [
  { id: "STO-84A92K", guest: "Aarav Mehta", property: "The Fern Residency, Goa", dates: "18–21 Oct 2026", status: "Paid", gross: 19306, commission: 1931, payout: 17375 },
  { id: "STO-84A76P", guest: "Nisha Kapoor", property: "The Fern Residency, Goa", dates: "23–26 Oct 2026", status: "Paid", gross: 21240, commission: 2124, payout: 19116 },
  { id: "STO-83B11M", guest: "Rohan Shah", property: "Palm Grove Villa", dates: "01–04 Nov 2026", status: "Pending", gross: 28500, commission: 2850, payout: 25650 },
  { id: "STO-82C45R", guest: "Diya Iyer", property: "Palm Grove Villa", dates: "07–10 Nov 2026", status: "Paid", gross: 31900, commission: 3190, payout: 28710 },
];

const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

export default function HostReports() {
  const [period, setPeriod] = useState("This month");
  const [property, setProperty] = useState("All properties");
  const [activeTab, setActiveTab] = useState("Overview");
  const [liveRows, setLiveRows] = useState<LiveHostBooking[]>([]);
  const [dataSource, setDataSource] = useState<"live" | "sample">("sample");
  useEffect(() => subscribeToHostBookings((nextRows) => { if (nextRows.length) { setLiveRows(nextRows); setDataSource("live"); } }, () => undefined), []);
  const reportRows = dataSource === "live" ? liveRows : rows;
  const paid = useMemo(() => reportRows.filter((row) => row.status === "Paid"), [reportRows]);
  const gross = paid.reduce((sum, row) => sum + row.gross, 0);
  const commission = paid.reduce((sum, row) => sum + row.commission, 0);
  const payouts = paid.reduce((sum, row) => sum + row.payout, 0);
  const pending = reportRows.filter((row) => row.status === "Pending").reduce((sum, row) => sum + row.payout, 0);

  const exportReport = () => {
    const header = "Booking ID,Guest,Property,Dates,Status,Gross,Commission,Host payout";
    const csv = [header, ...reportRows.map((row) => [row.id, row.guest, row.property, row.dates, row.status, row.gross, row.commission, row.payout].join(","))].join("\n");
    const link = document.createElement("a");
    link.href = `data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`;
    link.download = "stayo-host-booking-report.csv";
    link.click();
  };

  return (
    <OwnerShell title="Earnings & reports">
      <div className="min-w-0">
        <header className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-sm text-[#6e7b8c]">Track your bookings, payments and upcoming payouts.</p>
            <span className="mt-3 inline-flex rounded-full bg-[#e7f6ef] px-3 py-1 text-xs font-semibold text-[#20754c]">{dataSource === "live" ? "Live account data" : "Pinned · awaiting account data"}</span>
          </div>
          <button type="button" onClick={exportReport} className="rounded-xl bg-[#e56d45] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#cf5b35]">Export report</button>
        </header>

        <nav className="mt-8 flex gap-6 border-b border-[#e2e7ec] text-sm">
          {["Overview", "Bookings", "Payments"].map((tab) => <button type="button" key={tab} onClick={() => setActiveTab(tab)} className={`border-b-2 pb-3 font-semibold ${activeTab === tab ? "border-[#e56d45] text-[#183b56]" : "border-transparent text-[#8a95a3]"}`}>{tab}</button>)}
        </nav>

        <div className="mt-6 flex flex-wrap gap-3">
          <select value={period} onChange={(event) => setPeriod(event.target.value)} className="rounded-xl border border-[#dfe4ea] bg-white px-4 py-3 text-sm font-medium outline-none"><option>This month</option><option>Last month</option><option>Last 3 months</option><option>This year</option></select>
          <select value={property} onChange={(event) => setProperty(event.target.value)} className="rounded-xl border border-[#dfe4ea] bg-white px-4 py-3 text-sm font-medium outline-none"><option>All properties</option><option>The Fern Residency, Goa</option><option>Palm Grove Villa</option></select>
          <span className="self-center text-sm text-[#8a95a3]">Showing {period.toLowerCase()} · {property.toLowerCase()} · {reportRows.length} bookings</span>
        </div>

        <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[["Total earnings", money(gross), "+12.8% vs last month", "text-[#20754c]"], ["Payments received", money(payouts), `${paid.length} paid bookings`, "text-[#20754c]"], ["Pending payouts", money(pending), "Next payout · 15 Oct", "text-[#c57526]"], ["Total bookings", "24", "18 completed · 6 upcoming", "text-[#6e7b8c]"]].map(([label, value, note, color]) => <article key={label} className="rounded-2xl bg-white p-5 shadow-[0_5px_25px_rgba(27,39,56,0.05)]"><p className="text-sm text-[#7b8798]">{label}</p><p className="mt-3 text-2xl font-bold text-[#183b56]">{value}</p><p className={`mt-2 text-xs font-semibold ${color}`}>{note}</p></article>)}
        </section>

        {activeTab === "Overview" ? <section className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <article className="rounded-2xl bg-white p-6 shadow-[0_5px_25px_rgba(27,39,56,0.05)]"><div className="flex items-start justify-between"><div><h2 className="font-semibold text-[#183b56]">Earnings overview</h2><p className="mt-1 text-sm text-[#8a95a3]">Net host payout after StayO commission</p></div><span className="rounded-full bg-[#e7f6ef] px-3 py-1 text-xs font-semibold text-[#20754c]">Healthy</span></div><div className="mt-8 flex h-36 items-end gap-3">{[42, 55, 48, 66, 61, 78, 92, 73, 84, 88, 76, 96].map((height, index) => <div className="flex flex-1 flex-col items-center gap-2" key={index}><div className={`w-full rounded-t-md ${index === 11 ? "bg-[#e56d45]" : "bg-[#b9d8dc]"}`} style={{ height: `${height}%` }} /><span className="text-[10px] text-[#8a95a3]">{["Nov", "Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"][index]}</span></div>)}</div></article>
          <article className="rounded-2xl bg-white p-6 shadow-[0_5px_25px_rgba(27,39,56,0.05)]"><h2 className="font-semibold text-[#183b56]">Payout breakdown</h2><div className="mt-7 space-y-5"><div><div className="flex justify-between text-sm"><span className="text-[#6e7b8c]">Gross booking value</span><span className="font-semibold">{money(gross)}</span></div><div className="mt-2 h-2 rounded-full bg-[#e8edf0]"><div className="h-2 w-full rounded-full bg-[#8fc4c8]" /></div></div><div><div className="flex justify-between text-sm"><span className="text-[#6e7b8c]">StayO commission</span><span className="font-semibold">{money(commission)}</span></div><div className="mt-2 h-2 rounded-full bg-[#e8edf0]"><div className="h-2 w-[10%] rounded-full bg-[#e56d45]" /></div></div><div><div className="flex justify-between text-sm"><span className="text-[#6e7b8c]">GST collected</span><span className="font-semibold">{money(gross * 0.18)}</span></div><div className="mt-2 h-2 rounded-full bg-[#e8edf0]"><div className="h-2 w-[18%] rounded-full bg-[#f2bb72]" /></div></div></div></article>
        </section> : null}

        <section className="mt-6 overflow-hidden rounded-2xl bg-white shadow-[0_5px_25px_rgba(27,39,56,0.05)]"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8ebef] px-6 py-5"><div><h2 className="font-semibold text-[#183b56]">{activeTab === "Payments" ? "Payments received" : activeTab === "Bookings" ? "All bookings" : "Recent bookings"}</h2><p className="mt-1 text-sm text-[#8a95a3]">{activeTab === "Payments" ? "Track payment collection, commission and host payouts" : "Booking-level earnings and payment status"}</p></div><button type="button" onClick={exportReport} className="text-sm font-semibold text-[#e56d45]">Download CSV</button></div><div className="overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-[#fbfcfd] text-xs uppercase tracking-[0.1em] text-[#8a95a3]"><tr><th className="px-6 py-4">Booking</th><th className="px-6 py-4">Guest / property</th><th className="px-6 py-4">Stay dates</th><th className="px-6 py-4 text-right">Gross</th><th className="px-6 py-4 text-right">{activeTab === "Payments" ? "Commission" : "Host payout"}</th><th className="px-6 py-4">{activeTab === "Payments" ? "Payment" : "Status"}</th></tr></thead><tbody>{reportRows.map((row) => <tr key={row.id} className="border-t border-[#eef0f3]"><td className="px-6 py-5 font-semibold text-[#183b56]">{row.id}</td><td className="px-6 py-5"><p className="font-medium">{row.guest}</p><p className="mt-1 text-xs text-[#8a95a3]">{row.property}</p></td><td className="px-6 py-5 text-[#6e7b8c]">{row.dates}</td><td className="px-6 py-5 text-right font-medium">{money(row.gross)}</td><td className="px-6 py-5 text-right font-semibold">{money(activeTab === "Payments" ? row.commission : row.payout)}</td><td className="px-6 py-5"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${row.status === "Paid" ? "bg-[#e7f6ef] text-[#20754c]" : "bg-[#fff3df] text-[#a96719]"}`}>{row.status}</span></td></tr>)}</tbody></table></div></section>
        <p className="mt-5 text-xs text-[#8a95a3]">Reports are shown in INR. Payouts are transferred to your registered bank account after the guest check-in and applicable deductions.</p>
      </div>
    </OwnerShell>
  );
}
