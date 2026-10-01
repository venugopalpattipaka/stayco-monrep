import { useAuth } from "@/features/auth/AuthProvider";
import { AccountShell } from "@/pages/AccountProfilePage";
import { listOwnerProperties } from "@/services/ownerService";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { OwnerPropertyDraft } from "@/types/firestore";
import { firestore } from "@/lib/firebase";
import { collection, getDocs, query, where } from "firebase/firestore";

export function OwnerDashboardPage() {
  const { user } = useAuth();
  const [properties, setProperties] = useState<OwnerPropertyDraft[]>([]);
  const [bookings, setBookings] = useState<
    Array<{
      status: string;
      totalAmount: number;
      checkIn: string;
      checkOut: string;
    }>
  >([]);
  useEffect(() => {
    if (user)
      void listOwnerProperties(user.uid)
        .then(setProperties)
        .catch(() => undefined);
  }, [user]);
  useEffect(() => {
    if (!firestore || !user) return;
    void getDocs(query(collection(firestore, "bookings"), where("ownerId", "==", user.uid)))
      .then((result) =>
        setBookings(
          result.docs.map(
            (item) =>
              item.data() as {
                status: string;
                totalAmount: number;
                checkIn: string;
                checkOut: string;
              },
          ),
        ),
      )
      .catch(() => setBookings([]));
  }, [user]);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const confirmed = bookings.filter((booking) => booking.status === "confirmed");
  const gross = confirmed.reduce((total, booking) => total + booking.totalAmount, 0);
  const commission = Math.round(gross * 0.08);
  return (
    <OwnerShell title="Dashboard">
      <div className="grid gap-4 md:grid-cols-3">
        {[
          ["Properties", String(properties.length), "Manage drafts and review states"],
          [
            "Pending requests",
            String(bookings.filter((booking) => booking.status === "requested").length),
            "Awaiting your decision",
          ],
          [
            "Upcoming check-ins",
            String(confirmed.filter((booking) => booking.checkIn >= today).length),
            "Confirmed arrivals",
          ],
          [
            "Current guests",
            String(
              confirmed.filter((booking) => booking.checkIn <= today && booking.checkOut > today)
                .length,
            ),
            "Active stays",
          ],
          [
            "Upcoming check-outs",
            String(confirmed.filter((booking) => booking.checkOut >= today).length),
            "Confirmed departures",
          ],
          ["Gross booking value", `₹${gross.toLocaleString("en-IN")}`, "Confirmed stays"],
          [
            "Estimated payout",
            `₹${(gross - commission).toLocaleString("en-IN")}`,
            `StayCo commission: ₹${commission.toLocaleString("en-IN")}`,
          ],
        ].map(([label, value, copy]) => (
          <article key={label} className="rounded-2xl bg-[var(--color-surface)] p-5">
            <p className="text-sm text-[var(--color-muted-text)]">{label}</p>
            <p className="mt-2 font-display text-4xl text-[var(--color-navy)]">{value}</p>
            <p className="mt-2 text-xs text-[var(--color-muted-text)]">{copy}</p>
          </article>
        ))}
      </div>
      <Link
        to="/host/properties/new"
        className="focus-ring mt-7 inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white"
      >
        Add a property
      </Link>
    </OwnerShell>
  );
}
export function OwnerShell({ title, children }: { title: string; children: React.ReactNode }) {
  return <AccountShell title={title}>{children}</AccountShell>;
}
