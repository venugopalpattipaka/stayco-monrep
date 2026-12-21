import { AccountShell } from "@/pages/AccountProfilePage";
import { TableSkeleton } from "@/components/ui/TableSkeleton";
import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import { isNativePlatform } from "@/platform";
import { formatINR } from "@/utils/format";
import {
  extractIndiaTime,
  formatClockTime,
  formatIndiaDateTime,
  indiaTimeZone,
  type TimestampLike,
} from "@/utils/indiaDate";
import { Calendar, ChevronRight, Clock, Users } from "lucide-react";
import { collection, doc, getDoc, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

type GuestBooking = {
  id: string;
  propertyId?: string;
  status: string;
  checkIn: string;
  checkOut: string;
  checkInTime?: string;
  checkOutTime?: string;
  guestCount: number;
  totalAmount: number;
  propertyName?: string;
  propertyTitle?: string;
  createdAt?: TimestampLike;
  cancellationPolicySnapshot?: {
    checkInTime?: string;
    checkOutTime?: string;
  };
  bookingMode: "instant" | "request";
};

type PropertyBookingMeta = {
  title: string;
  checkInTime?: string;
  checkOutTime?: string;
};

const DEFAULT_CHECKIN_TIME = "14:00";
const DEFAULT_CHECKOUT_TIME = "11:00";

const CANCELLED_STATUSES = new Set([
  "cancelled",
  "cancelled_by_guest",
  "cancelled_by_owner",
  "owner_rejected",
  "expired",
  "payment_failed",
  "refund_pending",
  "refunded",
]);

const PRE_CONFIRMATION_STATUSES = new Set([
  "requested",
  "owner_accepted",
  "payment_pending",
  "payment_processing",
]);

export function getIndiaTodayDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: indiaTimeZone }).format(now);
}

function isCheckOutPassed(
  checkOut: string,
  checkOutTime: string | undefined,
  reference: string | Date,
): boolean {
  if (!checkOut) return false;
  if (typeof reference === "string") {
    return checkOut < reference;
  }
  const todayIso = getIndiaTodayDate(reference);
  if (checkOut < todayIso) return true;
  if (checkOut > todayIso) return false;
  const hhmm = extractIndiaTime(checkOutTime) || DEFAULT_CHECKOUT_TIME;
  const checkOutInstant = Date.parse(`${checkOut}T${hhmm}:00+05:30`);
  if (!Number.isFinite(checkOutInstant)) return false;
  return reference.getTime() > checkOutInstant;
}

export function classifyBookingTab(
  booking: Pick<
    GuestBooking,
    "status" | "checkOut" | "checkOutTime" | "cancellationPolicySnapshot"
  >,
  reference: string | Date = getIndiaTodayDate(),
  propertyCheckOutTime?: string,
): "active" | "past" | "cancelled" {
  if (CANCELLED_STATUSES.has(booking.status)) return "cancelled";
  if (booking.status === "completed") return "past";
  const resolvedCheckOutTime =
    booking.cancellationPolicySnapshot?.checkOutTime ||
    booking.checkOutTime ||
    propertyCheckOutTime;
  if (booking.status === "confirmed") {
    return isCheckOutPassed(booking.checkOut, resolvedCheckOutTime, reference) ? "past" : "active";
  }
  if (PRE_CONFIRMATION_STATUSES.has(booking.status)) return "active";
  return isCheckOutPassed(booking.checkOut, resolvedCheckOutTime, reference) ? "past" : "active";
}

