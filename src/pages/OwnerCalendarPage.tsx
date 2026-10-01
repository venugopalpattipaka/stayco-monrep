import { OwnerShell } from "@/pages/OwnerDashboardPage";
import { useAuth } from "@/features/auth/AuthProvider";
import { getAvailabilityDays, saveAvailabilityDay } from "@/services/calendarService";
import { listOwnerProperties } from "@/services/ownerService";
import { useEffect, useState } from "react";
import type { AvailabilityDayDocument, OwnerPropertyDraft } from "@/types/firestore";

export function OwnerCalendarPage() {
  const { user } = useAuth();
  const [properties, setProperties] = useState<OwnerPropertyDraft[]>([]);
  const [propertyId, setPropertyId] = useState("");
  const [date, setDate] = useState("");
  const [days, setDays] = useState<AvailabilityDayDocument[]>([]);
  const [price, setPrice] = useState("");
  const [minimumStay, setMinimumStay] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!user) return;
    void listOwnerProperties(user.uid).then((items) => {
      setProperties(items);
      setPropertyId(items[0]?.id ?? "");
    });
  }, [user]);
  useEffect(() => {
    if (propertyId)
      void getAvailabilityDays(propertyId)
        .then(setDays)
        .catch(() => setDays([]));
  }, [propertyId]);
  const selected = days.find((item) => item.date === date);
  const save = async (status: "available" | "held") => {
    if (!propertyId || !date || selected?.status === "booked") return;
    await saveAvailabilityDay(propertyId, date, {
      status,
      price: price ? Number(price) : null,
      minimumStay: minimumStay ? Number(minimumStay) : null,
    });
    setDays(await getAvailabilityDays(propertyId));
    setMessage(status === "held" ? "Date blocked." : "Date unblocked and updated.");
  };
  return (
    <OwnerShell title="Availability calendar">
      <p className="text-sm leading-7 text-[var(--color-muted-text)]">
        Select a day to block it, set a price, or set its minimum stay. Confirmed booking dates are
        visible but locked from editing.
      </p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-[var(--color-navy)]">
          Property
          <select
            value={propertyId}
            onChange={(event) => setPropertyId(event.target.value)}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-sm outline-none"
          >
            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.name || "Untitled property"}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold text-[var(--color-navy)]">
          Date
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-sm outline-none"
          />
        </label>
        <label className="text-sm font-semibold text-[var(--color-navy)]">
          Date price
          <input
            inputMode="numeric"
            value={price}
            onChange={(event) => setPrice(event.target.value.replace(/[^\d]/g, ""))}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-sm outline-none"
            placeholder="Optional"
            disabled={selected?.status === "booked"}
          />
        </label>
        <label className="text-sm font-semibold text-[var(--color-navy)]">
          Minimum nights
          <input
            inputMode="numeric"
            value={minimumStay}
            onChange={(event) => setMinimumStay(event.target.value.replace(/[^\d]/g, ""))}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-sm outline-none"
            placeholder="Optional"
            disabled={selected?.status === "booked"}
          />
        </label>
      </div>
      {selected?.status === "booked" ? (
        <p className="mt-5 rounded-xl bg-[var(--color-error-bg)] p-3 text-sm">
          This date has a confirmed booking and cannot be edited.
        </p>
      ) : (
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={() => void save("held")}
            className="focus-ring rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white"
          >
            Block date
          </button>
          <button
            type="button"
            onClick={() => void save("available")}
            className="focus-ring rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
          >
            Unblock / save
          </button>
        </div>
      )}
      {message ? (
        <p role="status" className="mt-5 rounded-xl bg-[var(--color-surface)] p-3 text-sm">
          {message}
        </p>
      ) : null}
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {days.map((day) => (
          <article
            key={day.id}
            className="rounded-xl border border-[var(--color-border)] p-3 text-sm"
          >
            <strong className="text-[var(--color-navy)]">{day.date}</strong>
            <p className="mt-1 text-[var(--color-muted-text)]">
              {day.status} · {day.price ? `₹${day.price}` : "base price"} ·{" "}
              {day.minimumStay ? `${day.minimumStay} nights` : "standard stay"}
            </p>
          </article>
        ))}
      </div>
    </OwnerShell>
  );
}
