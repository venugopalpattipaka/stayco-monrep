import { useEffect, useMemo, useState, type ReactNode, type FormEvent } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { callAdminWorkspace } from "@/services/operationsService";
import { ColumnDef, ReusableTable } from "@/components/common/table";
import { exportTextFile, getPublicSiteOrigin, printOrShareSummary } from "@/platform";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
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
  X,
  XCircle,
} from "lucide-react";

type Data = Record<string, any>;

async function operation(input: Data): Promise<Data> {
  return callAdminWorkspace(input);
}

const readable = (value: unknown) => String(value ?? "Not recorded").replace(/_/g, " ");

const money = (value: unknown) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(value) || 0);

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
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-800 border border-amber-200/80">
            StayCo Control
          </span>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs font-medium text-slate-500">Operations Desk</span>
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

  if (
    [
      "failed",
      "cancelled",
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
            {value && typeof value === "object" ? <Fields data={value} /> : readable(value)}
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
          <dd className="mt-1 break-words text-xs font-bold text-slate-900">{readable(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

/* =========================================================================
   1. BOOKINGS LIST PAGE
   ========================================================================= */
export function AdminBookingsPage() {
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
    return <Navigate replace to={`/admin/bookings/${encodeURIComponent(params.get("record")!)}`} />;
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
            to={`/admin/bookings/${row.id}`}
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
            to={`/admin/bookings/${row.id}`}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <span>View details</span>
          </Link>
        ),
      },
    ],
    [],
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
            aria-label="Filter loaded bookings"
            placeholder="Filter loaded bookings by reference, property or status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-4 text-xs font-medium text-slate-800 placeholder:text-slate-400 transition hover:bg-slate-100/70 focus:border-[#1b2e4b] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <span>Stay date from</span>
            <input
              aria-label="Stay date from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <span>Stay date to</span>
            <input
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
                title: "StayCo Admin Bookings",
                text: `Bookings report (${rows.length} entries)`,
                url: `${getPublicSiteOrigin()}/admin/bookings`,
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
  const { id } = useParams();
  const { data, error, refresh } = useRecord("booking", id);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  return (
    <Shell title="Booking details" error={error || failure}>
      <Link
        to="/admin/bookings"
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
                        {readable(e.type ?? e.status ?? e.action)} · {readable(e.createdAt)}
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
                    {n.actorName} · {n.createdAt}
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
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Staff-only note
                  <textarea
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
  const { data, error, refresh } = useRecord("tickets");
  const [params] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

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
              to={`/admin/support/${row.id}`}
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
        cell: ({ row }) => <span className="text-slate-500">{row.updatedAt}</span>,
      },
    ],
    [],
  );

  if (params.get("record")) {
    return <Navigate replace to={`/admin/support/${encodeURIComponent(params.get("record")!)}`} />;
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
            <label className="block text-xs font-bold text-slate-700">
              Requester name
              <input
                name="name"
                required
                minLength={2}
                maxLength={100}
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Requester email
              <input
                name="email"
                type="email"
                required
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              />
            </label>
          </div>
          <label className="block text-xs font-bold text-slate-700">
            Subject
            <input
              name="subject"
              required
              minLength={3}
              maxLength={160}
              className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Request
            <textarea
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

      {/* Tickets Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <ReusableTable
          columns={ticketColumns}
          data={data?.rows ?? []}
          getRowKey={(t) => t.id}
          isLoading={!data && !error}
          skeletonRows={5}
          emptyMessage="No support tickets yet."
          className="border-0 shadow-none rounded-none"
          paginationMode="client"
          pagination={{
            currentPage,
            pageSize,
            totalRecords: data?.rows?.length ?? 0,
            onPageChange: setCurrentPage,
            onPageSizeChange: (size) => {
              setPageSize(size);
              setCurrentPage(1);
            },
            showPageSizeSelector: (data?.rows?.length ?? 0) > 5,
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
        to="/admin/support"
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
              <label className="block text-xs font-bold text-slate-700">
                Status
                <select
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

              <label className="block text-xs font-bold text-slate-700">
                Priority
                <select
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

            <label className="block text-xs font-bold text-slate-700">
              Assigned staff member
              <select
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

            <label className="block text-xs font-bold text-slate-700">
              Internal note (never emailed)
              <textarea
                name="note"
                maxLength={4000}
                rows={3}
                placeholder="Add confidential team notes here..."
                className="mt-1 w-full rounded-xl border border-slate-200 p-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              />
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Message to requester (required when resolving)
              <textarea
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
                      <strong>{h.actorName}</strong> · Changed from {readable(h.beforeStatus)} to{" "}
                      {readable(h.afterStatus)}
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
                    <p className="mt-1.5 text-[10px] text-slate-400">{h.createdAt}</p>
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
  const [filter, setFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [filter]);

  const rows = ((data?.rows ?? []) as Data[]).filter((row) => {
    if (!filter.trim()) return true;
    return [
      row.id,
      row.bookingReference,
      row.bookingId,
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

  const columns = useMemo<ColumnDef<Data>[]>(
    () => [
      {
        id: "id",
        header: refund ? "Refund" : "Payment",
        sortable: true,
        sortKey: "id",
        cell: ({ row }) => (
          <div>
            <p className="font-bold text-slate-900">{row.id}</p>
            <p className="text-[10px] text-slate-400">{readable(row.createdAt)}</p>
          </div>
        ),
      },
      {
        id: "booking",
        header: "Booking",
        sortable: true,
        sortKey: "bookingReference",
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-slate-800">{row.bookingReference}</p>
            <p className="font-mono text-[10px] text-slate-400">{row.bookingId}</p>
          </div>
        ),
      },
      {
        accessorKey: "amountRupees",
        header: "Amount",
        sortable: true,
        cell: ({ row }) => (
          <div>
            <p className="font-bold text-slate-900">{money(row.amountRupees)}</p>
            <p className="text-[10px] text-slate-400">{row.currency ?? "INR"}</p>
          </div>
        ),
      },
      {
        id: "status",
        header: refund ? "Status" : "Payment status",
        sortable: true,
        sortKey: refund ? "status" : "paymentStatus",
        cell: ({ row }) => (
          <div>
            <Badge value={refund ? row.status : row.paymentStatus} />
            <p className="mt-0.5 text-[11px] text-slate-500">
              Booking: {readable(row.bookingStatus)}
            </p>
          </div>
        ),
      },
      {
        id: "provider",
        header: refund ? "Provider reference" : "Provider references",
        cell: ({ row }) => (
          <div className="font-mono text-[11px] text-slate-600">
            {refund ? (
              row.refundId ?? "Not recorded"
            ) : (
              <>
                <p>Order: {row.razorpayOrderId ?? "Not recorded"}</p>
                <p>Payment: {row.razorpayPaymentId ?? "Not recorded"}</p>
              </>
            )}
          </div>
        ),
      },
    ],
    [refund],
  );

  return (
    <Shell title={title} error={error}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">
          {refund
            ? "Refund requests and provider outcomes requiring finance visibility."
            : "Recorded gateway transactions linked to their booking and provider references."}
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

      {/* Filter Input */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          role="textbox"
          aria-label={`Filter loaded ${refund ? "refunds" : "payments"}`}
          placeholder={`Filter loaded ${refund ? "refunds" : "payments"} by reference, booking or status`}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-4 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
        />
      </div>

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
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [expandedProperty, setExpandedProperty] = useState<string | null>(null);

  const filteredRows = rows.filter((row) => {
    if (fromDate && String(row.checkOut) < fromDate) return false;
    if (toDate && String(row.checkIn) > toDate) return false;
    return true;
  });

  function beginSettlement(row: Data) {
    setSettling(row);
    setSettlementReference("");
    setSettlementAmount(String(row.net ?? ""));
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

  const visibleTotals = filteredRows.reduce(
    (result, row) => {
      if (row.payoutStatus === "eligible") {
        result.gross += Number(row.gross) || 0;
        result.commission += Number(row.commission) || 0;
        result.net += Number(row.net) || 0;
        result.gstOut += Number(row.gstOut) || 0;
        result.gstIn += Number(row.gstIn) || 0;
        result.gstNet += Number(row.gstNet) || 0;
      }
      return result;
    },
    { gross: 0, commission: 0, net: 0, gstOut: 0, gstIn: 0, gstNet: 0 },
  );

  function downloadReport() {
    if (!filteredRows.length) return;
    const fields = [
      "Booking",
      "Property",
      "Owner",
      "Check-in",
      "Check-out",
      "Gross",
      "Commission",
      "Owner net",
      "Payout status",
      "Payment status",
    ];
    const values = filteredRows.map((row) => [
      row.reference,
      row.propertyName,
      row.ownerId,
      row.checkIn,
      row.checkOut,
      row.gross,
      row.commission,
      row.net,
      row.payoutStatus,
      row.paymentStatus,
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
          Preview owner earnings after payment collection, checkout, commission, and refund holds.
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

      {/* Date Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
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
        {(fromDate || toDate) && (
          <button
            type="button"
            onClick={() => {
              setFromDate("");
              setToDate("");
            }}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Clear dates
          </button>
        )}
      </div>

      {!data ? (
        !error && <p role="status" className="text-xs text-slate-500">Calculating payout preview...</p>
      ) : (
        <div className="space-y-6">
          {/* Summary KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Eligible gross
              </span>
              <p className="mt-1 text-2xl font-bold text-slate-900">{money(visibleTotals.gross)}</p>
              <p className="text-xs text-slate-500">
                {filteredRows.filter((r) => r.payoutStatus === "eligible").length} eligible bookings
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                StayCo commission
              </span>
              <p className="mt-1 text-2xl font-bold text-slate-900">{money(visibleTotals.commission)}</p>
              <p className="text-xs text-slate-500">Default rate: {data.defaultCommissionPercent}%</p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Eligible owner net
              </span>
              <p className="mt-1 text-2xl font-bold text-emerald-700">{money(visibleTotals.net)}</p>
              <p className="text-xs text-slate-500">Preview only</p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                GST-out
              </span>
              <p className="mt-1 text-xl font-bold text-slate-900">{money(visibleTotals.gstOut)}</p>
              <p className="text-xs text-slate-500">Collected from guests</p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                GST-in
              </span>
              <p className="mt-1 text-xl font-bold text-slate-900">{money(visibleTotals.gstIn)}</p>
              <p className="text-xs text-slate-500">Recorded input credit</p>
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Net GST position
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
                      "Property",
                      "Bookings",
                      "Unpaid",
                      "Commission",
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
                    const expanded = expandedProperty === propertyKey;
                    const hasPayoutableRows = propertyRows.some(
                      (row) => row.payoutStatus === "eligible" || row.settlementStatus === "paid",
                    );
                    const propertyPayoutStatus =
                      propertyTotals.unpaid === 0 && hasPayoutableRows
                        ? "paid"
                        : propertyRows.some((row) => row.payoutStatus === "eligible")
                          ? "eligible"
                          : propertyRows[0]?.payoutStatus;
                    const propertySettlementStatus =
                      propertyTotals.unpaid === 0 && hasPayoutableRows
                        ? "paid"
                        : propertyRows.every((row) => row.settlementStatus === "paid")
                          ? "paid"
                          : propertyRows.some((row) => row.settlementStatus === "paid")
                            ? "partial"
                            : "unpaid";

                    return (
                      <div key={propertyKey} className="contents">
                        <tr className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() => setExpandedProperty(expanded ? null : propertyKey)}
                              className="font-bold text-[#1b2e4b] hover:underline text-left"
                            >
                              {expanded ? "Hide " : "View "}
                              {propertyName}
                            </button>
                            <p className="text-[10px] text-slate-400 font-mono">
                              {propertyRows[0]?.ownerId ?? "Owner not recorded"}
                            </p>
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-semibold">{propertyRows.length}</p>
                            <p className="text-[10px] text-slate-400">
                              {propertyRows.filter((r) => r.payoutStatus === "eligible").length} eligible
                            </p>
                          </td>
                          <td className="px-4 py-3.5 font-bold text-slate-900">
                            {money(propertyTotals.unpaid)}
                          </td>
                          <td className="px-4 py-3.5">{money(propertyTotals.commission)}</td>
                          <td className="px-4 py-3.5 font-bold text-slate-900">
                            {money(propertyTotals.net)}
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge value={propertyPayoutStatus} />
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge value={propertySettlementStatus} />
                          </td>
                        </tr>

                        {expanded && (
                          <tr>
                            <td colSpan={7} className="bg-slate-50/50 p-4">
                              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                                  <thead className="bg-slate-50 font-semibold text-slate-600">
                                    <tr>
                                      <th className="px-3 py-2">Booking</th>
                                      <th className="px-3 py-2">Dates</th>
                                      <th className="px-3 py-2">Gross</th>
                                      <th className="px-3 py-2">Commission</th>
                                      <th className="px-3 py-2">GST</th>
                                      <th className="px-3 py-2">Owner net</th>
                                      <th className="px-3 py-2">Status</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {propertyRows.map((row) => (
                                      <div key={row.id} className="contents">
                                        <tr className="hover:bg-slate-50">
                                          <td className="px-3 py-2">
                                            <p className="font-bold text-slate-900">{row.reference}</p>
                                            <p className="font-mono text-[10px] text-slate-400">
                                              {row.ownerId}
                                            </p>
                                          </td>
                                          <td className="px-3 py-2">
                                            {row.checkIn} to {row.checkOut}
                                          </td>
                                          <td className="px-3 py-2">{money(row.gross)}</td>
                                          <td className="px-3 py-2">
                                            {money(row.commission)}{" "}
                                            <span className="text-[10px] text-slate-400">
                                              ({row.commissionPercent}%)
                                            </span>
                                          </td>
                                          <td className="px-3 py-2 text-[10px] text-slate-500">
                                            <p>In: {money(row.gstIn)}</p>
                                            <p>Out: {money(row.gstOut)}</p>
                                            <p>Net: {money(row.gstNet)}</p>
                                          </td>
                                          <td className="px-3 py-2 font-bold text-slate-900">
                                            {money(row.net)}
                                          </td>
                                          <td className="px-3 py-2 space-y-1">
                                            <Badge
                                              value={
                                                row.settlementStatus === "paid" ? "paid" : row.payoutStatus
                                              }
                                            />
                                            {row.settlementStatus === "paid" && (
                                              <p className="text-[10px] font-mono text-slate-500">
                                                Transfer: {row.settlementReference}
                                              </p>
                                            )}
                                            {row.payoutStatus === "eligible" &&
                                              row.settlementStatus !== "paid" && (
                                                <button
                                                  type="button"
                                                  onClick={() => beginSettlement(row)}
                                                  className="block rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                                >
                                                  Mark paid
                                                </button>
                                              )}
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
                                                  {row.propertyName} · Booking {row.reference}
                                                </p>
                                                <div className="grid gap-3 sm:grid-cols-3">
                                                  <label className="block text-xs font-semibold text-slate-700">
                                                    Transfer reference
                                                    <input
                                                      aria-label="Transfer reference"
                                                      value={settlementReference}
                                                      onChange={(e) =>
                                                        setSettlementReference(e.target.value)
                                                      }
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
                                                      onChange={(e) =>
                                                        setSettlementAmount(e.target.value)
                                                      }
                                                      className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-xs"
                                                    />
                                                  </label>
                                                  <label className="block text-xs font-semibold text-slate-700">
                                                    Note
                                                    <input
                                                      aria-label="Settlement note"
                                                      value={settlementNote}
                                                      onChange={(e) =>
                                                        setSettlementNote(e.target.value)
                                                      }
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
                                                  The current date and your staff account will be
                                                  recorded for audit.
                                                </p>
                                              </div>
                                            </td>
                                          </tr>
                                        )}
                                      </div>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </td>
                          </tr>
                        )}
                      </div>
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
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
              <span>Download CSV</span>
            </button>
          </div>
        </div>
      )}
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
