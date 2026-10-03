import { ErrorState } from "@/components/ErrorState";
import UnitBookingActions from "@/components/UnitBookingActions";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import { formatINR } from "@/utils/format";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

type BookingQuote = {
  nights?: number;
  accommodation?: number;
  cleaningFee?: number;
  extraGuestFee?: number;
  serviceFee?: number;
  taxes?: number;
  discount?: number;
};

type BookingView = {
  bookingReference?: string;
  inventoryVersion?: number;
  unitName?: string;
  id: string;
  status: string;
  paymentStatus?: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  totalAmount: number;
  currency: string;
  bookingMode: string;
  propertyId: string;
  guestDetails?: { fullName?: string; email?: string; phone?: string };
  quote?: BookingQuote;
  checkedIn?: boolean;
};

type BookingProperty = {
  title?: string;
  name?: string;
  city?: string;
  state?: string;
  location?: string;
  address?: string;
  slug?: string;
};

export function BookingDetailsPage() {
  const { bookingId = "" } = useParams();
  const { user } = useAuth();
  const [booking, setBooking] = useState<BookingView | null | undefined>(undefined);
  const [property, setProperty] = useState<BookingProperty | null>(null);
  const [checkInCode, setCheckInCode] = useState<string | null>(null);

  useEffect(() => {
    if (!firestore || !bookingId) return;
    return onSnapshot(
      doc(firestore, "bookings", bookingId),
      (snapshot) =>
        setBooking(
          snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as BookingView) : null,
        ),
      () => setBooking(null),
    );
  }, [bookingId]);

  useEffect(() => {
    if (!firestore || !booking?.propertyId) return;
    void getDoc(doc(firestore, "properties", booking.propertyId))
      .then((snapshot) => {
        setProperty(snapshot.exists() ? (snapshot.data() as BookingProperty) : null);
      })
      .catch(() => setProperty(null));
  }, [booking?.propertyId]);

  useEffect(() => {
    if (!firestore || !bookingId || booking?.status !== "confirmed") return;
    void getDoc(doc(firestore, "bookingCheckInCodes", bookingId))
      .then((snapshot) => {
        setCheckInCode(snapshot.exists() ? String(snapshot.data().code ?? "") : null);
      })
      .catch(() => setCheckInCode(null));
  }, [bookingId, booking?.status]);

  if (!user)
    return (
      <section className="mx-auto max-w-xl px-4 py-8">
        <ErrorState
          title="Sign in to view this booking"
          description="Booking details are private to the guest and host."
        />
      </section>
    );
  if (booking === undefined)
    return (
      <section className="mx-auto max-w-5xl px-4 py-6">
        <LoadingSkeleton className="h-100" />
      </section>
    );
  if (!booking)
    return (
      <section className="mx-auto max-w-xl px-4 py-8">
        <ErrorState
          title="Booking not found"
          description="This booking may no longer be available to your account."
        />
      </section>
    );

  const status = bookingStatus(booking.status);
  const propertyName = property?.title || property?.name || "StayCo booking";
  const location =
    property?.location ||
    [property?.city, property?.state].filter(Boolean).join(", ") ||
    property?.address;
  const nights = booking.quote?.nights ?? nightsBetween(booking.checkIn, booking.checkOut);
  const quoteRows = [
    [nights === 1 ? "1 night" : `${nights} nights`, booking.quote?.accommodation],
    ["Cleaning fee", booking.quote?.cleaningFee],
    ["Extra guest fee", booking.quote?.extraGuestFee],
    ["Commission included in nightly price", booking.quote?.serviceFee],
    ["Taxes", booking.quote?.taxes],
    ["Discount", booking.quote?.discount ? -booking.quote.discount : 0],
  ].filter(([, value]) => typeof value === "number" && value !== 0) as Array<[string, number]>;

  return (
    <section className="mx-auto max-w-5xl px-4 py-6 sm:py-14">
      <Link
        to="/account/bookings"
        className="focus-ring inline-flex text-sm font-semibold text-[var(--color-navy)] hover:underline"
      >
        &larr; All bookings
      </Link>
      {booking.inventoryVersion === 2 && (
        <>
          <p className="mt-4 font-semibold">Unit: {booking.unitName ?? "Individual unit"}</p>
          <UnitBookingActions bookingId={bookingId} status={booking.status} />
        </>
      )}
      <div className="mt-5 overflow-hidden rounded-[32px] border border-[var(--color-border)] bg-white shadow-[0_20px_60px_rgba(27,48,81,0.08)]">
        <div className="bg-[var(--color-navy)] px-6 py-7 text-white sm:px-9 sm:py-8">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
                {status.label}
              </p>
              <h1 className="mt-3 font-display text-4xl sm:text-5xl">{propertyName}</h1>
              {location ? <p className="mt-2 text-sm text-white/70">{location}</p> : null}
            </div>
            <div
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${status.className}`}
            >
              {status.label}
            </div>
          </div>
          <p className="mt-6 text-sm text-white/70">
            Booking reference:{" "}
            <span className="font-semibold text-white">
              {booking.bookingReference || booking.id}
            </span>
          </p>
        </div>

        <div className="grid gap-5 p-4 sm:p-9 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-navy)]">Your stay</h2>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <Summary label="Check-in" value={formatDate(booking.checkIn)} />
              <Summary label="Check-out" value={formatDate(booking.checkOut)} />
              <Summary
                label="Guests"
                value={`${booking.guestCount} guest${booking.guestCount === 1 ? "" : "s"}`}
              />
              <Summary
                label="Booking type"
                value={booking.bookingMode === "instant" ? "Instant booking" : "Request to book"}
              />
            </dl>

            <div className="mt-7 border-t border-[var(--color-border)] pt-6">
              <h2 className="text-lg font-semibold text-[var(--color-navy)]">Guest contact</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Summary
                  label="Guest name"
                  value={booking.guestDetails?.fullName || "Not available"}
                />
                <Summary
                  label="Email"
                  value={booking.guestDetails?.email || user.email || "Not available"}
                />
                <Summary label="Mobile" value={booking.guestDetails?.phone || "Not available"} />
                <Summary label="Payment" value={paymentLabel(booking.paymentStatus)} />
              </div>
            </div>

            {booking.status === "confirmed" ? (
              <div className="mt-7 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-800">
                  Check-in confirmation code
                </p>
                <p className="mt-2 text-sm text-amber-900">
                  Give this code to your host on {formatDate(booking.checkIn)}. The host must enter
                  it to complete check-in.
                </p>
                {booking.checkedIn ? (
                  <p className="mt-3 font-semibold text-emerald-800">Check-in completed</p>
                ) : checkInCode ? (
                  <p className="mt-3 font-mono text-3xl font-bold tracking-[0.3em] text-[var(--color-navy)]">
                    {checkInCode}
                  </p>
                ) : (
                  <p className="mt-3 text-sm text-amber-800">
                    Your code is being prepared. Refresh this page shortly.
                  </p>
                )}
              </div>
            ) : null}

            {property?.slug ? (
              <Link
                to={`/properties/${property.slug}`}
                className="focus-ring mt-7 inline-flex rounded-xl border border-[var(--color-border-strong)] px-4 py-2.5 text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
              >
                View property
              </Link>
            ) : null}
          </div>

          <aside className="rounded-3xl bg-[var(--color-surface)] p-5 sm:p-4">
            <h2 className="text-lg font-semibold text-[var(--color-navy)]">Price summary</h2>
            {quoteRows.length ? (
              <dl className="mt-4 space-y-3 text-sm text-[var(--color-muted-text)]">
                {quoteRows.map(([label, value]) => (
                  <div className="flex items-center justify-between gap-4" key={label}>
                    <dt>{label}</dt>
                    <dd className="font-medium text-[var(--color-navy)]">{formatINR(value)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-4 text-sm leading-6 text-[var(--color-muted-text)]">
                Your final total is shown below.
              </p>
            )}
            <div className="mt-5 flex items-center justify-between border-t border-[var(--color-border)] pt-5">
              <span className="font-semibold text-[var(--color-navy)]">Total</span>
              <span className="font-display text-3xl text-[var(--color-navy)]">
                {formatINR(booking.totalAmount)}
              </span>
            </div>
            {booking.status === "confirmed" ? (
              <button
                type="button"
                onClick={() => window.print()}
                className="focus-ring mt-6 w-full rounded-xl bg-[var(--color-navy)] px-4 py-3 text-sm font-semibold text-white hover:bg-[#29466f]"
              >
                Download confirmation summary
              </button>
            ) : (
              <p className="mt-6 rounded-xl border border-[var(--color-border)] bg-white p-4 text-xs leading-5 text-[var(--color-muted-text)]">
                Your booking status updates here automatically after an owner decision or verified
                payment.
              </p>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[var(--color-border)] bg-white p-4">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--color-amber)]">
        {label}
      </dt>
      <dd className="mt-1.5 break-words text-sm font-medium text-[var(--color-navy)]">{value}</dd>
    </div>
  );
}

function nightsBetween(checkIn: string, checkOut: string) {
  const start = new Date(`${checkIn}T00:00:00Z`).getTime();
  const end = new Date(`${checkOut}T00:00:00Z`).getTime();
  return Math.max(1, Math.round((end - start) / 86_400_000));
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(
        date,
      );
}

function paymentLabel(status?: string) {
  return (
    (
      {
        pending: "Payment pending",
        processing: "Payment processing",
        paid: "Paid",
        failed: "Payment failed",
        refunded: "Refunded",
      } as Record<string, string>
    )[status ?? ""] ?? "Not available"
  );
}

function bookingStatus(status: string) {
  const labels: Record<string, { label: string; className: string }> = {
    requested: { label: "Request sent", className: "border-amber-300 bg-amber-50 text-amber-900" },
    owner_accepted: {
      label: "Accepted - payment needed",
      className: "border-amber-300 bg-amber-50 text-amber-900",
    },
    payment_pending: {
      label: "Payment pending",
      className: "border-amber-300 bg-amber-50 text-amber-900",
    },
    payment_processing: {
      label: "Payment processing",
      className: "border-blue-300 bg-blue-50 text-blue-900",
    },
    confirmed: {
      label: "Confirmed",
      className: "border-emerald-300 bg-emerald-50 text-emerald-900",
    },
    owner_rejected: {
      label: "Request declined",
      className: "border-red-300 bg-red-50 text-red-900",
    },
    expired: { label: "Booking expired", className: "border-slate-300 bg-slate-50 text-slate-700" },
  };
  return (
    labels[status] ?? {
      label: status.replace(/_/g, " "),
      className: "border-white/25 bg-white/10 text-white",
    }
  );
}
