import { AccountShell } from "@/pages/AccountProfilePage";
import { TableSkeleton } from "@/components/ui/TableSkeleton";
import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import { formatINR } from "@/utils/format";
import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

type GuestBooking = {
  id: string;
  status: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  totalAmount: number;
  propertyName?: string;
  bookingMode: "instant" | "request";
};

export function AccountBookingsPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<GuestBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!firestore || !user) {
      setLoading(false);
      return;
    }
    return onSnapshot(
      query(
        collection(firestore, "bookings"),
        where("guestId", "==", user.uid),
        orderBy("createdAt", "desc"),
      ),
      (snapshot) => {
        setBookings(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as GuestBooking));
        setLoading(false);
        setError(null);
      },
      (reason) => {
        setError(reason.message);
        setLoading(false);
      },
    );
  }, [user]);

  return (
    <AccountShell title="Bookings">
      <p className="max-w-2xl text-sm leading-7 text-[var(--color-muted-text)]">
        Track every request and confirmed stay here. Booking updates are reflected automatically.
      </p>
      {error ? (
        <p role="alert" className="mt-5 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {loading ? (
        <div className="mt-7">
          <TableSkeleton rows={3} columns={3} />
        </div>
      ) : bookings.length ? (
        <div className="mt-7 grid gap-4">
          {bookings.map((booking) => (
            <Link
              key={booking.id}
              to={`/booking/${booking.id}`}
              className="focus-ring block rounded-2xl border border-[var(--color-border)] bg-white p-5 transition hover:-translate-y-0.5 hover:border-[var(--color-border-strong)] hover:shadow-[0_12px_30px_rgba(27,48,81,0.08)]"
              aria-label={`View booking for ${booking.propertyName ?? "StayCo booking"}`}
            >
              <article className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-amber)]">
                    {statusLabel(booking.status)}
                  </p>
                  <h2 className="mt-2 text-lg font-semibold text-[var(--color-navy)]">
                    {booking.propertyName ?? "StayCo booking"}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--color-muted-text)]">
                    {booking.checkIn} to {booking.checkOut} · {booking.guestCount} guest
                    {booking.guestCount === 1 ? "" : "s"}
                  </p>
                  <p className="mt-2 text-sm font-semibold text-[var(--color-navy)]">
                    {formatINR(booking.totalAmount)}
                  </p>
                </div>
                <span className="rounded-full border border-[var(--color-border-strong)] px-4 py-2 text-sm font-semibold text-[var(--color-navy)]">
                  View booking
                </span>
              </article>
            </Link>
          ))}
        </div>
      ) : (
        <div className="mt-7 rounded-[28px] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] p-6 text-center">
          <h2 className="font-display text-3xl text-[var(--color-navy)]">No bookings yet</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-[var(--color-muted-text)]">
            When you reserve a stay or submit a request, it will appear here with live updates.
          </p>
          <Link
            to="/search"
            className="focus-ring mt-5 inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white"
          >
            Explore stays
          </Link>
        </div>
      )}
    </AccountShell>
  );
}

function statusLabel(status: string) {
  return (
    (
      {
        requested: "Request sent",
        owner_accepted: "Accepted - payment needed",
        payment_processing: "Payment processing",
        confirmed: "Confirmed",
        owner_rejected: "Request declined",
        expired: "Booking expired",
      } as Record<string, string>
    )[status] ?? status.replace(/_/g, " ")
  );
}
