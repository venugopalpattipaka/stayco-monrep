import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import { OwnerShell } from "@/pages/OwnerDashboardPage";
import { checkInBooking, decideBookingRequest } from "@/services/bookingService";
import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";

type OwnerBooking = {
  id: string;
  status: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  totalAmount: number;
  bookingReference?: string;
  unitName?: string;
  guestDetails?: {
    fullName?: string;
    email?: string;
    phone?: string;
  };
  checkedIn?: boolean;
};

function formatDate(value?: string) {
  if (!value) return "—";
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(parsed);
}

function statusLabel(status: string, checkedIn?: boolean) {
  if (checkedIn) return "Checked in";
  return status.replace(/_/g, " ");
}

export function OwnerBookingsPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<OwnerBooking[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!firestore || !user) return;
    return onSnapshot(
      query(collection(firestore, "bookings"), where("ownerId", "==", user.uid), orderBy("createdAt", "desc")),
      (snapshot) => setBookings(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as OwnerBooking)),
      (reason) => setError(reason.message),
    );
  }, [user]);

  async function decide(bookingId: string, decision: "accept" | "reject") {
    setBusy(bookingId);
    setError(null);
    try { await decideBookingRequest({ bookingId, decision }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update this booking."); }
    finally { setBusy(null); }
  }

  async function checkIn(bookingId: string) {
    const code = codes[bookingId]?.trim();
    if (!code) { setError("Enter the guest confirmation code first."); return; }
    setBusy(bookingId);
    setError(null);
    try {
      await checkInBooking({ bookingId, code });
      setCodes((current) => ({ ...current, [bookingId]: "" }));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not confirm check-in."); }
    finally { setBusy(null); }
  }

  return (
    <OwnerShell title="Booking requests">
      <p>Review requests, confirmed stays, and guest check-ins in one place.</p>
      {error ? <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
      {bookings.length ? (
        <div className="mt-5 overflow-x-auto rounded-2xl border border-[#d8dce5] bg-white shadow-sm">
          <table className="w-full min-w-0 table-fixed border-collapse text-left text-xs [&_th]:px-2 [&_th]:py-3 [&_td]:break-words [&_td]:px-2 [&_td]:py-3">
            <thead className="bg-[#f7f8fa] text-xs uppercase tracking-wide text-[#667085]"><tr>
              <th className="px-4 py-4 font-semibold">Booking reference</th><th className="px-4 py-4 font-semibold">Unit</th>
              <th className="px-4 py-4 font-semibold">Guest name / status</th><th className="px-4 py-4 font-semibold">Check-in</th>
              <th className="px-4 py-4 font-semibold">Booking amount</th><th className="px-4 py-4 font-semibold">Check-in code</th><th className="px-4 py-4 font-semibold">Controls</th>
            </tr></thead>
            <tbody className="divide-y divide-[#e6e8ed]">
              {bookings.map((booking) => <tr key={booking.id} className="align-top hover:bg-[#fcfcfb]">
                <td className="px-4 py-4"><Link to={`/booking/${booking.id}`} className="font-semibold text-[#1f3155] underline underline-offset-2">{booking.bookingReference ?? booking.id}</Link><p className="mt-1 text-xs text-[#667085]">{formatDate(booking.checkIn)} to {formatDate(booking.checkOut)}</p></td>
                <td className="px-4 py-4 text-[#273653]">{booking.unitName ?? "—"}</td>
                <td className="px-4 py-4"><p className="font-medium text-[#273653]">{booking.guestDetails?.fullName ?? "Guest"}</p><span className="mt-2 inline-flex rounded-full bg-[#f3f0e8] px-3 py-1 text-xs font-semibold capitalize text-[#8b5e00]">{statusLabel(booking.status, booking.checkedIn)}</span></td>
                <td className="whitespace-nowrap px-4 py-4 text-[#273653]">{formatDate(booking.checkIn)}</td>
                <td className="whitespace-nowrap px-4 py-4 font-semibold text-[#273653]">₹{booking.totalAmount.toLocaleString("en-IN")}</td>
                <td className="px-4 py-4">{booking.status === "confirmed" && !booking.checkedIn ? <input value={codes[booking.id] ?? ""} onChange={(event) => setCodes((current) => ({ ...current, [booking.id]: event.target.value }))} placeholder="6 digits" className="w-28 rounded-lg border border-[#d8dce5] px-3 py-2 text-sm outline-none focus:border-[#1f3155]" /> : <span className="text-xs text-[#667085]">{booking.checkedIn ? "Completed" : "Not available"}</span>}</td>
                <td className="px-4 py-4"><div className="flex flex-wrap items-center gap-2"><Link to={`/booking/${booking.id}`} className="font-medium text-[#1f3155] underline underline-offset-2">Details</Link>
                  {booking.status === "requested" ? <><button className="rounded-full border border-[#1f3155] px-3 py-1.5 text-xs" onClick={() => void decide(booking.id, "reject")} disabled={busy === booking.id}>Reject</button><button className="rounded-full bg-[#1f3155] px-3 py-1.5 text-xs text-white" onClick={() => void decide(booking.id, "accept")} disabled={busy === booking.id}>Accept</button></> : null}
                  {booking.status === "confirmed" && !booking.checkedIn ? <button className="rounded-full bg-[#9aa0aa] px-3 py-1.5 text-xs text-white" onClick={() => void checkIn(booking.id)} disabled={busy === booking.id}>Confirm check-in</button> : null}
                </div></td>
              </tr>)}
            </tbody>
          </table>
        </div>
      ) : <div className="mt-5 rounded-2xl border border-dashed border-[#d8dce5] bg-white p-6 text-sm text-[#667085]">No bookings yet.</div>}
    </OwnerShell>
  );
}

function LegacyOwnerBookingsPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<OwnerBooking[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!firestore || !user) return;
    return onSnapshot(
      query(
        collection(firestore, "bookings"),
        where("ownerId", "==", user.uid),
        orderBy("createdAt", "desc"),
      ),
      (snapshot) =>
        setBookings(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as OwnerBooking)),
      (reason) => setError(reason.message),
    );
  }, [user]);
  async function decide(bookingId: string, decision: "accept" | "reject") {
    setBusy(bookingId);
    setError(null);
    try {
      await decideBookingRequest({ bookingId, decision });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The booking could not be updated.");
    } finally {
      setBusy(null);
    }
  }
  async function checkIn(bookingId: string) {
    setBusy(bookingId);
    setError(null);
    try {
      await checkInBooking({ bookingId, code: codes[bookingId] ?? "" });
      setCodes((current) => ({ ...current, [bookingId]: "" }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The guest could not be checked in.");
    } finally {
      setBusy(null);
    }
  }
  return (
    <OwnerShell title="Booking requests">
      <p className="mt-1 max-w-2xl text-sm text-[var(--color-muted-text)]">
        Review requests, confirmed stays, and guest check-ins in one place.
      </p>
      {error ? (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {bookings.length ? (
        <div className="mt-5 overflow-x-auto rounded-2xl border border-[#d8dce5] bg-white shadow-sm">
          <table className="w-full min-w-0 table-fixed border-collapse text-left text-xs [&_th]:px-2 [&_th]:py-3 [&_td]:break-words [&_td]:px-2 [&_td]:py-3">
            <thead className="bg-[#f7f8fa] text-xs uppercase tracking-wide text-[#667085]">
              <tr>
                <th className="px-4 py-4 font-semibold">Booking reference</th>
                <th className="px-4 py-4 font-semibold">Unit</th>
                <th className="px-4 py-4 font-semibold">Guest name / status</th>
                <th className="px-4 py-4 font-semibold">Check-in</th>
                <th className="px-4 py-4 font-semibold">Booking amount</th>
                <th className="px-4 py-4 font-semibold">Check-in code</th>
                <th className="px-4 py-4 font-semibold">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6e8ed]">
          {bookings.map((booking) => (
            <article
              key={booking.id}
              className="rounded-xl border border-[var(--color-border)] bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="font-semibold text-[var(--color-navy)]">
                      {booking.checkIn} to {booking.checkOut}
                    </h2>
                    <span className="rounded-full bg-[var(--color-surface)] px-2.5 py-1 text-xs font-semibold capitalize text-[var(--color-navy)]">
                      {booking.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--color-muted-text)]">
                    {booking.bookingReference ? `${booking.bookingReference} · ` : ""}
                    {booking.guestCount} guests · ₹
                    {Number(booking.totalAmount || 0).toLocaleString("en-IN")}
                  </p>
                </div>
                {booking.status === "requested" ? (
                  <div className="flex gap-2">
                    <button
                      disabled={busy === booking.id}
                      onClick={() => void decide(booking.id, "reject")}
                      className="focus-ring rounded-full border border-[var(--color-border-strong)] px-4 py-2 text-sm font-semibold text-[var(--color-navy)]"
                    >
                      Reject
                    </button>
                    <button
                      disabled={busy === booking.id}
                      onClick={() => void decide(booking.id, "accept")}
                      className="focus-ring rounded-full bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold !text-white"
                    >
                      Accept
                    </button>
                  </div>
                ) : null}
              </div>
              {booking.status === "confirmed" ? (
                <div className="mt-3 border-t border-[var(--color-border)] pt-3">
                  {booking.checkedIn ? (
                    <p className="text-sm font-semibold text-emerald-800">Check-in completed</p>
                  ) : (
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="text-xs font-semibold text-[var(--color-navy)]">
                        Guest confirmation code
                        <input
                          aria-label={`Guest confirmation code for ${booking.bookingReference ?? booking.id}`}
                          inputMode="numeric"
                          maxLength={6}
                          value={codes[booking.id] ?? ""}
                          onChange={(event) =>
                            setCodes((current) => ({
                              ...current,
                              [booking.id]: event.target.value.replace(/\D/g, "").slice(0, 6),
                            }))
                          }
                          placeholder="6 digits"
                          className="focus-ring mt-1 block w-36 rounded-lg border border-[var(--color-border-strong)] px-3 py-2 font-mono tracking-widest"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={busy === booking.id || (codes[booking.id] ?? "").length !== 6}
                        onClick={() => void checkIn(booking.id)}
                        className="focus-ring rounded-full bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold !text-white disabled:opacity-50"
                      >
                        {busy === booking.id ? "Validating..." : "Confirm check-in"}
                      </button>
                    </div>
                  )}
                </div>
              ) : null}
            </article>
          ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-dashed border-[var(--color-border-strong)] bg-white/70 px-5 py-8 text-center">
          <h2 className="font-display text-2xl text-[var(--color-navy)]">
            No booking requests yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--color-muted-text)]">
            New request-to-book stays will appear here for review.
          </p>
        </div>
      )}
    </OwnerShell>
  );
}