export function AccountBookingsPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<GuestBooking[]>([]);
  const [propertyMetaById, setPropertyMetaById] = useState<Record<string, PropertyBookingMeta>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<"all" | "active" | "past" | "cancelled">("all");
  const isNative = isNativePlatform();

  const visibleBookings = useMemo(() => {
    if (filterTab === "all") return bookings;
    const now = new Date();
    return bookings.filter(
      (booking) =>
        classifyBookingTab(
          booking,
          now,
          booking.propertyId ? propertyMetaById[booking.propertyId]?.checkOutTime : undefined,
        ) === filterTab,
    );
  }, [bookings, filterTab, propertyMetaById]);

  useEffect(() => {
    if (!firestore || !user?.uid) {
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
  }, [user?.uid]);

  useEffect(() => {
    if (!firestore) return;
    const missingIds = [
      ...new Set(
        bookings
          .filter((b) => b.propertyId && !(b.propertyId in propertyMetaById))
          .map((b) => b.propertyId as string),
      ),
    ];
    if (missingIds.length === 0) return;

    let active = true;
    void Promise.all(
      missingIds.map(async (propertyId) => {
        try {
          const snap = await getDoc(doc(firestore!, "properties", propertyId));
          const data = snap.exists()
            ? (snap.data() as {
                title?: string;
                name?: string;
                checkIn?: string;
                checkOut?: string;
              })
            : null;
          const meta: PropertyBookingMeta = {
            title: data?.title?.trim() || data?.name?.trim() || "",
            checkInTime: extractIndiaTime(data?.checkIn),
            checkOutTime: extractIndiaTime(data?.checkOut),
          };
          return [propertyId, meta] as const;
        } catch {
          return [propertyId, { title: "" } as PropertyBookingMeta] as const;
        }
      }),
    ).then((entries) => {
      if (!active) return;
      setPropertyMetaById((prev) => {
        const next = { ...prev };
        for (const [id, meta] of entries) {
          if (!(id in next) || meta.title || meta.checkInTime || meta.checkOutTime) {
            next[id] = meta;
          }
        }
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [bookings, propertyMetaById]);

  const resolveBookingTitle = (booking: GuestBooking) =>
    booking.propertyName?.trim() ||
    booking.propertyTitle?.trim() ||
    (booking.propertyId ? propertyMetaById[booking.propertyId]?.title : "") ||
    "StayCo booking";

  const resolveCheckInTimeLabel = (booking: GuestBooking) =>
    formatClockTime(
      booking.cancellationPolicySnapshot?.checkInTime ||
        booking.checkInTime ||
        (booking.propertyId ? propertyMetaById[booking.propertyId]?.checkInTime : undefined) ||
        DEFAULT_CHECKIN_TIME,
    );

  const resolveCheckOutTimeLabel = (booking: GuestBooking) =>
    formatClockTime(
      booking.cancellationPolicySnapshot?.checkOutTime ||
        booking.checkOutTime ||
        (booking.propertyId ? propertyMetaById[booking.propertyId]?.checkOutTime : undefined) ||
        DEFAULT_CHECKOUT_TIME,
    );

  return (
    <AccountShell title="Bookings">
      {!isNative && (
        <p className="max-w-2xl text-sm leading-7 text-[var(--color-muted-text)]">
          Track every request and confirmed stay here. Booking updates are reflected automatically.
        </p>
      )}
      <div
        className={`${isNative ? "mb-3" : "mt-5"} grid grid-cols-4 gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 shadow-2xs`}
      >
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
              filterTab === tab.id
                ? "bg-[var(--color-navy)] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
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
          {visibleBookings.map((booking) => {
            const bookingTitle = resolveBookingTitle(booking);
            const checkInTimeLabel = resolveCheckInTimeLabel(booking);
            const checkOutTimeLabel = resolveCheckOutTimeLabel(booking);
            const bookedAtLabel = formatIndiaDateTime(booking.createdAt);
            return isNative ? (
              <Link
                key={booking.id}
                to={`/booking/${booking.id}`}
                aria-label={`View booking for ${bookingTitle}`}
                className="block rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs active:scale-[0.99]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      booking.status === "confirmed" || booking.status === "completed"
                        ? "bg-emerald-50 text-emerald-700"
                        : CANCELLED_STATUSES.has(booking.status)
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
                  {bookingTitle}
                </h2>
                {bookedAtLabel ? (
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="h-3 w-3 text-slate-400" />
                    Booked {bookedAtLabel}
                  </p>
                ) : null}

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-[var(--color-amber)]" />
                      {booking.checkIn} ({checkInTimeLabel}) → {booking.checkOut} (
                      {checkOutTimeLabel})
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
                aria-label={`View booking for ${bookingTitle}`}
              >
                <article className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-amber)]">
                      {statusLabel(booking.status)}
                    </p>
                    <h2 className="mt-2 text-lg font-semibold text-[var(--color-navy)]">
                      {bookingTitle}
                    </h2>
                    <p className="mt-1 text-sm text-[var(--color-muted-text)]">
                      {booking.checkIn} (from {checkInTimeLabel}) to {booking.checkOut} (until{" "}
                      {checkOutTimeLabel}) · {booking.guestCount} guest
                      {booking.guestCount === 1 ? "" : "s"}
                    </p>
                    {bookedAtLabel ? (
                      <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        <span>Booked {bookedAtLabel}</span>
                      </p>
                    ) : null}
                    <p className="mt-2 text-sm font-semibold text-[var(--color-navy)]">
                      {formatINR(booking.totalAmount)}
                    </p>
                  </div>
                  <span className="rounded-full border border-[var(--color-border-strong)] px-4 py-2 text-sm font-semibold text-[var(--color-navy)]">
                    View booking
                  </span>
                </article>
              </Link>
            );
          })}
        </div>
      ) : (
        <div
          className={
            isNative
              ? "rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center"
              : "mt-7 rounded-[28px] border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface)] p-6 text-center"
          }
        >
          <h2
            className={
              isNative
                ? "text-lg font-extrabold text-[var(--color-navy)]"
                : "font-display text-3xl text-[var(--color-navy)]"
            }
          >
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
        payment_pending: "Payment pending",
        payment_processing: "Payment processing",
        confirmed: "Confirmed",
        completed: "Completed",
        cancelled: "Cancelled",
        cancelled_by_guest: "Cancelled by guest",
        cancelled_by_owner: "Cancelled by host",
        refund_pending: "Refund in progress",
        refunded: "Refunded",
        payment_failed: "Payment failed",
        owner_rejected: "Request declined",
        expired: "Booking expired",
      } as Record<string, string>
    )[status] ?? status.replace(/_/g, " ")
  );
}
