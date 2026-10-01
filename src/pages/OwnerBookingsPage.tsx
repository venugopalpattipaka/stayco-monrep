import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import { OwnerShell } from "@/pages/OwnerDashboardPage";
import { checkInBooking, decideBookingRequest } from "@/services/bookingService";
import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";

type OwnerBooking = {
  id: string;
  status: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  totalAmount: number;
  bookingReference?: string;
  checkedIn?: boolean;
};

export function OwnerBookingsPage() {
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
        <div className="mt-4 grid gap-3">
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
