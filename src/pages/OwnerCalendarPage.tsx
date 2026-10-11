import { OwnerShell } from "@/pages/OwnerDashboardPage";
import { useAuth } from "@/features/auth/AuthProvider";
import { getAvailabilityDays, getOwnerCalendarUnits, saveAvailabilityDay, type OwnerCalendarUnit } from "@/services/calendarService";
import { listOwnerProperties } from "@/services/ownerService";
import { useEffect, useState } from "react";
import type { AvailabilityDayDocument, OwnerPropertyDraft } from "@/types/firestore";

export function OwnerCalendarPage() {
  const { user } = useAuth();
  const [properties, setProperties] = useState<OwnerPropertyDraft[]>([]);
  const [propertyId, setPropertyId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [inventoryUnits, setInventoryUnits] = useState<OwnerCalendarUnit[]>([]);
  const [date, setDate] = useState("");
  const [days, setDays] = useState<AvailabilityDayDocument[]>([]);
  const [price, setPrice] = useState("");
  const [minimumStay, setMinimumStay] = useState("");
  const [bookingDetailsName, setBookingDetailsName] = useState("");
  const [bookingPurpose, setBookingPurpose] = useState("");
  const [message, setMessage] = useState("");
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  useEffect(() => {
    if (!user) return;
    void listOwnerProperties(user.uid).then((items) => {
      setProperties(items);
      setPropertyId(items[0]?.id ?? "");
      setUnitId(items[0]?.units?.length ? `${items[0].id}_unit_1_1` : items[0]?.id ?? "");
    });
  }, [user]);
  useEffect(() => {
    if (!propertyId) return;
    void getOwnerCalendarUnits(propertyId).then(setInventoryUnits).catch(() => setInventoryUnits([]));
  }, [propertyId]);
  useEffect(() => {
    if (propertyId)
      void getAvailabilityDays(propertyId)
        .then(setDays)
        .catch(() => setDays([]));
  }, [propertyId]);
  const selectedProperty = properties.find((property) => property.id === propertyId);
  const draftUnitOptions = selectedProperty?.units?.flatMap((unit, unitIndex) =>
    Array.from({ length: Math.max(1, unit.quantity) }, (_, quantityIndex) => ({
      id: `${propertyId}_unit_${unitIndex + 1}_${quantityIndex + 1}`,
      name: `${unit.name || `Unit ${unitIndex + 1}`}${unit.quantity > 1 ? ` #${quantityIndex + 1}` : ""}`,
    })),
  ) ?? [{ id: propertyId, name: "Default unit" }];
  const entirePropertyId = `${propertyId}_entire_property`;
  const unitOptions = inventoryUnits.length
    ? [{ id: entirePropertyId, name: "Entire property" }, ...inventoryUnits]
    : draftUnitOptions;
  const fallbackUnitId = inventoryUnits[0]?.id ?? unitOptions[0]?.id ?? propertyId;
  const activeUnitId = unitOptions.some((unit) => unit.id === unitId) ? unitId : fallbackUnitId;
  const entirePropertySelected = activeUnitId === entirePropertyId;
  const unitDays = entirePropertySelected
    ? days.filter((item) => inventoryUnits.some((unit) => unit.id === item.unitId))
    : days.filter((item) => item.unitId === activeUnitId || (!item.unitId && activeUnitId === propertyId));
  const selected = unitDays.find((item) => item.date === date);
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const monthLabel = calendarMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const firstWeekday = new Date(year, month, 1).getDay();
  const monthLength = new Date(year, month + 1, 0).getDate();
  const calendarCells = Array.from({ length: firstWeekday + monthLength }, (_, index) => {
    if (index < firstWeekday) return null;
    const dayNumber = index - firstWeekday + 1;
    const dayDate = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNumber).padStart(2, "0")}`;
    return { dayNumber, dayDate, record: unitDays.find((item) => item.date === dayDate) };
  });
  const statusLabel = (status?: string, blockedByHost?: boolean) => status === "booked" ? "Booked" : blockedByHost || status === "held" ? "Blocked" : "Available";
  const save = async (status: "available" | "held") => {
    if (!propertyId || !date || selected?.status === "booked") return;
    try {
      if (inventoryUnits.length && (entirePropertySelected || inventoryUnits.some((unit) => unit.id === activeUnitId))) {
        const targetUnits = entirePropertySelected ? inventoryUnits : inventoryUnits.filter((unit) => unit.id === activeUnitId);
        await Promise.all(targetUnits.map((unit) => saveAvailabilityDay(propertyId, unit.id, date, {
          status,
          price: price ? Number(price) : null,
          minimumStay: minimumStay ? Number(minimumStay) : null,
          bookingDetailsName: bookingDetailsName || null,
          bookingPurpose: bookingPurpose || null,
        })));
      } else {
        await saveAvailabilityDay(propertyId, activeUnitId, date, {
          status,
          price: price ? Number(price) : null,
          minimumStay: minimumStay ? Number(minimumStay) : null,
          bookingDetailsName: bookingDetailsName || null,
          bookingPurpose: bookingPurpose || null,
        });
      }
      const refreshed = await getAvailabilityDays(propertyId);
      setDays(refreshed);
      const saved = refreshed.find((item) => item.date === date && item.unitId === activeUnitId);
      if (status === "held" && saved?.status !== "held") throw new Error("The date could not be blocked.");
      setMessage(status === "held" ? "Date blocked and removed from guest availability." : "Date unblocked and updated.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The availability change could not be saved.");
    }
  };
  return (
    <OwnerShell title="Availability calendar">
      <section className="mb-8 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-navy)]">Monthly calendar</h2>
            <p className="mt-1 text-sm text-[var(--color-muted-text)]">{unitOptions.find((unit) => unit.id === activeUnitId)?.name ?? "Unit"} · select a date to manage its availability.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Previous month" onClick={() => setCalendarMonth(new Date(year, month - 1, 1))} className="focus-ring rounded-full border border-[var(--color-border-strong)] px-3 py-2 text-sm font-semibold text-[var(--color-navy)]">‹</button>
            <span className="min-w-32 text-center text-sm font-semibold text-[var(--color-navy)]">{monthLabel}</span>
            <button type="button" aria-label="Next month" onClick={() => setCalendarMonth(new Date(year, month + 1, 1))} className="focus-ring rounded-full border border-[var(--color-border-strong)] px-3 py-2 text-sm font-semibold text-[var(--color-navy)]">›</button>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted-text)] sm:gap-2">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day} className="py-2">{day}</span>)}
          {calendarCells.map((cell, index) => cell ? (
            <button
              key={cell.dayDate}
              type="button"
              onClick={() => { setDate(cell.dayDate); setPrice(cell.record?.price ? String(cell.record.price) : ""); setMinimumStay(cell.record?.minimumStay ? String(cell.record.minimumStay) : ""); setBookingDetailsName(cell.record?.bookingDetailsName ?? ""); setBookingPurpose(cell.record?.bookingPurpose ?? ""); }}
              className={`min-h-16 rounded-xl border p-2 text-left transition hover:brightness-95 sm:min-h-20 ${cell.record?.status === "booked" ? "border-red-200 bg-red-100" : cell.record?.status === "held" ? "border-amber-200 bg-amber-100" : "border-emerald-200 bg-emerald-50"} ${date === cell.dayDate ? "ring-2 ring-[var(--color-navy)] ring-offset-1" : ""}`}
            >
              <span className="text-sm font-semibold text-[var(--color-navy)]">{cell.dayNumber}</span>
              <span className={`mt-2 block text-[10px] font-semibold sm:text-xs ${cell.record?.status === "booked" ? "text-red-700" : cell.record?.status === "held" ? "text-amber-700" : "text-emerald-700"}`}>{statusLabel(cell.record?.status, cell.record?.blockReason === "owner")}</span>
            </button>
          ) : <span key={`empty-${index}`} className="min-h-16 sm:min-h-20" />)}
        </div>
        <div className="mt-5 flex flex-wrap gap-4 text-xs font-semibold text-[var(--color-muted-text)]">
          <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-full bg-red-300" />Booked</span>
          <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-full bg-amber-300" />Blocked</span>
          <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-full bg-emerald-300" />Available</span>
        </div>
      </section>
      <p className="text-sm leading-7 text-[var(--color-muted-text)]">
        Select a day to block it, set a price, or set its minimum stay. Confirmed booking dates are
        visible but locked from editing.
      </p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-[var(--color-navy)]">
          Property
          <select
            value={propertyId}
            onChange={(event) => {
              const nextPropertyId = event.target.value;
              const nextProperty = properties.find((property) => property.id === nextPropertyId);
              setPropertyId(nextPropertyId);
              setUnitId(nextProperty?.units?.length ? `${nextPropertyId}_unit_1_1` : nextPropertyId);
            }}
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
          Unit
          <select
            value={activeUnitId}
            onChange={(event) => setUnitId(event.target.value)}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-sm outline-none"
          >
            {unitOptions.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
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
          Booking Amount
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
          Booking Details Name
          <input
            value={bookingDetailsName}
            onChange={(event) => setBookingDetailsName(event.target.value)}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-sm outline-none"
            placeholder="Optional"
            disabled={selected?.status === "booked"}
          />
        </label>
        <label className="text-sm font-semibold text-[var(--color-navy)]">
          Purpose
          <input
            value={bookingPurpose}
            onChange={(event) => setBookingPurpose(event.target.value)}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-sm outline-none"
            placeholder="e.g. Maintenance or private use"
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
