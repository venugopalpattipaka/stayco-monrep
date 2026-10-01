import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import { OwnerShell } from "@/pages/OwnerDashboardPage";
import { collection, getDocs, query, where } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";

type OwnerBooking = {
  status?: string;
  totalAmount?: number;
  checkIn?: string;
  checkOut?: string;
};

export function OwnerEarningsPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<OwnerBooking[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!firestore || !user) return;
    void getDocs(query(collection(firestore, "bookings"), where("ownerId", "==", user.uid)))
      .then((result) => setBookings(result.docs.map((item) => item.data() as OwnerBooking)))
      .catch(() => setError("Earnings are temporarily unavailable. Please try again."));
  }, [user]);

  const confirmed = useMemo(
    () => bookings.filter((booking) => booking.status === "confirmed"),
    [bookings],
  );
  const gross = confirmed.reduce((total, booking) => total + Number(booking.totalAmount ?? 0), 0);
  const commission = Math.round(gross * 0.08);
  const payout = gross - commission;

  return (
    <OwnerShell title="Earnings">
      <p className="max-w-2xl text-sm leading-6 text-[var(--color-muted-text)]">
        Confirmed booking totals are shown here. Final payouts remain subject to the published StayCo
        commission and payout schedule.
      </p>
      {error ? (
        <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {[
          ["Gross booking value", gross],
          ["StayCo commission", commission],
          ["Estimated payout", payout],
        ].map(([label, value]) => (
          <article key={label} className="rounded-2xl bg-[var(--color-surface)] p-5">
            <p className="text-sm text-[var(--color-muted-text)]">{label}</p>
            <p className="mt-2 font-display text-3xl text-[var(--color-navy)]">
              ₹{Number(value).toLocaleString("en-IN")}
            </p>
          </article>
        ))}
      </div>
      <p className="mt-5 text-xs text-[var(--color-muted-text)]">
        {confirmed.length} confirmed booking{confirmed.length === 1 ? "" : "s"} included.
      </p>
    </OwnerShell>
  );
}

export default OwnerEarningsPage;
