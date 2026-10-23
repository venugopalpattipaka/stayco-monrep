import { useEffect, useState, type ReactNode, type FormEvent } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "@/lib/firebase";
import "./adminOperations.css";

type Data = Record<string, any>;
async function operation(input: Data): Promise<Data> {
  if (!firebaseFunctions) throw new Error("Firebase is not configured.");
  return (await httpsCallable<Data, Data>(firebaseFunctions, "adminWorkspace")(input)).data;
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
    <section className="admin-ops">
      <p className="ops-eyebrow">STAYCO CONTROL</p>
      <h1>{title}</h1>
      {error && (
        <p role="alert" className="ops-error">
          {error}
        </p>
      )}
      {children}
    </section>
  );
}
function Fields({ data }: { data: Data }) {
  return (
    <dl className="ops-fields">
      {Object.entries(data).map(([key, value]) => (
        <div key={key}>
          <dt>{readable(key.replace(/([a-z])([A-Z])/g, "$1 $2"))}</dt>
          <dd>{value && typeof value === "object" ? <Fields data={value} /> : readable(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
function InfoFields({ data }: { data: Data }) {
  return (
    <dl className="ops-fields booking-info-fields">
      {Object.entries(data).map(([key, value]) => (
        <div key={key}>
          <dt>{readable(key.replace(/([a-z])([A-Z])/g, "$1 $2"))}</dt>
          <dd>{readable(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
function Badge({ value }: { value: unknown }) {
  return <span className="ops-badge">{readable(value)}</span>;
}

export function AdminBookingsPage() {
  const { data, error } = useRecord("bookings");
  const [extra, setExtra] = useState<Data[]>([]),
    [next, setNext] = useState<string | null | undefined>(),
    [filter, setFilter] = useState(""),
    [fromDate, setFromDate] = useState(""),
    [toDate, setToDate] = useState(""),
    [busy, setBusy] = useState(false),
    [failure, setFailure] = useState("");
  const [params] = useSearchParams();
  if (params.get("record"))
    return <Navigate replace to={`/admin/bookings/${encodeURIComponent(params.get("record")!)}`} />;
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
  return (
    <Shell title="Bookings" error={error || failure}>
      <p>Reservation details, stay dates and operational history in one place.</p>
      <div className="ops-booking-filters">
        <input
          aria-label="Filter loaded bookings"
          placeholder="Filter loaded bookings by reference, property or status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <button type="button" className="print-hide" onClick={() => window.print()}>
          Print bookings
        </button>
      </div>
      <div className="ops-date-filters">
        <label>
          Stay date from
          <input
            aria-label="Stay date from"
            type="date"
            value={fromDate}
            onChange={(event) => setFromDate(event.target.value)}
          />
        </label>
        <label>
          Stay date to
          <input
            aria-label="Stay date to"
            type="date"
            value={toDate}
            onChange={(event) => setToDate(event.target.value)}
          />
        </label>
      </div>
      <div className="ops-card ops-table">
        <table>
          <thead>
            <tr>
              {[
                "Booking reference",
                "Property / stay",
                "Status",
                "Check-in",
                "Booking value",
                "Controls",
              ].map((s) => (
                <th key={s} className={s === "Controls" ? "print-hide" : undefined}>
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <td>
                  <Link to={`/admin/bookings/${b.id}`}>{b.reference}</Link>
                </td>
                <td>
                  {b.propertyName}
                  <small>
                    {b.checkIn} to {b.checkOut} · {b.guests} guests
                  </small>
                </td>
                <td>
                  <Badge value={b.status} />
                </td>
                <td>
                  <Badge value={b.checkedIn === true ? "yes" : "no"} />
                </td>
                <td>{money(b.totalAmount)}</td>
                <td className="print-hide">
                  <Link to={`/admin/bookings/${b.id}`}>View details</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data && !error ? (
          <p role="status">Loading bookings...</p>
        ) : (
          !rows.length && <p>No matching bookings.</p>
        )}
      </div>
      {cursor && (
        <button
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
        >
          Load more
        </button>
      )}
    </Shell>
  );
}
export function AdminBookingDetailPage() {
  const { id } = useParams();
  const { data, error, refresh } = useRecord("booking", id);
  const [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [failure, setFailure] = useState("");
  return (
    <Shell title="Booking details" error={error || failure}>
      <Link to="/admin/bookings">Back to bookings</Link>
      {!data ? (
        !error && <p role="status">Loading booking...</p>
      ) : (
        <>
          <div className="ops-card booking-hero">
            <div>
              <p className="ops-eyebrow">RESERVATION</p>
              <h2>{data.booking.propertyName}</h2>
              <p className="booking-reference">{data.booking.reference}</p>
            </div>
            <div className="booking-hero-status">
              <Badge value={data.booking.status} />
              <small>
                {data.booking.checkIn} to {data.booking.checkOut}
              </small>
            </div>
          </div>
          <div className="booking-detail-grid">
            <div className="ops-card">
              <h2>Stay summary</h2>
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
            <div className="ops-card">
              <h2>People and payment</h2>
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
          <div className="ops-card booking-history-card">
            <h2>Booking history</h2>
            {data.events.length ? (
              data.events.map((e: Data) => (
                <details key={e.id}>
                  <summary>
                    {readable(e.type ?? e.status ?? e.action)} · {readable(e.createdAt)}
                  </summary>
                  <Fields data={e} />
                </details>
              ))
            ) : (
              <p>No recorded events.</p>
            )}
          </div>
          <div className="ops-card booking-notes-card">
            <h2>Internal notes</h2>
            {data.notes.map((n: Data) => (
              <article key={n.id}>
                <p>{n.note}</p>
                <small>
                  {n.actorName} · {n.createdAt}
                </small>
              </article>
            ))}
            {!data.notes.length && !data.canNote && <p>No internal notes.</p>}
            {data.canNote && (
              <form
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
                <label>
                  Staff-only note
                  <textarea
                    required
                    minLength={3}
                    maxLength={2000}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
                <button disabled={busy}>Save internal note</button>
              </form>
            )}
          </div>
        </>
      )}
    </Shell>
  );
}

export function AdminSupportPage() {
  const { data, error, refresh } = useRecord("tickets");
  const [params] = useSearchParams();
  const [creating, setCreating] = useState(false),
    [busy, setBusy] = useState(false),
    [failure, setFailure] = useState("");
  if (params.get("record"))
    return <Navigate replace to={`/admin/support/${encodeURIComponent(params.get("record")!)}`} />;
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
      <div className="ops-toolbar">
        <p>Latest 100 tickets. Open a ticket to reply, assign or resolve it.</p>
        <button onClick={() => setCreating(!creating)}>
          {creating ? "Close form" : "Create ticket"}
        </button>
      </div>
      {creating && (
        <form className="ops-card" onSubmit={create}>
          <h2>Create a support ticket</h2>
          <div className="ops-grid">
            <label>
              Requester name
              <input name="name" required minLength={2} maxLength={100} />
            </label>
            <label>
              Requester email
              <input name="email" type="email" required />
            </label>
          </div>
          <label>
            Subject
            <input name="subject" required minLength={3} maxLength={160} />
          </label>
          <label>
            Request
            <textarea name="message" required minLength={10} maxLength={4000} />
          </label>
          <button disabled={busy}>Create ticket</button>
        </form>
      )}
      <div className="ops-card ops-table">
        <table>
          <thead>
            <tr>
              <th>Ticket / subject</th>
              <th>Requester</th>
              <th>Status</th>
              <th>Priority</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            {data?.rows.map((t: Data) => (
              <tr key={t.id}>
                <td>
                  <Link to={`/admin/support/${t.id}`}>{t.subject}</Link>
                  <small>{t.id}</small>
                </td>
                <td>
                  {t.name}
                  <small>{t.email}</small>
                </td>
                <td>
                  <Badge value={t.status} />
                </td>
                <td>{t.priority ?? "normal"}</td>
                <td>{t.updatedAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data
          ? !error && <p role="status">Loading tickets...</p>
          : !data.rows.length && <p>No support tickets yet.</p>}
      </div>
    </Shell>
  );
}
export function AdminSupportDetailPage() {
  const { id } = useParams();
  const { data, error, refresh } = useRecord("ticket", id);
  const [busy, setBusy] = useState(false),
    [failure, setFailure] = useState("");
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
      <Link to="/admin/support">Back to support desk</Link>
      {!data ? (
        !error && <p role="status">Loading ticket...</p>
      ) : (
        <>
          <div className="ops-card">
            <h2>{data.ticket.subject}</h2>
            <Badge value={data.ticket.status} />
            <p>
              {data.ticket.name} · {data.ticket.email}
            </p>
            <p className="ops-message">{data.ticket.message}</p>
            <small>Reference: {id}</small>
          </div>
          <form className="ops-card" onSubmit={update} key={data.ticket.version ?? 0}>
            <h2>Update ticket</h2>
            <div className="ops-grid">
              <label>
                Status
                <select name="status" defaultValue={data.ticket.status}>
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
              <label>
                Priority
                <select name="priority" defaultValue={data.ticket.priority ?? "normal"}>
                  {["low", "normal", "high", "urgent"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Assigned staff member
              <select name="assigneeId" defaultValue={data.ticket.assigneeId ?? ""}>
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
            <label>
              Internal note (never emailed)
              <textarea name="note" maxLength={4000} />
            </label>
            <label>
              Message to requester (required when resolving)
              <textarea name="publicReply" maxLength={4000} />
            </label>
            <p>
              Requester notifications respect the automatic-email switch and Support Update template
              setting. Saving does not confirm email delivery.
            </p>
            <button disabled={busy}>{busy ? "Saving..." : "Save update"}</button>
            <button type="button" disabled={busy} onClick={refresh}>
              Reload ticket
            </button>
          </form>
          <div className="ops-card">
            <h2>Ticket history</h2>
            {data.history.length ? (
              data.history.map((h: Data) => (
                <article key={h.id}>
                  <p>
                    <strong>{h.actorName}</strong> · {readable(h.beforeStatus)} to{" "}
                    {readable(h.afterStatus)}
                  </p>
                  {h.note && <p>Internal: {h.note}</p>}
                  {h.publicReply && <p>Requester message: {h.publicReply}</p>}
                  <small>{h.createdAt}</small>
                </article>
              ))
            ) : (
              <p>No updates yet.</p>
            )}
          </div>
        </>
      )}
    </Shell>
  );
}
export function AdminAuditPage() {
  const { data, error } = useRecord("audit");
  const [extra, setExtra] = useState<Data[]>([]),
    [next, setNext] = useState<string | null | undefined>(),
    [busy, setBusy] = useState(false),
    [failure, setFailure] = useState("");
  const cursor = next === undefined ? data?.next : next;
  return (
    <Shell title="Audit history" error={error || failure}>
      <p>
        Who changed what, when, and the recorded reason. Historical records may contain less detail.
      </p>
      <div className="ops-card">
        {[...(data?.rows ?? []), ...extra].map((r) => (
          <details key={r.id}>
            <summary>
              <strong>{readable(r.action)}</strong>
              <small>
                {r.actorName} · {r.createdAt}
              </small>
            </summary>
            <Fields
              data={{
                target: `${r.targetType ?? "record"}: ${r.targetId ?? r.id}`,
                actorEmail: r.actorEmail,
                reason: r.reason || "No reason recorded",
                details: r.summary ?? r,
              }}
            />
          </details>
        ))}
        {!data
          ? !error && <p role="status">Loading audit history...</p>
          : !data.rows.length && <p>No audit records yet.</p>}
      </div>
      {cursor && (
        <button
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
        >
          Load more
        </button>
      )}
    </Shell>
  );
}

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
  return (
    <Shell title={title} error={error}>
      <div className="ops-toolbar">
        <p>
          {refund
            ? "Refund requests and provider outcomes requiring finance visibility."
            : "Recorded gateway transactions linked to their booking and provider references."}
        </p>
        <button type="button" onClick={refresh}>
          Refresh
        </button>
        <button type="button" className="print-hide" onClick={() => window.print()}>
          Print {refund ? "refunds" : "payments"}
        </button>
      </div>
      <input
        aria-label={`Filter loaded ${refund ? "refunds" : "payments"}`}
        placeholder={`Filter loaded ${refund ? "refunds" : "payments"} by reference, booking or status`}
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
      />
      {refund && data?.counts ? (
        <div className="ops-grid">
          {Object.entries(data.counts).map(([status, count]) => (
            <div className="ops-card" key={status}>
              <small>{readable(status)}</small>
              <h2>{String(count)}</h2>
              <p>Refund records</p>
            </div>
          ))}
        </div>
      ) : null}
      <div className="ops-card ops-table">
        <table>
          <thead>
            <tr>
              {(refund
                ? ["Refund", "Booking", "Amount", "Status", "Provider reference"]
                : ["Payment", "Booking", "Amount", "Payment status", "Provider references"]
              ).map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <strong>{row.id}</strong>
                  <small>{readable(row.createdAt)}</small>
                </td>
                <td>
                  <strong>{row.bookingReference}</strong>
                  <small>{row.bookingId}</small>
                </td>
                <td>
                  {money(row.amountRupees)}
                  <small>{row.currency ?? "INR"}</small>
                </td>
                <td>
                  <Badge value={refund ? row.status : row.paymentStatus} />
                  <small>Booking: {readable(row.bookingStatus)}</small>
                </td>
                <td>
                  {refund ? (
                    (row.refundId ?? "Not recorded")
                  ) : (
                    <>
                      <small>Order: {row.razorpayOrderId ?? "Not recorded"}</small>
                      <small>Payment: {row.razorpayPaymentId ?? "Not recorded"}</small>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data && !error ? (
          <p role="status">Loading records...</p>
        ) : !rows.length ? (
          <p>No records found.</p>
        ) : null}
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
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `stayco-payout-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <Shell title="Payouts" error={error}>
      <div className="ops-toolbar">
        <p>
          Preview owner earnings after payment collection, checkout, commission, and refund holds.
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={refresh}>
            Refresh
          </button>
          <button type="button" onClick={downloadReport} disabled={!filteredRows.length}>
            Download report
          </button>
        </div>
      </div>
      <div className="ops-toolbar">
        <label>
          Stay date from
          <input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
        </label>
        <label>
          Stay date to
          <input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} />
        </label>
        {(fromDate || toDate) && (
          <button type="button" onClick={() => { setFromDate(""); setToDate(""); }}>
            Clear dates
          </button>
        )}
      </div>
      {!data ? (
        !error && <p role="status">Calculating payout preview...</p>
      ) : (
        <>
          <div className="ops-grid">
            <div className="ops-card">
              <small>Eligible gross</small>
              <h2>{money(visibleTotals.gross)}</h2>
              <p>{filteredRows.filter((row) => row.payoutStatus === "eligible").length} eligible bookings</p>
            </div>
            <div className="ops-card">
              <small>StayCo commission</small>
              <h2>{money(visibleTotals.commission)}</h2>
              <p>Default rate: {data.defaultCommissionPercent}%</p>
            </div>
            <div className="ops-card">
              <small>Eligible owner net</small>
              <h2>{money(visibleTotals.net)}</h2>
              <p>Preview only</p>
            </div>
            <div className="ops-card">
              <small>GST-out</small>
              <h2>{money(visibleTotals.gstOut)}</h2>
              <p>Collected from guests</p>
            </div>
            <div className="ops-card">
              <small>GST-in</small>
              <h2>{money(visibleTotals.gstIn)}</h2>
              <p>Recorded input credit</p>
            </div>
            <div className="ops-card">
              <small>Net GST position</small>
              <h2>{money(visibleTotals.gstNet)}</h2>
              <p>GST-out minus GST-in</p>
            </div>
          </div>
          <div className="ops-card ops-table">
            <p>{data.note}</p>
            <table>
              <thead>
                <tr>
                  {["Property", "Bookings", "Unpaid", "Commission", "Owner net", "Payout status", "Settlement"].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grouped.map(([propertyName, propertyRows]) => {
                  const propertyTotals = propertyRows.reduce<{ unpaid: number; commission: number; net: number }>(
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
                    <>
                    <tr key={propertyKey}>
                    <td>
                      <button type="button" className="font-semibold underline" onClick={() => setExpandedProperty(expanded ? null : propertyKey)}>
                        {expanded ? "Hide " : "View "}{propertyName}
                      </button>
                      <small>{propertyRows[0]?.ownerId ?? "Owner not recorded"}</small>
                    </td>
                    <td>
                      {propertyRows.length}
                      <small>{propertyRows.filter((row) => row.payoutStatus === "eligible").length} eligible</small>
                    </td>
                    <td>{money(propertyTotals.unpaid)}</td>
                    <td>{money(propertyTotals.commission)}</td>
                    <td>{money(propertyTotals.net)}</td>
                    <td><Badge value={propertyPayoutStatus} /></td>
                    <td><Badge value={propertySettlementStatus} /></td>
                  </tr>
                    {expanded ? (
                      <tr key={`${propertyKey}-details`}>
                        <td colSpan={7}>
                          <div className="ops-table">
                            <table>
                              <thead><tr><th>Booking</th><th>Dates</th><th>Gross</th><th>Commission</th><th>GST</th><th>Owner net</th><th>Status</th></tr></thead>
                              <tbody>{propertyRows.map((row) => (
                                <>
                                  <tr key={row.id}>
                                    <td><strong>{row.reference}</strong><small>{row.ownerId}</small></td>
                                    <td>{row.checkIn} to {row.checkOut}</td>
                                    <td>{money(row.gross)}</td>
                                    <td>{money(row.commission)}<small>{row.commissionPercent}%</small></td>
                                    <td><small>In: {money(row.gstIn)}</small><small>Out: {money(row.gstOut)}</small><small>Net: {money(row.gstNet)}</small></td>
                                    <td>{money(row.net)}</td>
                                    <td>
                                      <Badge value={row.settlementStatus === "paid" ? "paid" : row.payoutStatus} />
                                      <small>Payment: {readable(row.paymentStatus)}</small>
                                      {row.settlementStatus === "paid" ? <small>Transfer: {row.settlementReference}</small> : null}
                                      {row.payoutStatus === "eligible" && row.settlementStatus !== "paid" ? (
                                        <button type="button" onClick={() => beginSettlement(row)}>Mark paid</button>
                                      ) : null}
                                    </td>
                                  </tr>
                                  {settling?.id === row.id ? (
                                    <tr key={`${row.id}-settlement`}>
                                      <td colSpan={7}>
                                        <div className="ops-card">
                                          <h3>Record payout transfer</h3>
                                          <p>{row.propertyName} · Booking {row.reference}</p>
                                          <div className="ops-toolbar">
                                            <label>
                                              Transfer reference
                                              <input aria-label="Transfer reference" value={settlementReference} onChange={(event) => setSettlementReference(event.target.value)} placeholder="UTR / bank reference" />
                                            </label>
                                            <label>
                                              Paid amount
                                              <input aria-label="Paid amount" type="number" min="0" step="0.01" value={settlementAmount} onChange={(event) => setSettlementAmount(event.target.value)} />
                                            </label>
                                            <label>
                                              Note
                                              <input aria-label="Settlement note" value={settlementNote} onChange={(event) => setSettlementNote(event.target.value)} placeholder="Optional payment note" />
                                            </label>
                                            <button type="button" onClick={confirmSettlement} disabled={settlementBusy}>
                                              {settlementBusy ? "Saving..." : "Mark payout paid"}
                                            </button>
                                            <button type="button" onClick={() => setSettling(null)} disabled={settlementBusy}>
                                              Cancel
                                            </button>
                                          </div>
                                          {settlementError ? <p role="alert">{settlementError}</p> : null}
                                          <small>The current date and your staff account will be recorded for audit.</small>
                                        </div>
                                      </td>
                                    </tr>
                                  ) : null}
                                </>
                              ))}</tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    ) : null}
                    </>
                  );
                })}
              </tbody>
            </table>
            {!filteredRows.length && <p>No booking records match the selected dates.</p>}
          </div>
        </>
      )}
    </Shell>
  );
}

export function AdminReconciliationPage() {
  const { data, error, refresh } = useRecord("reconciliation");
  return (
    <Shell title="Reconciliation" error={error}>
      <div className="ops-toolbar">
        <p>Compare recorded StayCo payment states before matching provider settlement exports.</p>
        <button type="button" onClick={refresh}>
          Refresh
        </button>
      </div>
      {!data ? (
        !error && <p role="status">Checking payment records...</p>
      ) : (
        <>
          <div className="ops-grid">
            <div className="ops-card">
              <small>Recorded payments</small>
              <h2>{data.paymentCount}</h2>
              <p>Checked at {new Date(data.checkedAt).toLocaleString("en-IN")}</p>
            </div>
            <div className="ops-card">
              <small>Recorded paid value</small>
              <h2>{money(data.paidRupees)}</h2>
              <p>Provider: {data.provider}</p>
            </div>
            <div className="ops-card">
              <small>Reference exceptions</small>
              <h2>{data.exceptions}</h2>
              <p>Missing order or captured payment reference</p>
            </div>
          </div>
          <div className="ops-card">
            <h2>Status counts</h2>
            <Fields data={data.counts} />
            <p>{data.note}</p>
          </div>
        </>
      )}
    </Shell>
  );
}

export function AdminReportsPage() {
  const [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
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
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `stayco-${data.period}-report.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <Shell title="Reports" error={error}>
      <form className="ops-card ops-toolbar" onSubmit={run}>
        <label>
          Reporting period
          <select name="period">
            {["daily", "monthly", "quarterly", "yearly"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Date within period
          <input
            type="date"
            name="date"
            required
            defaultValue={new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
              new Date(),
            )}
          />
        </label>
        <button disabled={busy}>{busy ? "Generating..." : "Generate report"}</button>
      </form>
      {data && (
        <>
          <div className="ops-grid">
            <div className="ops-card">
              <small>Bookings created</small>
              <h2>{data.bookings}</h2>
              <p>Booking value: {money(data.bookingValue)}</p>
            </div>
            <div className="ops-card">
              <small>Payments currently paid</small>
              <h2>{money(data.collected)}</h2>
              <p>{data.paidCount} payment records</p>
            </div>
          </div>
          <div className="ops-card">
            <h2>Report basis</h2>
            <p>{data.basis}</p>
            <p>
              {new Date(data.start).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} to{" "}
              {new Date(data.end).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}{" "}
              (exclusive), IST
            </p>
            <Fields data={data.counts} />
            <button onClick={download}>Download CSV</button>
          </div>
        </>
      )}
    </Shell>
  );
}
export function AdminSystemHealthPage() {
  const { data, error, refresh } = useRecord("health");
  return (
    <Shell title="System health" error={error}>
      <button onClick={refresh}>Refresh checks</button>
      {!data ? (
        !error && <p role="status">Checking services...</p>
      ) : (
        <>
          <p>Checked at {data.checkedAt}</p>
          <div className="ops-grid">
            <div className="ops-card">
              <h2>Database & authentication</h2>
              <p>Firestore read succeeded in {data.firestoreMs} ms.</p>
              <p>{data.auth}</p>
            </div>
            <div className="ops-card">
              <h2>Transactional email</h2>
              <Badge
                value={
                  data.automaticEmails ? "Automatic emails enabled" : "Automatic emails paused"
                }
              />
              <Fields data={data.emailQueue} />
              <Link to="/admin/mail-templates">Templates and email activity</Link>
            </div>
          </div>
          <div className="ops-card">
            <h2>Scheduled jobs</h2>
            {data.jobs.length ? (
              data.jobs.map((j: Data) => <Fields key={j.name} data={j} />)
            ) : (
              <p>No job heartbeat recorded yet. This is not a successful health check.</p>
            )}
            <p>{data.externalStatus}</p>
          </div>
        </>
      )}
    </Shell>
  );
}
