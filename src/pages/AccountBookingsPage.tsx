import { AccountShell } from "@/pages/AccountProfilePage";
import { TableSkeleton } from "@/components/ui/TableSkeleton";
import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import { isNativePlatform } from "@/platform";
import { formatINR } from "@/utils/format";
import { Calendar, ChevronRight, Users } from "lucide-react";
import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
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
  const [filterTab, setFilterTab] = useState<"all" | "active" | "past" | "cancelled">("all");
  const isNative = isNativePlatform();

  const visibleBookings = useMemo(() => {
    if (filterTab === "all") return bookings;
    const activeStatuses = new Set(["requested", "owner_accepted", "payment_processing", "confirmed"]);
    const cancelledStatuses = new Set(["cancelled", "owner_rejected", "expired"]);
    if (filterTab === "active") {
      return bookings.filter((b) => activeStatuses.has(b.status));
    }
    if (filterTab === "cancelled") {
      return bookings.filter((b) => cancelledStatuses.has(b.status));
    }
    return bookings.filter((b) => !activeStatuses.has(b.status) && !cancelledStatuses.has(b.status));
  }, [bookings, filterTab]);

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
      {!isNative && (
        <p className="max-w-2xl text-sm leading-7 text-[var(--color-muted-text)]">
          Track every request and confirmed stay here. Booking updates are reflected automatically.
        </p>
      )}
      <div className={`${isNative ? "mb-3" : "mt-5"} grid grid-cols-4 gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 shadow-2xs`}>
        {[
          { id: "all" as const, label: `All (${bookings.length})` },
          { id: "active" as const, label: "Upcoming" },
          { id: "past" as const, label: "Past" },
          { id: "cancelled" as const, label: "Cancelled" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id)}
            className={`min-h-[40px] rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
              filterTab === tab.id ? "bg-[var(--color-navy)] text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="mt-5 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {loading ? (
        <div className="mt-4">
          <TableSkeleton rows={3} columns={3} />
        </div>
      ) : visibleBookings.length ? (
        <div className={isNative ? "space-y-3" : "mt-7 grid gap-4"}>
          {visibleBookings.map((booking) =>
            isNative ? (
              <Link
                key={booking.id}
                to={`/booking/${booking.id}`}
                aria-label={`View booking for ${booking.propertyName ?? "StayCo booking"}`}
                className="block rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs active:scale-[0.99]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      booking.status === "confirmed"
                        ? "bg-emerald-50 text-emerald-700"
                        : booking.status === "cancelled" || booking.status === "owner_rejected"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {statusLabel(booking.status)}
                  </span>
                  <span className="text-sm font-extrabold text-[var(--color-navy)]">
                    {formatINR(booking.totalAmount)}
                  </span>
                </div>

                <h2 className="mt-2 line-clamp-1 text-base font-extrabold text-slate-900">
                  {booking.propertyName ?? "StayCo booking"}
                </h2>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-[var(--color-amber)]" />
                      {booking.checkIn} → {booking.checkOut}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      {booking.guestCount}
                    </span>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </div>
              </Link>
            ) : (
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
            ),
          )}
        </div>
      ) : (
        <div
          className={
            isNative
              ? "rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center"
              : "mt-7 rounded-[28px] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] p-6 text-center"
          }
        >
          <h2 className={isNative ? "text-lg font-extrabold text-[var(--color-navy)]" : "font-display text-3xl text-[var(--color-navy)]"}>
            {filterTab === "all" ? "No bookings yet" : `No ${filterTab} bookings`}
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-xs sm:text-sm leading-6 text-[var(--color-muted-text)]">
            When you reserve a stay or submit a request, it will appear here with live updates.
          </p>
          <Link
            to="/search"
            className="focus-ring mt-4 inline-flex rounded-full bg-[var(--color-navy)] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white"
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
