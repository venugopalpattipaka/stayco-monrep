import { Fragment, useEffect, useMemo, useState, type ReactNode, type FormEvent } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { callAdminWorkspace } from "@/services/operationsService";
import { ColumnDef, ReusablePagination, ReusableTable } from "@/components/common/table";
import { getCurrentAppKey } from "@/lib/domainConfig";
import { exportTextFile, getPublicSiteOrigin, printOrShareSummary } from "@/platform";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  Filter,
  Headphones,
  History,
  LifeBuoy,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
  XCircle,
} from "lucide-react";

type Data = Record<string, any>;

async function operation(input: Data): Promise<Data> {
  return callAdminWorkspace(input);
}

const readable = (value: unknown) => String(value ?? "Not recorded").replace(/_/g, " ");

function getOperationsPaths() {
  const isSupport = getCurrentAppKey() === "support";
  return {
    isSupport,
    ticketsBase: isSupport ? "/tickets" : "/admin/support",
    bookingsBase: isSupport ? "/bookings" : "/admin/bookings",
  };
}

const preserveTechnicalValue = (key: string, value: unknown): string => {
  if (value === null || value === undefined || value === "") return "Not recorded";
  const str = String(value);
  const lowerKey = key.toLowerCase();
  if (
    lowerKey === "id" ||
    lowerKey.endsWith("id") ||
    lowerKey.endsWith("reference") ||
    lowerKey.includes("email") ||
    lowerKey.includes("phone") ||
    str.startsWith("pay_") ||
    str.startsWith("order_") ||
    str.startsWith("iu_") ||
    str.includes("@") ||
    str.includes("://")
  ) {
    return str;
  }
  return readable(value);
};

const money = (value: unknown) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(value) || 0);

function formatISTDateTime(value: unknown): string {
  if (!value) return "Not recorded";
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) return readable(value);
  return `${new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed)} IST`;
}

function formatStayRange(checkIn: unknown, checkOut: unknown): string | null {
  if (!checkIn && !checkOut) return null;
  const fmt = (raw: unknown) => {
    if (!raw) return "";
    const parsed = new Date(`${String(raw)}T00:00:00+05:30`);
    if (Number.isNaN(parsed.getTime())) return String(raw);
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
    }).format(parsed);
  };
  return `${fmt(checkIn) || "—"} → ${fmt(checkOut) || "—"}`;
}

function useRecord(action: string, id?: string) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    operation({ action, ...(id ? { id } : {}) })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [action, id, revision]);

  return { data, error, refresh: () => setRevision((v) => v + 1) };
}

function Shell({ title, children, error }: { title: string; children: ReactNode; error?: string }) {
  const { isSupport } = getOperationsPaths();
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-800 border border-amber-200/80">
            {isSupport ? "StayCo Support" : "StayCo Control"}
          </span>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs font-medium text-slate-500">
            {isSupport ? "Resolution Desk" : "Operations Desk"}
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {title}
        </h1>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {children}
    </div>
  );
}

function Badge({ value }: { value: unknown }) {
  const text = readable(value);
  const normalized = String(value ?? "").toLowerCase();

  if (
    [
      "paid",
      "confirmed",
      "active",
      "enabled",
      "resolved",
      "completed",
      "processed",
      "settled",
      "captured",
      "yes",
      "automatic emails enabled",
    ].includes(normalized)
  ) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
        <CheckCircle2 className="h-3 w-3" />
        <span className="capitalize">{text}</span>
      </span>
    );
  }

  if (
    [
      "pending",
      "requested",
      "processing",
      "refund_pending",
      "submitting",
      "open",
      "in_progress",
      "waiting_requester",
      "eligible",
      "partial",
    ].includes(normalized)
  ) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        <Clock className="h-3 w-3" />
        <span className="capitalize">{text}</span>
      </span>
    );
  }

  if (["refunded", "partially_refunded"].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
        <RefreshCw className="h-3 w-3" />
        <span className="capitalize">{text}</span>
      </span>
    );
  }

  if (
    [
      "failed",
      "cancelled",
      "cancelled_by_owner",
      "expired",
      "rejected",
      "closed",
      "urgent",
      "no",
      "unpaid",
      "automatic emails paused",
    ].includes(normalized)
  ) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
        <XCircle className="h-3 w-3" />
        <span className="capitalize">{text}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600">
      <span className="capitalize">{text}</span>
    </span>
  );
}

