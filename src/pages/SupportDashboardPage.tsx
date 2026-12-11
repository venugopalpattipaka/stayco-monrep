import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { callAdminWorkspace } from "@/services/operationsService";
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Headphones,
  LifeBuoy,
} from "lucide-react";

type TicketRow = {
  id: string;
  subject?: string;
  name?: string;
  email?: string;
  status?: string;
  priority?: string;
  category?: string;
  updatedAt?: string;
};

export function SupportDashboardPage() {
  const [rows, setRows] = useState<TicketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void callAdminWorkspace({ action: "tickets" })
      .then((res) => {
        if (!active) return;
        setRows(Array.isArray(res.rows) ? (res.rows as TicketRow[]) : []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load support queue.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    const open = rows.filter((r) =>
      ["open", "assigned", "in_progress", "escalated"].includes(r.status ?? ""),
    ).length;
    const waiting = rows.filter((r) => r.status === "waiting_requester").length;
    const urgent = rows.filter(
      (r) => ["urgent", "high"].includes(r.priority ?? "") && r.status !== "closed",
    ).length;
    const resolved = rows.filter((r) => ["resolved", "closed"].includes(r.status ?? "")).length;
    return { total: rows.length, open, waiting, urgent, resolved };
  }, [rows]);

  const activeQueue = useMemo(
    () => rows.filter((r) => !["resolved", "closed"].includes(r.status ?? "")).slice(0, 8),
    [rows],
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="inline-flex items-center rounded-md border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-800">
            Support Operations
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Support Desk Overview
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Manage guest complaints, host escalations, cancellation requests, and active cases.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/tickets"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64]"
          >
            <Headphones className="h-4 w-4" />
            <span>Open Ticket Queue</span>
          </Link>
          <Link
            to="/bookings"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <CalendarCheck2 className="h-4 w-4" />
            <span>Booking Lookup</span>
          </Link>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard icon={LifeBuoy} label="Active Queue" value={stats.open} tone="navy" />
        <MetricCard icon={Clock} label="Waiting Requester" value={stats.waiting} tone="amber" />
        <MetricCard icon={AlertCircle} label="High / Urgent" value={stats.urgent} tone="rose" />
        <MetricCard
          icon={CheckCircle2}
          label="Resolved / Closed"
          value={stats.resolved}
          tone="emerald"
        />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Active Tickets Needing Attention</h2>
          <Link
            to="/tickets"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] hover:underline"
          >
            <span>View all ({stats.total})</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <p className="py-8 text-center text-xs text-slate-500">Loading support tickets...</p>
        ) : activeQueue.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No active open tickets right now.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {activeQueue.map((ticket) => (
              <Link
                key={ticket.id}
                to={`/admin/support/${ticket.id}`}
                className="flex flex-col justify-between gap-2 py-3 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:px-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#1b2e4b]">
                    {ticket.subject || "Support Request"}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {ticket.name || "Requester"} · {ticket.email || "No email"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-xs">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold capitalize text-slate-700">
                    {ticket.priority || "normal"}
                  </span>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold capitalize text-amber-800">
                    {(ticket.status || "open").replace(/_/g, " ")}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  tone: "navy" | "amber" | "rose" | "emerald";
}) {
  const toneClass =
    tone === "emerald"
      ? "bg-emerald-50 text-emerald-700"
      : tone === "rose"
        ? "bg-rose-50 text-rose-700"
        : tone === "amber"
          ? "bg-amber-50 text-amber-700"
          : "bg-slate-100 text-[#1b2e4b]";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${toneClass}`}>
        <Icon className="h-4 w-4" />
      </div>
      <p className="mt-3 text-2xl font-bold text-slate-900">{value}</p>
      <p className="text-xs font-medium text-slate-500">{label}</p>
    </div>
  );
}

export default SupportDashboardPage;