function Fields({ data }: { data: Data }) {
  return (
    <dl className="grid gap-2.5 sm:grid-cols-2">
      {Object.entries(data).map(([key, value]) => (
        <div key={key} className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {readable(key.replace(/([a-z])([A-Z])/g, "$1 $2"))}
          </dt>
          <dd className="mt-1 break-words text-xs font-medium text-slate-800">
            {value && typeof value === "object" ? (
              <Fields data={value} />
            ) : (
              preserveTechnicalValue(key, value)
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function InfoFields({ data }: { data: Data }) {
  return (
    <dl className="grid gap-2.5 sm:grid-cols-2">
      {Object.entries(data).map(([key, value]) => (
        <div key={key} className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {readable(key.replace(/([a-z])([A-Z])/g, "$1 $2"))}
          </dt>
          <dd className="mt-1 break-words text-xs font-bold text-slate-900">
            {preserveTechnicalValue(key, value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* =========================================================================
   1. BOOKINGS LIST PAGE
   ========================================================================= */
export function AdminBookingsPage() {
  const { bookingsBase } = getOperationsPaths();
  const { data, error } = useRecord("bookings");
  const [extra, setExtra] = useState<Data[]>([]);
  const [next, setNext] = useState<string | null | undefined>();
  const [filter, setFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [params] = useSearchParams();

  if (params.get("record")) {
    return <Navigate replace to={`${bookingsBase}/${encodeURIComponent(params.get("record")!)}`} />;
  }

  const rows = [...(data?.rows ?? []), ...extra].filter((b) => {
    const matchesText = `${b.reference} ${b.propertyName} ${b.status}`
      .toLowerCase()
      .includes(filter.toLowerCase());
    const checkIn = String(b.checkIn ?? "");
    const checkOut = String(b.checkOut ?? b.checkIn ?? "");
    const matchesFrom = !fromDate || checkOut >= fromDate;
    const matchesTo = !toDate || checkIn <= toDate;
    return matchesText && matchesFrom && matchesTo;
  });

  const cursor = next === undefined ? data?.next : next;

  const bookingColumns = useMemo<ColumnDef<Data>[]>(
    () => [
      {
        accessorKey: "reference",
        header: "Booking reference",
        sortable: true,
        cell: ({ row }) => (
          <Link
            to={`${bookingsBase}/${row.id}`}
            className="font-bold text-[#1b2e4b] hover:underline"
          >
            {row.reference}
          </Link>
        ),
      },
      {
        id: "propertyStay",
        header: "Property / stay",
        sortable: true,
        sortKey: "propertyName",
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-slate-900">{row.propertyName}</p>
            <p className="text-[11px] text-slate-500">
              {row.checkIn} to {row.checkOut} · {row.guests} guests
            </p>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        sortable: true,
        cell: ({ row }) => <Badge value={row.status} />,
      },
      {
        id: "checkedIn",
        header: "Checked in",
        sortable: true,
        cell: ({ row }) => <Badge value={row.checkedIn === true ? "yes" : "no"} />,
      },
      {
        accessorKey: "totalAmount",
        header: "Booking value",
        sortable: true,
        cell: ({ row }) => (
          <span className="font-bold text-slate-900">{money(row.totalAmount)}</span>
        ),
      },
      {
        id: "controls",
        header: "Controls",
        cell: ({ row }) => (
          <Link
            to={`${bookingsBase}/${row.id}`}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <span>View details</span>
          </Link>
        ),
      },
    ],
    [bookingsBase],
  );

  return (
    <Shell title="Bookings" error={error || failure}>
      <p className="text-xs text-slate-500">
        Reservation details, stay dates, and operational history in one place.
      </p>

      {/* Filter and Date Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="booking-filter-input"
            name="bookingFilter"
            aria-label="Filter loaded bookings"
            placeholder="Filter loaded bookings by reference, property or status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-4 text-xs font-medium text-slate-800 placeholder:text-slate-400 transition hover:bg-slate-100/70 focus:border-[#1b2e4b] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="booking-from-date" className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <span>Stay date from</span>
            <input
              id="booking-from-date"
              name="fromDate"
              aria-label="Stay date from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
          </label>
          <label htmlFor="booking-to-date" className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <span>Stay date to</span>
            <input
              id="booking-to-date"
              name="toDate"
              aria-label="Stay date to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
          </label>
          <button
            type="button"
            onClick={() =>
              void printOrShareSummary({
                title: "StayCo Bookings",
                text: `Bookings report (${rows.length} entries)`,
                url: `${getPublicSiteOrigin()}${bookingsBase}`,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5 text-slate-400" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Bookings Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <ReusableTable
          columns={bookingColumns}
          data={rows}
          getRowKey={(b) => b.id}
          isLoading={!data && !error}
          skeletonRows={5}
          emptyMessage="No matching bookings."
          className="border-0 shadow-none rounded-none"
        />
      </div>

      {cursor && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setFailure("");
              try {
                const result = await operation({ action: "bookings", after: cursor });
                setExtra((old) => [...old, ...result.rows]);
                setNext(result.next);
              } catch (e) {
                setFailure((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50"
          >
            {busy ? "Loading..." : "Load more"}
          </button>
        </div>
      )}
    </Shell>
  );
}

/* =========================================================================
   2. BOOKING DETAIL PAGE
   ========================================================================= */
export function AdminBookingDetailPage() {
  const { bookingsBase } = getOperationsPaths();
  const { id } = useParams();
  const { data, error, refresh } = useRecord("booking", id);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  return (
    <Shell title="Booking details" error={error || failure}>
      <Link
        to={bookingsBase}
        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to bookings</span>
      </Link>

      {!data ? (
        !error && <p role="status" className="text-xs text-slate-500">Loading booking...</p>
      ) : (
        <div className="space-y-6">
          {/* Hero Banner */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                Reservation
              </span>
              <h2 className="mt-1 text-xl font-bold text-slate-900">
                {data.booking.propertyName}
              </h2>
              <p className="font-mono text-xs font-semibold text-slate-500">
                {data.booking.reference}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <Badge value={data.booking.status} />
              <p className="mt-1 text-xs text-slate-500">
                {data.booking.checkIn} to {data.booking.checkOut}
              </p>
            </div>
          </div>

          {/* 2-Column Info Grid */}
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900 mb-3">Stay summary</h2>
              <InfoFields
                data={{
                  checkIn: data.booking.checkIn,
                  checkOut: data.booking.checkOut,
                  guests: data.booking.guests,
                  bookingValue: money(data.booking.totalAmount),
                  payment: data.booking.paymentStatus,
                  checkInStatus: data.booking.checkedIn ? "Completed" : "Not checked in",
                }}
              />
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900 mb-3">People and payment</h2>
              <InfoFields
                data={{
                  guest: data.guest?.displayName || data.guest?.name || data.guest?.email,
                  guestEmail: data.guest?.email,
                  host: data.host?.displayName || data.host?.name || data.host?.email,
                  hostEmail: data.host?.email,
                  paymentId: data.payment?.razorpayPaymentId || data.payment?.id || "Not recorded",
                  paymentStatus: data.payment?.status || data.booking.paymentStatus,
                }}
              />
            </div>
          </div>

          {/* Booking History Events */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 mb-3">Booking history</h2>
            {data.events.length ? (
              <div className="space-y-2">
                {data.events.map((e: Data) => (
                  <details
                    key={e.id}
                    className="group rounded-xl border border-slate-200 bg-slate-50/50 p-3"
                  >
                    <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold text-slate-800">
                      <span>
                        {readable(
                          e.type ??
                            e.eventType ??
                            e.event ??
                            e.status ??
                            e.action ??
                            e.summary ??
                            "Booking event",
                        )}{" "}
                        · {formatISTDateTime(e.createdAt)}
                      </span>
                      <ChevronDown className="h-4 w-4 text-slate-400 group-open:rotate-180 transition-transform" />
                    </summary>
                    <div className="mt-3 pt-3 border-t border-slate-200/80">
                      <Fields data={e} />
                    </div>
                  </details>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No recorded events.</p>
            )}
          </div>

          {/* Internal Notes */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 mb-3">Internal notes</h2>
            <div className="space-y-2.5">
              {data.notes.map((n: Data) => (
                <div key={n.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-800 leading-relaxed">{n.note}</p>
                  <p className="mt-1 text-[11px] font-medium text-slate-400">
                    {n.actorName || "Staff member"} · {formatISTDateTime(n.createdAt)}
                  </p>
                </div>
              ))}
            </div>

            {!data.notes.length && !data.canNote && (
              <p className="text-xs text-slate-500">No internal notes.</p>
            )}

            {data.canNote && (
              <form
                className="mt-4 space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  setFailure("");
                  try {
                    await operation({ action: "booking_note", id, note });
                    setNote("");
                    refresh();
                  } catch (err) {
                    setFailure((err as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <label htmlFor="booking-staff-note" className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Staff-only note
                  <textarea
                    id="booking-staff-note"
                    name="note"
                    required
                    minLength={3}
                    maxLength={2000}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Add an internal note about this booking..."
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50"
                >
                  {busy ? "Saving..." : "Save internal note"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </Shell>
  );
}

/* =========================================================================
   3. SUPPORT DESK PAGE
   ========================================================================= */
export function AdminSupportPage() {
  const { ticketsBase } = getOperationsPaths();
  const { data, error, refresh } = useRecord("tickets");
  const [params] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filteredRows = useMemo(() => {
    const queryText = searchQuery.trim().toLowerCase();
    return (data?.rows ?? []).filter((row: Data) => {
      if (statusFilter !== "all" && String(row.status ?? "") !== statusFilter) {
        return false;
      }
      if (
        priorityFilter !== "all" &&
        String(row.priority ?? "normal") !== priorityFilter
      ) {
        return false;
      }
      if (!queryText) return true;
      return `${row.id} ${row.subject ?? ""} ${row.name ?? ""} ${row.email ?? ""} ${row.category ?? ""}`
        .toLowerCase()
        .includes(queryText);
    });
  }, [data?.rows, searchQuery, statusFilter, priorityFilter]);

  const ticketColumns = useMemo<ColumnDef<Data>[]>(
    () => [
      {
        id: "ticket",
        header: "Ticket / subject",
        sortable: true,
        sortKey: "subject",
        cell: ({ row }) => (
          <div>
            <Link
              to={`${ticketsBase}/${row.id}`}
              className="font-bold text-[#1b2e4b] hover:underline"
            >
              {row.subject}
            </Link>
            <p className="font-mono text-[10px] text-slate-400">{row.id}</p>
          </div>
        ),
      },
      {
        id: "requester",
        header: "Requester",
        sortable: true,
        sortKey: "name",
        cell: ({ row }) => (
          <div className="font-medium text-slate-800">
            <p>{row.name}</p>
            <p className="font-mono text-[10px] text-slate-400">{row.email}</p>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        sortable: true,
        cell: ({ row }) => <Badge value={row.status} />,
      },
      {
        accessorKey: "priority",
        header: "Priority",
        sortable: true,
        cell: ({ row }) => (
          <span className="capitalize font-medium text-slate-700">
            {row.priority ?? "normal"}
          </span>
        ),
      },
      {
        accessorKey: "updatedAt",
        header: "Updated",
        sortable: true,
        cell: ({ row }) => <span className="text-slate-500">{formatISTDateTime(row.updatedAt)}</span>,
      },
    ],
    [ticketsBase],
  );

  if (params.get("record")) {
    return <Navigate replace to={`${ticketsBase}/${encodeURIComponent(params.get("record")!)}`} />;
  }

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setBusy(true);
    setFailure("");
    try {
      await operation({ action: "ticket_create", ...fields });
      form.reset();
      setCreating(false);
      refresh();
    } catch (err) {
      setFailure((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="Support desk" error={error || failure}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">
          Latest 100 tickets. Open a ticket to reply, assign or resolve it.
        </p>
        <button
          type="button"
          onClick={() => setCreating(!creating)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{creating ? "Close form" : "Create ticket"}</span>
        </button>
      </div>

      {creating && (
        <form
          className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4"
          onSubmit={create}
        >
          <h2 className="text-sm font-bold text-slate-900">Create a support ticket</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label htmlFor="support-create-name" className="block text-xs font-bold text-slate-700">
              Requester name
              <input
                id="support-create-name"
                name="name"
                required
                minLength={2}
                maxLength={100}
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              />
            </label>
            <label htmlFor="support-create-email" className="block text-xs font-bold text-slate-700">
              Requester email
              <input
                id="support-create-email"
                name="email"
                type="email"
                required
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              />
            </label>
          </div>
          <label htmlFor="support-create-subject" className="block text-xs font-bold text-slate-700">
            Subject
            <input
              id="support-create-subject"
              name="subject"
              required
              minLength={3}
              maxLength={160}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
          </label>
          <label htmlFor="support-create-message" className="block text-xs font-bold text-slate-700">
            Request
            <textarea
              id="support-create-message"
              name="message"
              required
              minLength={10}
              maxLength={4000}
              rows={4}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50"
          >
            {busy ? "Creating..." : "Create ticket"}
          </button>
        </form>
      )}

      {/* Tickets Search & Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="support-ticket-search"
            name="ticketSearch"
            aria-label="Search tickets"
            placeholder="Search tickets by subject, ID, requester or email"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-4 text-xs font-medium text-slate-800 placeholder:text-slate-400 transition hover:bg-slate-100/70 focus:border-[#1b2e4b] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]/20"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            id="support-status-filter"
            name="statusFilter"
            aria-label="Filter by ticket status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#1b2e4b] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]/20"
          >
            <option value="all">All statuses</option>
            <option value="open">Open</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In progress</option>
            <option value="waiting_requester">Waiting requester</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
          <select
            id="support-priority-filter"
            name="priorityFilter"
            aria-label="Filter by ticket priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#1b2e4b] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]/20"
          >
            <option value="all">All priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>

      {/* Tickets Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <ReusableTable
          columns={ticketColumns}
          data={filteredRows}
          getRowKey={(t) => t.id}
          isLoading={!data && !error}
          skeletonRows={5}
          emptyMessage={data?.rows?.length ? "No matching tickets." : "No support tickets yet."}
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
    </Shell>
  );
}

/* =========================================================================
   4. SUPPORT DETAIL PAGE
   ========================================================================= */
export function AdminSupportDetailPage() {
  const { ticketsBase } = getOperationsPaths();
  const { id } = useParams();
  const { data, error, refresh } = useRecord("ticket", id);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  async function update(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setFailure("");
    try {
      await operation({
        action: "ticket_update",
        id,
        expectedVersion: data?.ticket.version ?? 0,
        ...fields,
      });
      refresh();
    } catch (err) {
      setFailure((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="Support ticket" error={error || failure}>
      <Link
        to={ticketsBase}
        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to support desk</span>
      </Link>

      {!data ? (
        !error && <p role="status" className="text-xs text-slate-500">Loading ticket...</p>
      ) : (
        <div className="space-y-6">
          {/* Ticket Header Card */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">{data.ticket.subject}</h2>
              <Badge value={data.ticket.status} />
            </div>
            <p className="text-xs text-slate-600">
              <span className="font-semibold text-slate-900">{data.ticket.name}</span> ·{" "}
              <span className="font-mono text-slate-500">{data.ticket.email}</span>
            </p>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
              {data.ticket.message}
            </div>
            <p className="text-[11px] font-mono text-slate-400">Reference: {id}</p>
          </div>

          {/* Update Ticket Form */}
          <form
            className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4"
            onSubmit={update}
            key={data.ticket.version ?? 0}
          >
            <h2 className="text-sm font-bold text-slate-900">Update ticket</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label htmlFor="support-ticket-status" className="block text-xs font-bold text-slate-700">
                Status
                <select
                  id="support-ticket-status"
                  name="status"
                  defaultValue={data.ticket.status}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                >
                  {[
                    "open",
                    "assigned",
                    "in_progress",
                    "waiting_requester",
                    "resolved",
                    "closed",
                  ].map((s) => (
                    <option key={s} value={s}>
                      {readable(s)}
                    </option>
                  ))}
                </select>
              </label>

              <label htmlFor="support-ticket-priority" className="block text-xs font-bold text-slate-700">
                Priority
                <select
                  id="support-ticket-priority"
                  name="priority"
                  defaultValue={data.ticket.priority ?? "normal"}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                >
                  {["low", "normal", "high", "urgent"].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label htmlFor="support-ticket-assignee" className="block text-xs font-bold text-slate-700">
              Assigned staff member
              <select
                id="support-ticket-assignee"
                name="assigneeId"
                defaultValue={data.ticket.assigneeId ?? ""}
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              >
                <option value="">Unassigned</option>
                {data.ticket.assigneeId &&
                  !data.assignees.some((s: Data) => s.id === data.ticket.assigneeId) && (
                    <option value={data.ticket.assigneeId}>
                      Previous assignee (choose an active member)
                    </option>
                  )}
                {data.assignees.map((s: Data) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label htmlFor="support-ticket-note" className="block text-xs font-bold text-slate-700">
              Internal note (never emailed)
              <textarea
                id="support-ticket-note"
                name="note"
                maxLength={4000}
                rows={3}
                placeholder="Add confidential team notes here..."
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              />
            </label>

            <label htmlFor="support-ticket-reply" className="block text-xs font-bold text-slate-700">
              Message to requester (required when resolving)
              <textarea
                id="support-ticket-reply"
                name="publicReply"
                maxLength={4000}
                rows={3}
                placeholder="Write message to send to the guest or host..."
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              />
            </label>

            <p className="text-[11px] text-slate-500">
              Requester notifications respect the automatic-email switch and Support Update template
              setting. Saving does not confirm email delivery.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50"
              >
                {busy ? "Saving..." : "Save update"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={refresh}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Reload ticket
              </button>
            </div>
          </form>

          {/* Ticket History */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 mb-3">Ticket history</h2>
            {data.history.length ? (
              <div className="space-y-3">
                {data.history.map((h: Data) => (
                  <div key={h.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                    <p className="text-slate-800">
                      <strong>{h.actorName || "Staff member"}</strong> · Changed from{" "}
                      {readable(h.beforeStatus)} to {readable(h.afterStatus)}
                    </p>
                    {h.note && (
                      <p className="mt-1 text-slate-600 bg-white p-2 rounded border border-slate-100">
                        <span className="font-semibold text-slate-800">Internal: </span>
                        {h.note}
                      </p>
                    )}
                    {h.publicReply && (
                      <p className="mt-1 text-slate-600 bg-blue-50/50 p-2 rounded border border-blue-100">
                        <span className="font-semibold text-blue-900">Requester message: </span>
                        {h.publicReply}
                      </p>
                    )}
                    <p className="mt-1.5 text-[10px] text-slate-400">{formatISTDateTime(h.createdAt)}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No updates yet.</p>
            )}
          </div>
        </div>
      )}
    </Shell>
  );
}

/* =========================================================================
   5. AUDIT LOG PAGE
   ========================================================================= */
export function AdminAuditPage() {
  const { data, error } = useRecord("audit");
  const [extra, setExtra] = useState<Data[]>([]);
  const [next, setNext] = useState<string | null | undefined>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  const cursor = next === undefined ? data?.next : next;

  return (
    <Shell title="Audit history" error={error || failure}>
      <p className="text-xs text-slate-500">
        Who changed what, when, and the recorded reason. Historical records may contain less detail.
      </p>

      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-3">
        {[...(data?.rows ?? []), ...extra].map((r) => (
          <details
            key={r.id}
            className="group rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 transition-colors"
          >
            <summary className="flex cursor-pointer items-center justify-between text-xs">
              <span className="font-bold text-slate-900">{readable(r.action)}</span>
              <span className="text-[11px] text-slate-500">
                {r.actorName} · {r.createdAt}
              </span>
            </summary>
            <div className="mt-3 pt-3 border-t border-slate-200/80">
              <Fields
                data={{
                  target: `${r.targetType ?? "record"}: ${r.targetId ?? r.id}`,
                  actorEmail: r.actorEmail,
                  reason: r.reason || "No reason recorded",
                  details: r.summary ?? r,
                }}
              />
            </div>
          </details>
        ))}

        {!data && !error && (
          <p role="status" className="text-center text-xs text-slate-500 py-6">
            Loading audit history...
          </p>
        )}
        {data && !data.rows.length && (
          <p className="text-center text-xs text-slate-500 py-6">No audit records yet.</p>
        )}
      </div>

      {cursor && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const result = await operation({ action: "audit", after: cursor });
                setExtra((old) => [...old, ...result.rows]);
                setNext(result.next);
              } catch (e) {
                setFailure((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50"
          >
            {busy ? "Loading..." : "Load more"}
          </button>
        </div>
      )}
    </Shell>
  );
}

/* =========================================================================
   6. PAYMENTS & REFUNDS (FinanceTable)
   ========================================================================= */
function FinanceTable({
  title,
  action,
  refund = false,
}: {
  title: string;
  action: "payments" | "refunds";
  refund?: boolean;
}) {
  const { data, error, refresh } = useRecord(action);
  const [searchParams, setSearchParams] = useSearchParams();
  const [filter, setFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(
    () => searchParams.get("status")?.toLowerCase() ?? "all",
  );
  const [selectedRow, setSelectedRow] = useState<Data | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    const paramStatus = searchParams.get("status")?.toLowerCase() ?? "all";
    setStatusFilter(paramStatus);
  }, [searchParams]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filter, statusFilter]);

  useEffect(() => {
    if (!selectedRow) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedRow(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedRow]);

  async function copyRef(key: string, value: unknown) {
    const text = String(value ?? "").trim();
    if (!text) return;
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 1500);
    } catch {
      // Clipboard unavailable in restricted WebViews.
    }
  }

  function applyStatusFilter(next: string) {
    setStatusFilter(next);
    const updated = new URLSearchParams(searchParams);
    if (next === "all") updated.delete("status");
    else updated.set("status", next);
    setSearchParams(updated, { replace: true });
  }

  const allRows = (data?.rows ?? []) as Data[];

  const rows = useMemo(() => {
    const allowedTokens =
      statusFilter !== "all" && statusFilter !== "attention"
        ? statusFilter
            .split(",")
            .map((token) => token.trim().toLowerCase())
            .filter(Boolean)
        : [];

    return allRows.filter((row) => {
      const normalizedStatus = String(refund ? row.status : row.paymentStatus ?? "").toLowerCase();
      const bookingState = String(row.bookingStatus ?? "").toLowerCase();
      const needsAttention =
        Boolean(row.requiresReconciliation) ||
        ["failed", "refund_pending", "submitting"].includes(normalizedStatus) ||
        (normalizedStatus === "pending" && bookingState === "expired") ||
        (normalizedStatus === "paid" && !row.razorpayPaymentId && !refund);

      if (statusFilter === "attention" && !needsAttention) return false;
      if (allowedTokens.length > 0 && !allowedTokens.includes(normalizedStatus)) return false;

      if (!filter.trim()) return true;
      return [
        row.id,
        row.bookingReference,
        row.bookingId,
        row.propertyName,
        row.propertyCity,
        row.unitName,
        row.ownerName,
        row.ownerEmail,
        row.ownerPhone,
        row.guestName,
        row.guestEmail,
        row.guestPhone,
        row.paymentStatus,
        row.bookingStatus,
        row.status,
        row.razorpayOrderId,
        row.razorpayPaymentId,
        row.refundId,
      ]
        .map((value) => String(value ?? ""))
        .join(" ")
        .toLowerCase()
        .includes(filter.trim().toLowerCase());
    });
  }, [allRows, filter, refund, statusFilter]);

  const summary = useMemo(() => {
    return rows.reduce(
      (acc, row) => {
        const amt = Number(row.amountRupees) || 0;
        const pStatus = String(refund ? row.status : row.paymentStatus ?? "").toLowerCase();
        const bStatus = String(row.bookingStatus ?? "").toLowerCase();
        acc.gross += amt;
        if (["paid", "captured", "processed"].includes(pStatus)) {
          acc.collected += amt;
          acc.commission += Number(row.commissionAmount) || 0;
          acc.hostNet +=
            typeof row.hostNetAmount === "number"
              ? row.hostNetAmount
              : Math.max(0, amt - (Number(row.commissionAmount) || 0));
        }
        if (
          row.requiresReconciliation ||
          ["failed", "refund_pending", "submitting"].includes(pStatus) ||
          (pStatus === "pending" && bStatus === "expired")
        ) {
          acc.attentionCount += 1;
        }
        return acc;
      },
      { gross: 0, collected: 0, commission: 0, hostNet: 0, attentionCount: 0 },
    );
  }, [rows, refund]);

  function downloadFinanceCsv() {
    if (!rows.length) return;
    const includeCommissionCols = summary.commission > 0;
    const headers = [
      "Transaction ID",
      "Created IST",
      "Booking Reference",
      "Booking ID",
      "Property",
      "Unit",
      "Check-in",
      "Check-out",
      "Host Name",
      "Host Email",
      "Guest Name",
      "Guest Email",
      "Guest Phone",
      "Gross Amount (INR)",
      ...(includeCommissionCols ? ["Commission %", "Platform Fee (INR)"] : []),
      "Host Net (INR)",
      refund ? "Refund Status" : "Payment Status",
      "Booking Status",
      "Razorpay Order ID",
      "Razorpay Payment ID",
      "Refund ID",
    ];
    const lines = rows.map((row) => [
      row.id,
      formatISTDateTime(row.createdAt),
      row.bookingReference,
      row.bookingId,
      row.propertyName ?? "",
      row.unitName ?? "",
      row.checkIn ?? "",
      row.checkOut ?? "",
      row.ownerName ?? "",
      row.ownerEmail ?? "",
      row.guestName ?? "",
      row.guestEmail ?? "",
      row.guestPhone ?? "",
      row.amountRupees ?? 0,
      ...(includeCommissionCols ? [row.commissionPercent ?? "", row.commissionAmount ?? ""] : []),
      row.hostNetAmount ?? "",
      refund ? row.status : row.paymentStatus,
      row.bookingStatus ?? "",
      row.razorpayOrderId ?? "",
      row.razorpayPaymentId ?? "",
      row.refundId ?? "",
    ]);
    const csv = [headers, ...lines]
      .map((line) => line.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    void exportTextFile({
      fileName: `stayco-${action}-${new Date().toISOString().slice(0, 10)}.csv`,
      content: csv,
      mimeType: "text/csv;charset=utf-8",
      title: `StayCo ${title} Export`,
    });
  }

  const columns = useMemo<ColumnDef<Data>[]>(
    () => [
      {
        id: "booking",
        header: "Booking & Property",
        sortable: true,
        sortKey: "bookingReference",
        cell: ({ row }) => {
          const stayDates = formatStayRange(row.checkIn, row.checkOut);
          return (
            <div className="min-w-[180px] space-y-0.5">
              <div className="flex items-center gap-1.5">
                {row.bookingId ? (
                  <Link
                    to={`/admin/bookings/${row.bookingId}`}
                    className="inline-flex items-center gap-1 font-bold text-[#1b2e4b] hover:underline"
                  >
                    <span>{row.bookingReference ?? row.bookingId}</span>
                    <ExternalLink className="h-3 w-3 text-slate-400" />
                  </Link>
                ) : (
                  <span className="font-bold text-slate-900">{row.bookingReference}</span>
                )}
              </div>
              {row.propertyId ? (
                <Link
                  to={`/admin/properties/${row.propertyId}`}
                  className="block text-xs font-semibold text-slate-800 hover:text-[#1b2e4b] hover:underline"
                >
                  {row.propertyName ?? "Property unavailable"}
                </Link>
              ) : row.propertyName ? (
                <p className="text-xs font-semibold text-slate-700">{row.propertyName}</p>
              ) : null}
              <p className="text-[11px] text-slate-500">
                {[row.unitName, stayDates, row.guests ? `${row.guests} guests` : null]
                  .filter(Boolean)
                  .join(" · ") || (
                  <span className="font-mono text-[10px] text-slate-400">{row.bookingId}</span>
                )}
              </p>
              <p className="text-[10px] text-slate-400">{formatISTDateTime(row.createdAt)}</p>
            </div>
          );
        },
      },
      {
        id: "guest",
        header: "Guest",
        sortable: true,
        sortKey: "guestName",
        cell: ({ row }) => (
          <div className="min-w-[180px] text-xs">
            {row.guestId ? (
              <Link
                to={`/admin/guests/${row.guestId}`}
                className="font-semibold text-slate-900 hover:text-[#1b2e4b] hover:underline"
              >
                {row.guestName ?? row.guestId}
              </Link>
            ) : (
              <span className="font-semibold text-slate-700">
                {row.guestName ?? "Not linked"}
              </span>
            )}
            {(row.guestEmail || row.guestPhone) && (
              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                {[row.guestEmail, row.guestPhone].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "amountRupees",
        header: "Amount & Split",
        sortable: true,
        cell: ({ row }) => (
          <div className="min-w-[145px] space-y-0.5">
            <p className="font-bold text-slate-900">{money(row.amountRupees)}</p>
            <p className="text-[10px] text-slate-400">{row.currency ?? "INR"}</p>
            {typeof row.hostNetAmount === "number" && !refund && (
              <p className="text-[11px] text-slate-600">
                Host net: <span className="font-semibold">{money(row.hostNetAmount)}</span>
                {typeof row.commissionPercent === "number" && row.commissionPercent > 0 && (
                  <span className="text-slate-400"> · {row.commissionPercent}% fee</span>
                )}
              </p>
            )}
            {row.settlementStatus === "paid" && (
              <span className="inline-flex rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                Payout settled
              </span>
            )}
          </div>
        ),
      },
      {
        id: "status",
        header: refund ? "Status" : "Payment status",
        sortable: true,
        sortKey: refund ? "status" : "paymentStatus",
        cell: ({ row }) => {
          const pStatus = String(refund ? row.status : row.paymentStatus ?? "").toLowerCase();
          const bStatus = String(row.bookingStatus ?? "").toLowerCase();
          const checkoutExpired = pStatus === "pending" && bStatus === "expired";
          return (
            <div className="min-w-[140px] space-y-1">
              <Badge value={refund ? row.status : row.paymentStatus} />
              <p className="text-[11px] text-slate-500">
                Booking: <span className="font-medium capitalize">{readable(row.bookingStatus)}</span>
              </p>
              {checkoutExpired && (
                <p className="text-[10px] font-medium text-amber-700">
                  Hold expired before payment capture
                </p>
              )}
              {row.requiresReconciliation && (
                <p className="text-[10px] font-semibold text-rose-700">Needs reconciliation</p>
              )}
            </div>
          );
        },
      },
      {
        id: "provider",
        header: refund ? "Provider reference" : "Gateway & Details",
        cell: ({ row }) => (
          <div className="min-w-[190px] space-y-1.5">
            <div className="font-mono text-[11px] text-slate-600 space-y-0.5">
              {refund ? (
                <p className="truncate max-w-[200px]" title={row.refundId ?? undefined}>
                  Refund: {row.refundId ?? "Not recorded"}
                </p>
              ) : (
                <>
                  <div className="flex items-center gap-1">
                    <span className="truncate max-w-[165px]" title={row.razorpayOrderId ?? undefined}>
                      Order: {row.razorpayOrderId ?? "Not recorded"}
                    </span>
                    {row.razorpayOrderId && (
                      <button
                        type="button"
                        onClick={() => void copyRef(`order-${row.id}`, row.razorpayOrderId)}
                        aria-label={`Copy Razorpay order ID for ${row.bookingReference}`}
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        {copiedKey === `order-${row.id}` ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="truncate max-w-[165px]" title={row.razorpayPaymentId ?? undefined}>
                      Pay: {row.razorpayPaymentId ?? "Not recorded"}
                    </span>
                    {row.razorpayPaymentId && (
                      <button
                        type="button"
                        onClick={() => void copyRef(`pay-${row.id}`, row.razorpayPaymentId)}
                        aria-label={`Copy Razorpay payment ID for ${row.bookingReference}`}
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        {copiedKey === `pay-${row.id}` ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedRow(row)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-[#1b2e4b] transition hover:bg-slate-100"
            >
              <Eye className="h-3 w-3" />
              <span>View breakdown</span>
            </button>
          </div>
        ),
      },
    ],
    [copiedKey, refund],
  );

  const statusChips = refund
    ? [
        { id: "all", label: "All" },
        { id: "pending", label: "Pending" },
        { id: "submitting", label: "Submitting" },
        { id: "processed", label: "Processed" },
      ]
    : [
        { id: "all", label: "All" },
        { id: "paid", label: "Paid" },
        { id: "pending,processing", label: "Pending" },
        { id: "failed", label: "Failed" },
        { id: "refund_pending", label: "Refund Pending" },
        { id: "refunded,partially_refunded", label: "Refunded" },
        { id: "attention", label: `Attention (${summary.attentionCount})` },
      ];

  return (
    <Shell title={title} error={error}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">
          {refund
            ? "Refund requests linked to booking, property, host, guest, and Razorpay refund references."
            : "Live gateway ledger showing booking, property, host owner, guest, payout split, and Razorpay IDs."}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={downloadFinanceCsv}
            disabled={!rows.length}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-slate-400" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() =>
              void printOrShareSummary({
                title: `StayCo Admin ${refund ? "Refunds" : "Payments"}`,
                text: `${refund ? "Refunds" : "Payments"} report (${rows.length} entries)`,
                url: `${getPublicSiteOrigin()}/admin/${refund ? "refunds" : "payments"}`,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5 text-slate-400" />
            <span>Print {refund ? "refunds" : "payments"}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      {!refund && data && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Collected (Paid)
            </span>
            <p className="mt-1 text-2xl font-bold text-slate-900">{money(summary.collected)}</p>
            <p className="text-xs text-slate-500">Across {rows.length} matching records</p>
          </div>
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Host Net Share
            </span>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{money(summary.hostNet)}</p>
            <p className="text-xs text-slate-500">Estimated net payable to hosts</p>
          </div>
          {(summary.commission > 0) && (
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Platform Commission
              </span>
              <p className="mt-1 text-2xl font-bold text-[#1b2e4b]">{money(summary.commission)}</p>
              <p className="text-xs text-slate-500">Total ledger volume: {money(summary.gross)}</p>
            </div>
          )}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Needs Attention
            </span>
            <p className="mt-1 text-2xl font-bold text-amber-700">{summary.attentionCount}</p>
            <p className="text-xs text-slate-500">Failed, expired-pending, or refund queued</p>
          </div>
        </div>
      )}

      {/* Refund status KPI grid */}
      {refund && data?.counts && (
        <div className="grid gap-3 sm:grid-cols-3">
          {Object.entries(data.counts).map(([status, count]) => (
            <div
              key={status}
              className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
            >
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {readable(status)}
              </span>
              <p className="mt-1 text-2xl font-bold text-slate-900">{String(count)}</p>
              <p className="text-xs text-slate-500">Refund records</p>
            </div>
          ))}
        </div>
      )}

      {/* Search + Status Filter Chips */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            role="textbox"
            aria-label={`Filter loaded ${refund ? "refunds" : "payments"}`}
            placeholder={`Search ${refund ? "refunds" : "payments"} by property, host, guest, booking or Razorpay ID`}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-4 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#1b2e4b] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {statusChips.map((chip) => {
            const active = statusFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => applyStatusFilter(chip.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? "bg-[#1b2e4b] text-white shadow-xs"
                    : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <ReusableTable
          columns={columns}
          data={rows}
          getRowKey={(row) => row.id}
          isLoading={!data && !error}
          skeletonRows={5}
          emptyMessage="No records found."
          className="border-0 shadow-none rounded-none"
          paginationMode="client"
          pagination={{
            currentPage,
            pageSize,
            totalRecords: rows.length,
            onPageChange: setCurrentPage,
            onPageSizeChange: (size) => {
              setPageSize(size);
              setCurrentPage(1);
            },
            showPageSizeSelector: rows.length > 5,
            pageSizeOptions: [5, 10, 20, 50],
          }}
        />
      </div>

      {/* Detailed Breakdown Modal */}
      {selectedRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="finance-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    {refund ? "Refund Record" : "Payment Ledger Entry"}
                  </span>
                  <Badge value={refund ? selectedRow.status : selectedRow.paymentStatus} />
                </div>
                <h2 id="finance-detail-title" className="mt-1.5 text-lg font-bold text-slate-900">
                  {money(selectedRow.amountRupees)} · Booking {selectedRow.bookingReference}
                </h2>
                <p className="text-xs text-slate-500">
                  Recorded {formatISTDateTime(selectedRow.createdAt)} · ID{" "}
                  <span className="font-mono text-slate-600">{selectedRow.id}</span>
                </p>
              </div>
              <button
                type="button"
                aria-label="Close transaction details"
                onClick={() => setSelectedRow(null)}
                className="rounded-xl border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {(selectedRow.requiresReconciliation ||
                selectedRow.lastError ||
                (String(selectedRow.paymentStatus ?? "").toLowerCase() === "pending" &&
                  String(selectedRow.bookingStatus ?? "").toLowerCase() === "expired")) && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <p className="font-bold">Reconciliation & Status Context</p>
                  <p className="mt-1 leading-relaxed">
                    {selectedRow.lastError
                      ? selectedRow.lastError
                      : String(selectedRow.paymentStatus ?? "").toLowerCase() === "pending" &&
                          String(selectedRow.bookingStatus ?? "").toLowerCase() === "expired"
                        ? "Razorpay order was created when checkout opened, but the 15-minute hold expired without a captured payment."
                        : "Flagged for manual reconciliation check against Razorpay dashboard."}
                  </p>
                </div>
              )}

              {/* Property & Booking Overview */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <Building2 className="h-3.5 w-3.5" />
                    <span>Property & Stay</span>
                  </div>
                  {selectedRow.bookingId && (
                    <Link
                      to={`/admin/bookings/${selectedRow.bookingId}`}
                      onClick={() => setSelectedRow(null)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] hover:underline"
                    >
                      <span>Open full booking</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>
                <div className="mt-2.5 grid gap-2 text-xs sm:grid-cols-2">
                  <div>
                    <p className="text-slate-500">Property</p>
                    {selectedRow.propertyId ? (
                      <Link
                        to={`/admin/properties/${selectedRow.propertyId}`}
                        onClick={() => setSelectedRow(null)}
                        className="font-bold text-[#1b2e4b] hover:underline"
                      >
                        {selectedRow.propertyName ?? "Property unavailable"}
                      </Link>
                    ) : (
                      <p className="font-bold text-slate-900">
                        {selectedRow.propertyName ?? "Property unavailable"}
                      </p>
                    )}
                    {selectedRow.propertyCity && (
                      <p className="text-[11px] text-slate-500">{selectedRow.propertyCity}</p>
                    )}
                  </div>
                  <div>
                    <p className="text-slate-500">Stay & Room/Unit</p>
                    <p className="font-semibold text-slate-900">
                      {formatStayRange(selectedRow.checkIn, selectedRow.checkOut) ?? "Not recorded"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {[
                        selectedRow.unitName,
                        selectedRow.guests ? `${selectedRow.guests} guests` : null,
                        `Booking status: ${readable(selectedRow.bookingStatus)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </div>
              </div>

              {/* Host & Guest Cards */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-500">
                    <User className="h-3.5 w-3.5" />
                    <span>Property Host</span>
                  </div>
                  {selectedRow.ownerId ? (
                    <Link
                      to={`/admin/owners/${selectedRow.ownerId}`}
                      onClick={() => setSelectedRow(null)}
                      className="block pt-1 text-sm font-bold text-[#1b2e4b] hover:underline"
                    >
                      {selectedRow.ownerName ?? selectedRow.ownerId}
                    </Link>
                  ) : (
                    <p className="pt-1 text-sm font-bold text-slate-900">
                      {selectedRow.ownerName ?? "Not linked"}
                    </p>
                  )}
                  <p className="text-slate-600">{selectedRow.ownerEmail ?? "No email"}</p>
                  <p className="text-slate-600">{selectedRow.ownerPhone ?? "No phone"}</p>
                  <p className="pt-1 text-[11px] text-slate-500">
                    Payout status:{" "}
                    <span className="font-semibold capitalize text-slate-800">
                      {selectedRow.settlementStatus === "paid" ? "Settled" : "Not settled"}
                    </span>
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-slate-500">
                    <User className="h-3.5 w-3.5" />
                    <span>Guest</span>
                  </div>
                  {selectedRow.guestId ? (
                    <Link
                      to={`/admin/guests/${selectedRow.guestId}`}
                      onClick={() => setSelectedRow(null)}
                      className="block pt-1 text-sm font-bold text-[#1b2e4b] hover:underline"
                    >
                      {selectedRow.guestName ?? selectedRow.guestId}
                    </Link>
                  ) : (
                    <p className="pt-1 text-sm font-bold text-slate-900">
                      {selectedRow.guestName ?? "Not linked"}
                    </p>
                  )}
                  <p className="text-slate-600">{selectedRow.guestEmail ?? "No email"}</p>
                  <p className="text-slate-600">{selectedRow.guestPhone ?? "No phone"}</p>
                </div>
              </div>

              {/* Financial Split Breakdown */}
              <div className="rounded-xl border border-slate-200 p-4 text-xs">
                <p className="font-bold uppercase tracking-wider text-slate-500">
                  Amount &amp; Payout Split
                </p>
                <dl className="mt-2.5 grid gap-2 sm:grid-cols-2">
                  {selectedRow.quoteBreakdown?.baseSubtotal > 0 && (
                    <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                      <dt className="text-slate-500">Base stay fare</dt>
                      <dd className="font-semibold text-slate-900">
                        {money(selectedRow.quoteBreakdown.baseSubtotal)}
                      </dd>
                    </div>
                  )}
                  {selectedRow.quoteBreakdown?.addOnsTotal > 0 && (
                    <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                      <dt className="text-slate-500">Stay add-ons</dt>
                      <dd className="font-semibold text-slate-900">
                        {money(selectedRow.quoteBreakdown.addOnsTotal)}
                      </dd>
                    </div>
                  )}
                  {selectedRow.quoteBreakdown?.taxes > 0 && (
                    <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                      <dt className="text-slate-500">Taxes (GST)</dt>
                      <dd className="font-semibold text-slate-900">
                        {money(selectedRow.quoteBreakdown.taxes)}
                      </dd>
                    </div>
                  )}
                  {selectedRow.quoteBreakdown?.serviceFee > 0 && (
                    <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                      <dt className="text-slate-500">Service fee</dt>
                      <dd className="font-semibold text-slate-900">
                        {money(selectedRow.quoteBreakdown.serviceFee)}
                      </dd>
                    </div>
                  )}
                  {selectedRow.quoteBreakdown?.discountAmount > 0 && (
                    <div className="flex justify-between rounded-lg bg-emerald-50 px-3 py-2">
                      <dt className="text-emerald-700">Coupon discount</dt>
                      <dd className="font-semibold text-emerald-700">
                        -{money(selectedRow.quoteBreakdown.discountAmount)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between rounded-lg bg-slate-100 px-3 py-2 font-bold">
                    <dt className="text-slate-700">Gross transaction</dt>
                    <dd className="text-slate-900">{money(selectedRow.amountRupees)}</dd>
                  </div>
                  {typeof selectedRow.commissionAmount === "number" && selectedRow.commissionAmount > 0 && (
                    <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                      <dt className="text-slate-500">
                        Platform commission ({selectedRow.commissionPercent ?? 0}%)
                      </dt>
                      <dd className="font-semibold text-slate-900">
                        {money(selectedRow.commissionAmount)}
                      </dd>
                    </div>
                  )}
                  {typeof selectedRow.hostNetAmount === "number" && (
                    <div className="flex justify-between rounded-lg bg-emerald-50 px-3 py-2 font-bold">
                      <dt className="text-emerald-800">Estimated host net</dt>
                      <dd className="text-emerald-800">{money(selectedRow.hostNetAmount)}</dd>
                    </div>
                  )}
                </dl>
              </div>

              {/* Gateway References */}
              <div className="rounded-xl border border-slate-200 p-4 text-xs">
                <p className="font-bold uppercase tracking-wider text-slate-500">
                  Razorpay & Verification Trail
                </p>
                <div className="mt-2 grid gap-2 font-mono text-[11px] sm:grid-cols-2">
                  <div>
                    <span className="font-sans text-slate-500">Order ID: </span>
                    <span className="text-slate-900">
                      {selectedRow.razorpayOrderId ?? "Not recorded"}
                    </span>
                  </div>
                  <div>
                    <span className="font-sans text-slate-500">Payment ID: </span>
                    <span className="text-slate-900">
                      {selectedRow.razorpayPaymentId ?? "Not recorded"}
                    </span>
                  </div>
                  {selectedRow.refundId && (
                    <div>
                      <span className="font-sans text-slate-500">Refund ID: </span>
                      <span className="text-slate-900">{selectedRow.refundId}</span>
                    </div>
                  )}
                  {selectedRow.verifiedBy && (
                    <div>
                      <span className="font-sans text-slate-500">Verified via: </span>
                      <span className="font-sans font-semibold text-slate-800">
                        {readable(selectedRow.verifiedBy)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}

export function AdminPaymentsPage() {
  return <FinanceTable title="Payments" action="payments" />;
}

export function AdminRefundsPage() {
  return <FinanceTable title="Refunds" action="refunds" refund />;
}

/* =========================================================================
   7. PAYOUTS PAGE
   ========================================================================= */
export function AdminPayoutsPage() {
  const { data, error, refresh } = useRecord("payouts");
  const rows = (data?.rows ?? []) as Data[];
  const [settling, setSettling] = useState<Data | null>(null);
  const [settlementReference, setSettlementReference] = useState("");
  const [settlementAmount, setSettlementAmount] = useState("");
  const [settlementNote, setSettlementNote] = useState("");
  const [settlementError, setSettlementError] = useState("");
  const [settlementBusy, setSettlementBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [drillFilter, setDrillFilter] = useState<string>("all");
  const [drillSearch, setDrillSearch] = useState("");
  const [drillPage, setDrillPage] = useState(1);
  const [drillPageSize, setDrillPageSize] = useState(5);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [activeLedgerProperty, setActiveLedgerProperty] = useState<string | null>(null);

  function computeRowFinancials(row: Data) {
    const gross = Number(row.gross) || 0;
    const commission = Number(row.commission) || 0;
    const checkInDate = row.checkIn ? new Date(`${String(row.checkIn)}T00:00:00`) : null;
    const checkOutDate = row.checkOut ? new Date(`${String(row.checkOut)}T00:00:00`) : null;
    const nights =
      checkInDate &&
      checkOutDate &&
      !Number.isNaN(checkInDate.getTime()) &&
      !Number.isNaN(checkOutDate.getTime())
        ? Math.max(1, Math.round((checkOutDate.getTime() - checkInDate.getTime()) / 86400000))
        : 1;
    const perNight = gross / nights;
    const gstRate =
      Number(row.gstPercent) > 0
        ? Number(row.gstPercent)
        : perNight > 7500
          ? 18
          : gross > 0
            ? 5
            : 0;
    const recordedGstOut = Number(row.gstOut) || Number(row.gstAmount) || 0;
    const gstOut =
      recordedGstOut > 0
        ? recordedGstOut
        : gross > 0 && gstRate > 0
          ? Math.round((gross * (gstRate / (100 + gstRate))) * 100) / 100
          : 0;
    const recordedGstIn = Number(row.gstIn) || 0;
    const gstIn =
      recordedGstIn > 0
        ? recordedGstIn
        : commission > 0
          ? Math.round(commission * 0.18 * 100) / 100
          : 0;
    const gstNet =
      Number(row.gstNet) !== 0 && Number.isFinite(Number(row.gstNet))
        ? Number(row.gstNet)
        : Math.round((gstOut - gstIn) * 100) / 100;
    const net = Math.max(0, Math.round((gross - gstOut - commission) * 100) / 100);
    return { gross, commission, net, gstOut, gstIn, gstNet, gstRate, nights };
  }

  const filteredRows = rows.filter((row) => {
    if (fromDate && String(row.checkOut) < fromDate) return false;
    if (toDate && String(row.checkIn) > toDate) return false;
    if (statusFilter === "settled" && row.settlementStatus !== "paid") return false;
    if (statusFilter !== "all" && statusFilter !== "settled" && row.payoutStatus !== statusFilter)
      return false;
    if (searchQuery.trim()) {
      const haystack = [
        row.reference,
        row.id,
        row.propertyName,
        row.propertyCity,
        row.unitName,
        row.ownerName,
        row.ownerEmail,
        row.ownerPhone,
        row.ownerId,
        row.guestName,
        row.guestEmail,
        row.guestPhone,
        row.settlementReference,
      ]
        .map((v) => String(v ?? ""))
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(searchQuery.trim().toLowerCase())) return false;
    }
    return true;
  });

  function openPropertyLedger(propertyKey: string) {
    setDrillFilter("all");
    setDrillSearch("");
    setDrillPage(1);
    setSettling(null);
    setActiveLedgerProperty(propertyKey);
  }

  function beginSettlement(row: Data) {
    setSettling(row);
    setSettlementReference("");
    setSettlementAmount(String(computeRowFinancials(row).net));
    setSettlementNote("");
    setSettlementError("");
  }

  async function confirmSettlement() {
    if (!settling) return;
    const amount = Number(settlementAmount);
    if (!Number.isFinite(amount) || amount < 0) {
      setSettlementError("Enter a valid payout amount.");
      return;
    }
    if (!settlementReference.trim()) {
      setSettlementError("Enter the bank transfer reference.");
      return;
    }
    setSettlementBusy(true);
    setSettlementError("");
    try {
      await operation({
        action: "payout_settle",
        id: settling.id,
        payoutAmount: amount,
        settlementReference: settlementReference.trim(),
        note: settlementNote.trim(),
      });
      setSettling(null);
      await refresh();
    } catch (err) {
      setSettlementError(err instanceof Error ? err.message : "Unable to record payout.");
    } finally {
      setSettlementBusy(false);
    }
  }

  const grouped = Array.from(
    filteredRows.reduce<Map<string, Data[]>>((groups, row) => {
      const key = String(row.propertyName ?? "Property unavailable");
      const group = groups.get(key) ?? [];
      group.push(row);
      groups.set(key, group);
      return groups;
    }, new Map<string, Data[]>()),
  );

  const visibleTotalsPaise = filteredRows.reduce(
    (result, row) => {
      const toP = (v: unknown) => {
        const n = Number(v);
        return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
      };
      const fin = computeRowFinancials(row);
      const isPaidPayment =
        row.paymentStatus === "paid" ||
        row.paymentStatus === "captured" ||
        row.paymentStatus === "paid_to_stayco";
      const isRefunded =
        row.paymentStatus === "refunded" || row.paymentStatus === "partially_refunded";

      if (isPaidPayment) {
        result.totalGuestPayments += toP(fin.gross);
        result.totalHostEarnings += toP(fin.net);
        result.commission += toP(fin.commission);
        result.gstOut += toP(fin.gstOut);
        result.gstIn += toP(fin.gstIn);
        result.gstNet += Math.round(fin.gstNet * 100);
      }
      if (row.settlementStatus === "paid") {
        result.paidToHosts += toP(row.settledAmount ?? fin.net);
      } else if (row.settlementStatus === "processing") {
        result.processing += toP(fin.net);
      } else if (row.settlementStatus === "failed") {
        result.failed += toP(fin.net);
      } else if (row.payoutStatus === "eligible") {
        result.gross += toP(fin.gross);
        result.net += toP(fin.net);
      } else if (isPaidPayment) {
        result.held += toP(fin.net);
      }
      if (isRefunded) {
        result.refunded += toP(row.refundAmount ?? fin.gross);
      }
      return result;
    },
    {
      gross: 0,
      commission: 0,
      net: 0,
      gstOut: 0,
      gstIn: 0,
      gstNet: 0,
      totalGuestPayments: 0,
      totalHostEarnings: 0,
      held: 0,
      processing: 0,
      paidToHosts: 0,
      failed: 0,
      refunded: 0,
    },
  );
  const visibleTotals = {
    gross: visibleTotalsPaise.gross / 100,
    commission: visibleTotalsPaise.commission / 100,
    net: visibleTotalsPaise.net / 100,
    gstOut: visibleTotalsPaise.gstOut / 100,
    gstIn: visibleTotalsPaise.gstIn / 100,
    gstNet: visibleTotalsPaise.gstNet / 100,
    totalGuestPayments: visibleTotalsPaise.totalGuestPayments / 100,
    totalHostEarnings: visibleTotalsPaise.totalHostEarnings / 100,
    held: visibleTotalsPaise.held / 100,
    processing: visibleTotalsPaise.processing / 100,
    paidToHosts: visibleTotalsPaise.paidToHosts / 100,
    failed: visibleTotalsPaise.failed / 100,
    refunded: visibleTotalsPaise.refunded / 100,
  };

  const showCommission =
    (data?.defaultCommissionPercent ?? 0) > 0 || visibleTotals.commission > 0;

  function downloadReport() {
    if (!filteredRows.length) return;
    const fields = [
      "Booking Reference",
      "Booking ID",
      "Property",
      "Unit",
      "Host Name",
      "Host Email",
      "Guest Name",
      "Guest Email",
      "Check-in",
      "Check-out",
      "Gross",
      ...(showCommission ? ["Commission %", "Commission"] : []),
      "Owner Net",
      "Payout Status",
      "Payment Status",
      "Settlement Status",
      "UTR Reference",
    ];
    const values = filteredRows.map((row) => [
      row.reference,
      row.id,
      row.propertyName,
      row.unitName ?? "",
      row.ownerName ?? row.ownerId ?? "",
      row.ownerEmail ?? "",
      row.guestName ?? "",
      row.guestEmail ?? "",
      row.checkIn,
      row.checkOut,
      row.gross,
      ...(showCommission ? [row.commissionPercent ?? "", row.commission] : []),
      row.net,
      row.payoutStatus,
      row.paymentStatus,
      row.settlementStatus ?? "unpaid",
      row.settlementReference ?? "",
    ]);
    const csv = [fields, ...values]
      .map((line) => line.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    void exportTextFile({
      fileName: `stayco-payout-report-${new Date().toISOString().slice(0, 10)}.csv`,
      content: csv,
      mimeType: "text/csv;charset=utf-8",
      title: "StayCo Payout Report CSV",
    });
  }

  return (
    <Shell title="Payouts" error={error}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">
          Preview owner earnings after payment collection, checkout, and refund holds. Click any property or booking count to inspect individual stays.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={downloadReport}
            disabled={!filteredRows.length}
            title={!filteredRows.length ? "No transactions to export" : undefined}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50 active:scale-95"
          >
            <Download className="h-3.5 w-3.5 text-slate-400" />
            <span>Download report</span>
          </button>
        </div>
      </div>

      {/* Search, Status Pills & Date Filter Toolbar */}
      <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Filter payouts by property, host, guest or booking"
              placeholder="Search property, host, guest or booking ref"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-9 pr-3 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#1b2e4b] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <span>Stay date from</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <span>Stay date to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs"
              />
            </label>
            {(fromDate || toDate || searchQuery || statusFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                  setSearchQuery("");
                  setStatusFilter("all");
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: "All" },
            { id: "eligible", label: "Eligible" },
            { id: "settled", label: "Settled" },
            { id: "upcoming", label: "Upcoming" },
            { id: "held", label: "Held / Cancelled" },
            { id: "not_collected", label: "Not collected" },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                statusFilter === pill.id
                  ? "bg-[#1b2e4b] text-white shadow-xs"
                  : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {!data ? (
        !error && <p role="status" className="text-xs text-slate-500">Calculating payout preview...</p>
      ) : (
        <div className="space-y-6">
          {/* Summary KPIs */}
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Total Guest Payments
              </span>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {money(visibleTotals.totalGuestPayments)}
              </p>
              <p className="text-xs text-slate-500">Captured payments received by StayCo</p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                Held Amount
              </span>
              <p className="mt-1 text-2xl font-bold text-slate-900">{money(visibleTotals.held)}</p>
              <p className="text-xs text-amber-800">Paid stays awaiting checkout / EOD</p>
            </div>

            <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-800">
                Available for Payout
              </span>
              <p className="mt-1 text-2xl font-bold text-slate-900">{money(visibleTotals.net)}</p>
              <p className="text-xs text-blue-800">
                {filteredRows.filter((r) => r.payoutStatus === "eligible" && r.settlementStatus !== "paid").length}{" "}
                eligible stays awaiting UTR
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                Paid to Hosts
              </span>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {money(visibleTotals.paidToHosts)}
              </p>
              <p className="text-xs text-emerald-700">Settled with verified UTR</p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Host Earnings Payable
              </span>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {money(visibleTotals.totalHostEarnings)}
              </p>
              <p className="text-xs text-slate-500">
                StayCo revenue: {money(visibleTotals.commission)} ({data.defaultCommissionPercent ?? 0}%)
              </p>
            </div>

            <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-800">
                Refunds & Failed Payouts
              </span>
              <p className="mt-1 text-xl font-bold text-rose-900">
                {money(visibleTotals.refunded + visibleTotals.failed)}
              </p>
              <p className="text-xs text-rose-700">
                Refunds: {money(visibleTotals.refunded)} · Failed: {money(visibleTotals.failed)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                GST-out / GST-in
              </span>
              <p className="mt-1 text-xl font-bold text-slate-900">{money(visibleTotals.gstOut)}</p>
              <p className="text-xs text-slate-500">Input credit: {money(visibleTotals.gstIn)}</p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Net GST Position
              </span>
              <p className="mt-1 text-xl font-bold text-slate-900">{money(visibleTotals.gstNet)}</p>
              <p className="text-xs text-slate-500">GST-out minus GST-in</p>
            </div>
          </div>

          {/* Grouped Properties Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
            {data.note && (
              <p className="border-b border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-600">
                {data.note}
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50/80 font-semibold uppercase tracking-wider text-slate-600">
                  <tr>
                    {[
                      "Property & Host",
                      "Bookings",
                      "Unpaid",
                      ...(showCommission ? ["Commission"] : []),
                      "Owner net",
                      "Payout status",
                      "Settlement",
                    ].map((label) => (
                      <th key={label} className="px-4 py-3.5">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {grouped.map(([propertyName, propertyRows]) => {
                    const propertyTotals = propertyRows.reduce<{
                      unpaid: number;
                      commission: number;
                      net: number;
                    }>(
                      (result, row) => {
                        if (row.payoutStatus === "eligible" && row.settlementStatus !== "paid") {
                          result.unpaid += Number(row.net) || 0;
                        }
                        result.commission += Number(row.commission) || 0;
                        result.net += Number(row.net) || 0;
                        return result;
                      },
                      { unpaid: 0, commission: 0, net: 0 },
                    );

                    const propertyKey = propertyName;
                    const firstRow = propertyRows[0] ?? {};
                    const eligibleCount = propertyRows.filter(
                      (r) => r.payoutStatus === "eligible",
                    ).length;
                    const unpaidEligibleCount = propertyRows.filter(
                      (r) => r.payoutStatus === "eligible" && r.settlementStatus !== "paid",
                    ).length;
                    const settledCount = propertyRows.filter(
                      (r) => r.settlementStatus === "paid",
                    ).length;
                    const hasPayoutableRows = propertyRows.some(
                      (row) => row.payoutStatus === "eligible" || row.settlementStatus === "paid",
                    );
                    const propertyPayoutStatus =
                      propertyTotals.unpaid === 0 && hasPayoutableRows
                        ? "paid"
                        : eligibleCount > 0
                          ? "eligible"
                          : firstRow.payoutStatus;
                    const propertySettlementStatus =
                      propertyTotals.unpaid === 0 && hasPayoutableRows
                        ? "paid"
                        : propertyRows.every((row) => row.settlementStatus === "paid")
                          ? "paid"
                          : propertyRows.some((row) => row.settlementStatus === "paid")
                            ? "partial"
                            : "unpaid";

                    return (
                      <tr key={propertyKey} className="transition-colors hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => openPropertyLedger(propertyKey)}
                            className="inline-flex items-center gap-1.5 font-bold text-[#1b2e4b] hover:underline text-left"
                          >
                            <span>{propertyName}</span>
                          </button>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                            <span>Host:</span>
                            {firstRow.ownerId && firstRow.ownerId !== "Not recorded" ? (
                              <Link
                                to={`/admin/owners/${firstRow.ownerId}`}
                                className="font-semibold text-slate-700 hover:text-[#1b2e4b] hover:underline"
                              >
                                {firstRow.ownerName ?? firstRow.ownerId}
                              </Link>
                            ) : (
                              <span>{firstRow.ownerName ?? "Owner not recorded"}</span>
                            )}
                            {firstRow.ownerPhone && (
                              <span className="text-slate-400">· {firstRow.ownerPhone}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => openPropertyLedger(propertyKey)}
                            aria-label={`View ${propertyRows.length} booking details for ${propertyName}`}
                            title="View Booking Ledger"
                            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-slate-800 transition hover:border-[#1b2e4b]/40 hover:bg-[#1b2e4b] hover:text-white group"
                          >
                            <Eye className="h-4 w-4 shrink-0 text-[#1b2e4b] group-hover:text-white" />
                            <span className="flex flex-col">
                              <span className="font-bold leading-tight">
                                {propertyRows.length} bookings
                              </span>
                              <span className="text-[10px] text-slate-500 group-hover:text-slate-200">
                                {eligibleCount} eligible · View
                              </span>
                            </span>
                          </button>
                        </td>
                        <td className="px-4 py-3.5 font-bold text-slate-900">
                          {money(propertyTotals.unpaid)}
                          {unpaidEligibleCount > 0 && (
                            <p className="text-[10px] font-normal text-slate-500">
                              {unpaidEligibleCount} awaiting UTR
                            </p>
                          )}
                        </td>
                        {showCommission && (
                          <td className="px-4 py-3.5">{money(propertyTotals.commission)}</td>
                        )}
                        <td className="px-4 py-3.5 font-bold text-slate-900">
                          {money(propertyTotals.net)}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge value={propertyPayoutStatus} />
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge value={propertySettlementStatus} />
                          {settledCount > 0 && (
                            <p className="mt-0.5 text-[10px] text-slate-500">
                              {settledCount}/{propertyRows.length} settled
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!filteredRows.length && (
              <p className="p-8 text-center text-xs text-slate-500">
                No booking records match the selected dates.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Property Booking Ledger Modal */}
      {activeLedgerProperty && (() => {
        const activeGroup = grouped.find(([name]) => name === activeLedgerProperty);
        const modalPropertyRows = activeGroup ? activeGroup[1] : [];
        const modalFirstRow = modalPropertyRows[0] ?? {};
        const modalUnpaidEligibleCount = modalPropertyRows.filter(
          (r) => r.payoutStatus === "eligible" && r.settlementStatus !== "paid",
        ).length;
        const modalSettledCount = modalPropertyRows.filter(
          (r) => r.settlementStatus === "paid",
        ).length;

        const filteredModalRows = modalPropertyRows.filter((row) => {
          if (drillFilter === "eligible_unpaid") {
            if (!(row.payoutStatus === "eligible" && row.settlementStatus !== "paid")) return false;
          } else if (drillFilter === "settled") {
            if (row.settlementStatus !== "paid") return false;
          } else if (drillFilter !== "all" && row.payoutStatus !== drillFilter) {
            return false;
          }
          if (drillSearch.trim()) {
            const q = drillSearch.trim().toLowerCase();
            const haystack = [
              row.reference,
              row.id,
              row.unitName,
              row.guestName,
              row.guestPhone,
              row.guestEmail,
              row.checkIn,
              row.checkOut,
              row.bookingStatus,
              row.paymentStatus,
              row.payoutStatus,
              row.settlementReference,
            ]
              .map((v) => String(v ?? ""))
              .join(" ")
              .toLowerCase();
            if (!haystack.includes(q)) return false;
          }
          return true;
        });

        const modalDynamicTotals = filteredModalRows.reduce(
          (acc, row) => {
            const fin = computeRowFinancials(row);
            acc.gross += fin.gross;
            acc.commission += fin.commission;
            acc.net += fin.net;
            acc.gstOut += fin.gstOut;
            acc.gstIn += fin.gstIn;
            acc.gstNet += fin.gstNet;
            if (row.payoutStatus === "eligible" && row.settlementStatus !== "paid") {
              acc.unpaid += fin.net;
            }
            return acc;
          },
          { gross: 0, commission: 0, net: 0, gstOut: 0, gstIn: 0, gstNet: 0, unpaid: 0 },
        );

        const totalPages = Math.max(1, Math.ceil(filteredModalRows.length / drillPageSize));
        const safePage = Math.min(drillPage, totalPages);
        const startIdx = (safePage - 1) * drillPageSize;
        const paginatedModalRows = filteredModalRows.slice(startIdx, startIdx + drillPageSize);

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${activeLedgerProperty} Booking Ledger`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-6 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setActiveLedgerProperty(null);
                setSettling(null);
              }
            }}
          >
            <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
              {/* Modal Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      {activeLedgerProperty} — Booking Ledger
                    </h2>
                    <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {filteredModalRows.length} of {modalPropertyRows.length} bookings
                    </span>
                    {modalFirstRow.propertyId && (
                      <Link
                        to={`/admin/properties/${modalFirstRow.propertyId}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] hover:underline"
                      >
                        <span>Open property</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Host: {modalFirstRow.ownerName ?? modalFirstRow.ownerId ?? "Owner not recorded"}
                    {modalFirstRow.ownerPhone ? ` · ${modalFirstRow.ownerPhone}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveLedgerProperty(null);
                    setSettling(null);
                  }}
                  aria-label="Close booking ledger modal"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Dynamic Financial & GST Summary */}
              <div className="grid grid-cols-2 gap-2.5 border-b border-slate-200 bg-white px-5 py-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Gross Total
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {money(modalDynamicTotals.gross)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    GST Out
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {money(modalDynamicTotals.gstOut)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    GST In
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {money(modalDynamicTotals.gstIn)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Net GST
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {money(modalDynamicTotals.gstNet)}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                    Owner Net
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-700">
                    {money(modalDynamicTotals.net)}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-800">
                    Unpaid Eligible
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-amber-900">
                    {money(modalDynamicTotals.unpaid)}
                  </p>
                </div>
              </div>

              {/* Modal Search & Status Filters */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3">
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={drillSearch}
                    onChange={(e) => {
                      setDrillSearch(e.target.value);
                      setDrillPage(1);
                    }}
                    placeholder="Search ref, guest, unit, phone, dates..."
                    aria-label="Search bookings in ledger"
                    className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1b2e4b] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: "all", label: `All (${modalPropertyRows.length})` },
                    {
                      id: "eligible_unpaid",
                      label: `Ready to pay (${modalUnpaidEligibleCount})`,
                    },
                    { id: "settled", label: `Settled (${modalSettledCount})` },
                    { id: "upcoming", label: "Upcoming" },
                    { id: "held", label: "Held" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setDrillFilter(tab.id);
                        setDrillPage(1);
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                        drillFilter === tab.id
                          ? "bg-[#1b2e4b] text-white"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={!filteredModalRows.length}
                    onClick={() => {
                      const csvHeader = [
                        "Booking Ref",
                        "Unit",
                        "Guest",
                        "Check-In",
                        "Check-Out",
                        "Gross (INR)",
                        "GST In (INR)",
                        "GST Out (INR)",
                        "Net GST (INR)",
                        "Owner Net (INR)",
                        "Booking Status",
                        "Payment Status",
                        "Payout Status",
                        "UTR Reference",
                      ];
                      const csvRows = filteredModalRows.map((row) => {
                        const fin = computeRowFinancials(row);
                        return [
                          row.reference,
                          row.unitName ?? "",
                          row.guestName ?? "",
                          row.checkIn,
                          row.checkOut,
                          fin.gross,
                          fin.gstIn,
                          fin.gstOut,
                          fin.gstNet,
                          fin.net,
                          row.bookingStatus ?? "",
                          row.paymentStatus ?? "",
                          row.settlementStatus === "paid" ? "paid" : row.payoutStatus ?? "",
                          row.settlementReference ?? "",
                        ];
                      });
                      const csv = [csvHeader, ...csvRows]
                        .map((line) =>
                          line.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","),
                        )
                        .join("\r\n");
                      void exportTextFile({
                        fileName: `stayco-ledger-${String(activeLedgerProperty).replace(/[^a-zA-Z0-9_-]/g, "-")}.csv`,
                        content: csv,
                        mimeType: "text/csv;charset=utf-8",
                        title: `${activeLedgerProperty} Booking Ledger CSV`,
                      });
                    }}
                    className="ml-1 inline-flex items-center gap-1 rounded-xl bg-[#1b2e4b] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#243d64] disabled:opacity-40"
                  >
                    <Download className="h-3 w-3" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {/* Scrollable Table Body */}
              <div className="flex-1 overflow-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Booking & Unit</th>
                      <th className="px-4 py-2.5">Guest</th>
                      <th className="px-4 py-2.5">Stay Dates</th>
                      <th className="px-4 py-2.5">Gross & Fee</th>
                      <th className="px-4 py-2.5">GST (Dynamic)</th>
                      <th className="px-4 py-2.5">Owner net</th>
                      <th className="px-4 py-2.5">Status & Settlement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedModalRows.map((row) => {
                      const fin = computeRowFinancials(row);
                      return (
                        <Fragment key={row.id}>
                          <tr className="hover:bg-slate-50">
                            <td className="px-4 py-2.5">
                              <Link
                                to={`/admin/bookings/${row.id}`}
                                className="inline-flex items-center gap-1 font-bold text-[#1b2e4b] hover:underline"
                              >
                                <span>{row.reference}</span>
                                <ExternalLink className="h-3 w-3 text-slate-400" />
                              </Link>
                              {row.unitName && (
                                <p className="text-[11px] font-medium text-slate-700">
                                  {row.unitName}
                                </p>
                              )}
                              <p className="text-[10px] capitalize text-slate-400">
                                Booking: {readable(row.bookingStatus)} · Payment:{" "}
                                {readable(row.paymentStatus)}
                              </p>
                            </td>
                            <td className="px-4 py-2.5">
                              {row.guestId ? (
                                <Link
                                  to={`/admin/guests/${row.guestId}`}
                                  className="font-semibold text-slate-900 hover:text-[#1b2e4b] hover:underline"
                                >
                                  {row.guestName ?? row.guestId}
                                </Link>
                              ) : (
                                <span className="font-semibold text-slate-800">
                                  {row.guestName ?? "Guest unavailable"}
                                </span>
                              )}
                              {(row.guestPhone || row.guestEmail) && (
                                <p className="text-[10px] text-slate-500">
                                  {[row.guestPhone, row.guestEmail].filter(Boolean).join(" · ")}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-2.5">
                              <p className="font-medium text-slate-800">
                                {formatStayRange(row.checkIn, row.checkOut) ??
                                  `${row.checkIn} to ${row.checkOut}`}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                {fin.nights} night{fin.nights === 1 ? "" : "s"}
                                {row.guests ? ` · ${row.guests} guests` : ""}
                              </p>
                            </td>
                            <td className="px-4 py-2.5">
                              <p className="font-semibold text-slate-900">{money(fin.gross)}</p>
                              {showCommission && (
                                <p className="text-[10px] text-slate-500">
                                  Fee: {money(fin.commission)} ({row.commissionPercent ?? 0}%)
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-[10px] text-slate-600">
                              <p>In: {money(fin.gstIn)}</p>
                              <p>
                                Out: {money(fin.gstOut)}{" "}
                                {fin.gstRate > 0 ? `(${fin.gstRate}%)` : ""}
                              </p>
                              <p className="font-semibold text-slate-800">
                                Net: {money(fin.gstNet)}
                              </p>
                            </td>
                            <td className="px-4 py-2.5 font-bold text-emerald-700">
                              {money(fin.net)}
                            </td>
                            <td className="px-4 py-2.5 space-y-1">
                              <Badge
                                value={
                                  row.settlementStatus === "paid" ? "paid" : row.payoutStatus
                                }
                              />
                              {row.settlementStatus === "paid" && (
                                <div className="text-[10px] text-slate-500">
                                  <p className="font-mono">UTR: {row.settlementReference}</p>
                                  {row.settledAt && (
                                    <p>
                                      Paid {formatISTDateTime(row.settledAt)}
                                      {row.settledByName ? ` · ${row.settledByName}` : ""}
                                    </p>
                                  )}
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                {row.payoutStatus === "eligible" &&
                                  row.settlementStatus !== "paid" && (
                                    <button
                                      type="button"
                                      onClick={() => beginSettlement(row)}
                                      className="rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                    >
                                      Mark paid
                                    </button>
                                  )}
                                <Link
                                  to={`/admin/bookings/${row.id}`}
                                  className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#1b2e4b] hover:bg-slate-50"
                                >
                                  Open booking
                                </Link>
                              </div>
                            </td>
                          </tr>

                          {settling?.id === row.id && (
                            <tr>
                              <td colSpan={7} className="bg-amber-50/50 p-4">
                                <div className="rounded-xl border border-amber-200 bg-white p-4 space-y-3">
                                  <h3 className="text-xs font-bold text-slate-900">
                                    Record payout transfer
                                  </h3>
                                  <p className="text-xs text-slate-600">
                                    {row.propertyName} · Booking {row.reference} · Host:{" "}
                                    {row.ownerName ?? row.ownerId}
                                  </p>
                                  <div className="grid gap-3 sm:grid-cols-3">
                                    <label className="block text-xs font-semibold text-slate-700">
                                      Transfer reference
                                      <input
                                        aria-label="Transfer reference"
                                        value={settlementReference}
                                        onChange={(e) => setSettlementReference(e.target.value)}
                                        placeholder="UTR / bank reference"
                                        className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-xs"
                                      />
                                    </label>
                                    <label className="block text-xs font-semibold text-slate-700">
                                      Paid amount
                                      <input
                                        aria-label="Paid amount"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={settlementAmount}
                                        onChange={(e) => setSettlementAmount(e.target.value)}
                                        className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-xs"
                                      />
                                    </label>
                                    <label className="block text-xs font-semibold text-slate-700">
                                      Note
                                      <input
                                        aria-label="Settlement note"
                                        value={settlementNote}
                                        onChange={(e) => setSettlementNote(e.target.value)}
                                        placeholder="Optional payment note"
                                        className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-xs"
                                      />
                                    </label>
                                  </div>
                                  <div className="flex items-center gap-2 pt-1">
                                    <button
                                      type="button"
                                      onClick={confirmSettlement}
                                      disabled={settlementBusy}
                                      className="rounded-xl bg-[#1b2e4b] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#243d64] disabled:opacity-50"
                                    >
                                      {settlementBusy ? "Saving..." : "Mark payout paid"}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setSettling(null)}
                                      disabled={settlementBusy}
                                      className="rounded-xl border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                  {settlementError && (
                                    <p role="alert" className="text-xs text-red-600">
                                      {settlementError}
                                    </p>
                                  )}
                                  <p className="text-[10px] text-slate-400">
                                    The current date and your staff account will be recorded for
                                    audit.
                                  </p>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {!paginatedModalRows.length && (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                          No bookings match your search or status filter for {activeLedgerProperty}.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Modal Pagination Footer */}
              {filteredModalRows.length > 0 && (
                <div className="border-t border-slate-200 bg-slate-50/90 px-5 py-2.5">
                  <ReusablePagination
                    currentPage={safePage}
                    pageSize={drillPageSize}
                    totalRecords={filteredModalRows.length}
                    onPageChange={setDrillPage}
                    onPageSizeChange={(size) => {
                      setDrillPageSize(size);
                      setDrillPage(1);
                    }}
                    showPageSizeSelector={filteredModalRows.length > 5}
                    pageSizeOptions={[5, 10, 20, 50]}
                  />
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </Shell>
  );
}

/* =========================================================================
   8. RECONCILIATION PAGE
   ========================================================================= */
export function AdminReconciliationPage() {
  const { data, error, refresh } = useRecord("reconciliation");

  return (
    <Shell title="Reconciliation" error={error}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">
          Compare recorded StayCo payment states before matching provider settlement exports.
        </p>
        <button
          type="button"
          onClick={refresh}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
          <span>Refresh</span>
        </button>
      </div>

      {!data ? (
        !error && <p role="status" className="text-xs text-slate-500">Checking payment records...</p>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Recorded payments
              </span>
              <p className="mt-1 text-3xl font-bold text-slate-900">{data.paymentCount}</p>
              <p className="text-xs text-slate-500">
                Checked at {new Date(data.checkedAt).toLocaleString("en-IN")}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Recorded paid value
              </span>
              <p className="mt-1 text-3xl font-bold text-emerald-700">{money(data.paidRupees)}</p>
              <p className="text-xs text-slate-500">Provider: {data.provider}</p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Reference exceptions
              </span>
              <p className="mt-1 text-3xl font-bold text-rose-700">{data.exceptions}</p>
              <p className="text-xs text-slate-500">Missing order or captured payment reference</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Status counts</h2>
            <Fields data={data.counts} />
            <p className="text-xs text-slate-500">{data.note}</p>
          </div>
        </div>
      )}
    </Shell>
  );
}

/* =========================================================================
   9. REPORTS PAGE
   ========================================================================= */
export function AdminReportsPage() {
  const { data: payoutData } = useRecord("payouts");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerPageSize, setLedgerPageSize] = useState(10);

  const ledgerRows = (payoutData?.rows ?? []) as Data[];

  const filteredLedgerRows = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return ledgerRows;
    return ledgerRows.filter((row) =>
      [
        row.reference,
        row.id,
        row.propertyName,
        row.ownerName,
        row.guestName,
        row.bookingStatus,
        row.paymentStatus,
        row.payoutStatus,
        row.settlementReference,
      ]
        .map((v) => String(v ?? ""))
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [ledgerRows, ledgerSearch]);

  const reconciliationTotals = useMemo(() => {
    const toPaise = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
    };
    const fromPaise = (p: number) => Math.round(p) / 100;
    const acc = filteredLedgerRows.reduce(
      (sum, row) => {
        const grossP = toPaise(row.gross);
        const netP = toPaise(row.net ?? row.gross);
        const commP = toPaise(row.commission);
        const isPaid =
          row.paymentStatus === "paid" ||
          row.paymentStatus === "captured" ||
          row.paymentStatus === "paid_to_stayco";
        const isRefunded =
          row.paymentStatus === "refunded" || row.paymentStatus === "partially_refunded";

        if (isPaid) {
          sum.guestPayments += grossP;
          sum.stayCoRevenue += commP;
        }
        if (row.settlementStatus === "paid") {
          sum.paidToHosts += toPaise(row.settledAmount ?? row.net);
        } else if (row.settlementStatus === "failed") {
          sum.failed += netP;
        } else if (row.payoutStatus === "eligible") {
          sum.eligible += netP;
        } else if (isPaid) {
          sum.held += netP;
        }
        if (isRefunded) {
          sum.refunded += toPaise(row.refundAmount ?? row.gross);
        }
        return sum;
      },
      { guestPayments: 0, held: 0, eligible: 0, paidToHosts: 0, failed: 0, refunded: 0, stayCoRevenue: 0 },
    );
    return {
      guestPayments: fromPaise(acc.guestPayments),
      held: fromPaise(acc.held),
      eligible: fromPaise(acc.eligible),
      paidToHosts: fromPaise(acc.paidToHosts),
      failed: fromPaise(acc.failed),
      refunded: fromPaise(acc.refunded),
      stayCoRevenue: fromPaise(acc.stayCoRevenue),
    };
  }, [filteredLedgerRows]);

  const totalLedgerPages = Math.max(1, Math.ceil(filteredLedgerRows.length / ledgerPageSize));
  const safeLedgerPage = Math.min(ledgerPage, totalLedgerPages);
  const paginatedLedgerRows = filteredLedgerRows.slice(
    (safeLedgerPage - 1) * ledgerPageSize,
    safeLedgerPage * ledgerPageSize,
  );

  function exportLedgerCsv() {
    if (!filteredLedgerRows.length) return;
    const header = [
      "Booking Ref",
      "Property",
      "Host",
      "Guest",
      "Stay Dates",
      "Gross (INR)",
      "Owner Net (INR)",
      "Booking Status",
      "Payment Status",
      "Payout Status",
      "UTR Reference",
    ];
    const rows = filteredLedgerRows.map((row) => [
      row.reference ?? row.id,
      row.propertyName ?? "",
      row.ownerName ?? row.ownerId ?? "",
      row.guestName ?? "",
      `${row.checkIn ?? ""} to ${row.checkOut ?? ""}`,
      row.gross ?? 0,
      row.net ?? 0,
      row.bookingStatus ?? "",
      row.paymentStatus ?? "",
      row.settlementStatus === "paid" ? "paid_to_host" : row.payoutStatus ?? "",
      row.settlementReference ?? "",
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    void exportTextFile({
      fileName: `stayco-admin-financial-report-${new Date().toISOString().slice(0, 10)}.csv`,
      content: csv,
      mimeType: "text/csv;charset=utf-8",
      title: "StayCo Admin Financial Report CSV",
    });
  }

  async function run(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    setData(null);
    try {
      setData(await operation({ action: "reports", ...fields }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function download() {
    if (!data) return;
    const rows = [
      ["Metric", "Value"],
      ...Object.entries(data).filter(([k]) => k !== "counts"),
      ...Object.entries(data.counts).map(([k, v]) => [`Bookings: ${k}`, v]),
    ];
    const csv = rows
      .map((r) =>
        r
          .map(
            (v) =>
              `"${String(v)
                .replace(/^[=+@-]/, "'$&")
                .replace(/"/g, '""')}"`,
          )
          .join(","),
      )
      .join("\r\n");
    void exportTextFile({
      fileName: `stayco-${data.period}-report.csv`,
      content: csv,
      mimeType: "text/csv;charset=utf-8",
      title: `StayCo ${data.period} Report CSV`,
    });
  }

  return (
    <Shell title="Reports" error={error}>
      <form
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
        onSubmit={run}
      >
        <label className="block text-xs font-bold text-slate-700">
          Reporting period
          <select
            name="period"
            className="mt-1 block rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            {["daily", "monthly", "quarterly", "yearly"].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-bold text-slate-700">
          Date within period
          <input
            type="date"
            name="date"
            required
            defaultValue={new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
              new Date(),
            )}
            className="mt-1 block rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          />
        </label>

        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50"
        >
          {busy ? "Generating..." : "Generate report"}
        </button>
      </form>

      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Bookings created
              </span>
              <p className="mt-1 text-3xl font-bold text-slate-900">{data.bookings}</p>
              <p className="text-xs text-slate-500">Booking value: {money(data.bookingValue)}</p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Payments currently paid
              </span>
              <p className="mt-1 text-3xl font-bold text-emerald-700">{money(data.collected)}</p>
              <p className="text-xs text-slate-500">{data.paidCount} payment records</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Report basis</h2>
            <p className="text-xs text-slate-600">{data.basis}</p>
            <p className="text-xs text-slate-500">
              {new Date(data.start).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} to{" "}
              {new Date(data.end).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}{" "}
              (exclusive), IST
            </p>
            <Fields data={data.counts} />
            <button
              type="button"
              onClick={download}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5 text-slate-400" />
              <span>Download Period Summary CSV</span>
            </button>
          </div>
        </div>
      )}

      {/* Live Platform Financial Reconciliation Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
            Held Earnings
          </p>
          <p className="mt-1 text-lg font-extrabold text-slate-900">
            {money(reconciliationTotals.held)}
          </p>
          <p className="text-[11px] text-amber-800">Awaiting checkout / EOD</p>
        </div>
        <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-blue-800">
            Eligible Payout
          </p>
          <p className="mt-1 text-lg font-extrabold text-slate-900">
            {money(reconciliationTotals.eligible)}
          </p>
          <p className="text-[11px] text-blue-800">Ready for bank transfer</p>
        </div>
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
            Paid to Hosts
          </p>
          <p className="mt-1 text-lg font-extrabold text-emerald-800">
            {money(reconciliationTotals.paidToHosts)}
          </p>
          <p className="text-[11px] text-emerald-700">Settled with UTR</p>
        </div>
        <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-rose-800">
            Refunds & Failed
          </p>
          <p className="mt-1 text-lg font-extrabold text-rose-900">
            {money(reconciliationTotals.refunded + reconciliationTotals.failed)}
          </p>
          <p className="text-[11px] text-rose-700">
            Refunds: {money(reconciliationTotals.refunded)} · Failed: {money(reconciliationTotals.failed)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
            StayCo Revenue
          </p>
          <p className="mt-1 text-lg font-extrabold text-slate-900">
            {money(reconciliationTotals.stayCoRevenue)}
          </p>
          <p className="text-[11px] text-slate-500">
            Guest paid: {money(reconciliationTotals.guestPayments)}
          </p>
        </div>
      </div>

      {/* Platform Financial Ledger Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Platform Financial Ledger</h2>
            <p className="text-xs text-slate-500">
              Booking-wise reconciliation across all hosts with independent Booking, Payment, and Payout statuses.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => {
                  setLedgerSearch(e.target.value);
                  setLedgerPage(1);
                }}
                placeholder="Search ref, host, property, guest, status..."
                aria-label="Search platform financial ledger"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1b2e4b] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={exportLedgerCsv}
              disabled={!filteredLedgerRows.length}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Booking & Property</th>
                <th className="px-4 py-2.5">Host & Guest</th>
                <th className="px-4 py-2.5">Stay Dates</th>
                <th className="px-4 py-2.5 text-right">Guest Paid</th>
                <th className="px-4 py-2.5 text-right">Host Net</th>
                <th className="px-4 py-2.5">Booking Status</th>
                <th className="px-4 py-2.5">Payment Status</th>
                <th className="px-4 py-2.5">Payout Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedLedgerRows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5">
                    <Link
                      to={`/admin/bookings/${row.id}`}
                      className="font-mono font-bold text-[#1b2e4b] hover:underline"
                    >
                      {row.reference ?? row.id}
                    </Link>
                    <p className="font-semibold text-slate-800">{row.propertyName ?? "—"}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-slate-800">
                      Host: {row.ownerName ?? row.ownerId ?? "—"}
                    </p>
                    <p className="text-[11px] text-slate-500">Guest: {row.guestName ?? "—"}</p>
                  </td>
                  <td className="px-4 py-2.5 text-slate-700">
                    {formatStayRange(row.checkIn, row.checkOut) ?? `${row.checkIn} → ${row.checkOut}`}
                  </td>
                  <td className="px-4 py-2.5 text-right font-medium text-slate-800">
                    {money(row.gross)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                    {money(row.net)}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge value={row.bookingStatus ?? "unknown"} />
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge value={row.paymentStatus ?? "pending"} />
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge
                      value={row.settlementStatus === "paid" ? "paid" : row.payoutStatus ?? "held"}
                    />
                    {row.settlementReference && (
                      <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                        UTR: {row.settlementReference}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
              {!paginatedLedgerRows.length && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-500">
                    No financial records match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filteredLedgerRows.length > 0 && (
          <div className="border-t border-slate-100 px-5 py-2.5">
            <ReusablePagination
              currentPage={safeLedgerPage}
              pageSize={ledgerPageSize}
              totalRecords={filteredLedgerRows.length}
              onPageChange={setLedgerPage}
              onPageSizeChange={(size) => {
                setLedgerPageSize(size);
                setLedgerPage(1);
              }}
              showPageSizeSelector={filteredLedgerRows.length > 5}
              pageSizeOptions={[5, 10, 20, 50]}
            />
          </div>
        )}
      </div>
    </Shell>
  );
}

/* =========================================================================
   10. SYSTEM HEALTH PAGE
   ========================================================================= */
export function AdminSystemHealthPage() {
  const { data, error, refresh } = useRecord("health");

  return (
    <Shell title="System health" error={error}>
      <button
        type="button"
        onClick={refresh}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
      >
        <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
        <span>Refresh checks</span>
      </button>

      {!data ? (
        !error && <p role="status" className="text-xs text-slate-500">Checking services...</p>
      ) : (
        <div className="space-y-6">
          <p className="text-xs text-slate-500">Checked at {data.checkedAt}</p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-2">
              <h2 className="text-sm font-bold text-slate-900">Database & authentication</h2>
              <p className="text-xs text-slate-600">
                Firestore read succeeded in{" "}
                <span className="font-semibold text-emerald-700">{data.firestoreMs} ms</span>.
              </p>
              <p className="text-xs text-slate-600">{data.auth}</p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-3">
              <h2 className="text-sm font-bold text-slate-900">Transactional email</h2>
              <Badge
                value={
                  data.automaticEmails ? "Automatic emails enabled" : "Automatic emails paused"
                }
              />
              <Fields data={data.emailQueue} />
              <Link
                to="/admin/mail-templates"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] hover:underline"
              >
                <span>Templates and email activity</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Scheduled jobs</h2>
            {data.jobs.length ? (
              data.jobs.map((j: Data) => <Fields key={j.name} data={j} />)
            ) : (
              <p className="text-xs text-rose-600">
                No job heartbeat recorded yet. This is not a successful health check.
              </p>
            )}
            <p className="text-xs text-slate-500">{data.externalStatus}</p>
          </div>
        </div>
      )}
    </Shell>
  );
}
