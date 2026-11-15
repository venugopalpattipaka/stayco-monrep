import { OwnerShell } from "@/layouts/OwnerShell";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  getAvailabilityDays,
  getOwnerCalendarUnits,
  saveAvailabilityDay,
  type OwnerCalendarUnit,
} from "@/services/calendarService";
import { listOwnerProperties } from "@/services/ownerService";
import { useEffect, useState, useMemo } from "react";
import type { AvailabilityDayDocument, OwnerPropertyDraft } from "@/types/firestore";
import { toast } from "sonner";
import {
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Home,
  IndianRupee,
  Info,
  Loader2,
  Lock,
  Moon,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Tag,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import { ICalSyncModal } from "@/components/ICalSyncModal";

const availabilityCache = new Map<string, AvailabilityDayDocument[]>();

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
  const [isSaving, setIsSaving] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [iCalModalOpen, setICalModalOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    void listOwnerProperties(user.uid).then((items) => {
      setProperties(items);
      if (items.length > 0) {
        setPropertyId(items[0].id);
        setUnitId(items[0]?.units?.length ? `${items[0].id}_unit_1_1` : items[0].id);
      }
    });
  }, [user]);

  useEffect(() => {
    if (!propertyId) return;
    void getOwnerCalendarUnits(propertyId)
      .then(setInventoryUnits)
      .catch(() => setInventoryUnits([]));
  }, [propertyId]);

  useEffect(() => {
    if (!propertyId) return;
    const cached = availabilityCache.get(propertyId);
    if (cached) setDays(cached);
    void getAvailabilityDays(propertyId)
      .then((fetchedDays) => {
        availabilityCache.set(propertyId, fetchedDays);
        setDays(fetchedDays);
      })
      .catch(() => {
        if (!cached) setDays([]);
      });
  }, [propertyId]);

  const selectedProperty = properties.find((property) => property.id === propertyId);

  const draftUnitOptions =
    selectedProperty?.units?.flatMap((unit, unitIndex) =>
      Array.from({ length: Math.max(1, unit.quantity) }, (_, quantityIndex) => ({
        id: `${propertyId}_unit_${unitIndex + 1}_${quantityIndex + 1}`,
        name: `${unit.name || `Unit ${unitIndex + 1}`}${unit.quantity > 1 ? ` #${quantityIndex + 1}` : ""}`,
      })),
    ) ?? [{ id: propertyId, name: "Default unit" }];

  const entirePropertyId = `${propertyId}_entire_property`;
  const unitOptions = inventoryUnits.length
    ? [{ id: entirePropertyId, name: "Entire property (all units)" }, ...inventoryUnits]
    : draftUnitOptions;

  const fallbackUnitId = inventoryUnits[0]?.id ?? unitOptions[0]?.id ?? propertyId;
  const activeUnitId = unitOptions.some((unit) => unit.id === unitId) ? unitId : fallbackUnitId;
  const entirePropertySelected = activeUnitId === entirePropertyId;

  const unitDays = useMemo(() => {
    if (entirePropertySelected) {
      return days.filter((item) => inventoryUnits.some((unit) => unit.id === item.unitId));
    }
    return days.filter(
      (item) => item.unitId === activeUnitId || (!item.unitId && activeUnitId === propertyId),
    );
  }, [days, entirePropertySelected, inventoryUnits, activeUnitId, propertyId]);

  const selected = unitDays.find((item) => item.date === date);

  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const monthLabel = calendarMonth.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
  const firstWeekday = new Date(year, month, 1).getDay();
  const monthLength = new Date(year, month + 1, 0).getDate();

  const todayStr = useMemo(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  }, []);

  const calendarCells = useMemo(() => {
    return Array.from({ length: firstWeekday + monthLength }, (_, index) => {
      if (index < firstWeekday) return null;
      const dayNumber = index - firstWeekday + 1;
      const dayDate = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNumber).padStart(2, "0")}`;
      return {
        dayNumber,
        dayDate,
        record: unitDays.find((item) => item.date === dayDate),
        isToday: dayDate === todayStr,
      };
    });
  }, [firstWeekday, monthLength, year, month, unitDays, todayStr]);

  const statusLabel = (status?: string, blockedByHost?: boolean) => {
    if (status === "booked") return "Booked";
    if (blockedByHost || status === "held") return "Blocked";
    return "Available";
  };

  const selectDate = (dayDate: string, record?: AvailabilityDayDocument) => {
    setDate(dayDate);
    setPrice(record?.price ? String(record.price) : "");
    setMinimumStay(record?.minimumStay ? String(record.minimumStay) : "");
    setBookingDetailsName(record?.bookingDetailsName ?? "");
    setBookingPurpose(record?.bookingPurpose ?? "");
  };

  const save = async (status: "available" | "held") => {
    if (!propertyId || !date || selected?.status === "booked") return;
    setIsSaving(true);
    try {
      if (
        inventoryUnits.length &&
        (entirePropertySelected || inventoryUnits.some((unit) => unit.id === activeUnitId))
      ) {
        const targetUnits = entirePropertySelected
          ? inventoryUnits
          : inventoryUnits.filter((unit) => unit.id === activeUnitId);

        await Promise.all(
          targetUnits.map((unit) =>
            saveAvailabilityDay(propertyId, unit.id, date, {
              status,
              price: price ? Number(price) : null,
              minimumStay: minimumStay ? Number(minimumStay) : null,
              bookingDetailsName: bookingDetailsName || null,
              bookingPurpose: bookingPurpose || null,
            }),
          ),
        );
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
      if (status === "held" && saved?.status !== "held") {
        throw new Error("The date could not be blocked.");
      }
      const successMsg =
        status === "held"
          ? `Date ${date} has been blocked from guest booking.`
          : `Date ${date} is now set to available.`;
      toast.success(successMsg);
    } catch (error) {
      const errMsg =
        error instanceof Error ? error.message : "The availability change could not be saved.";
      toast.error(errMsg);
    } finally {
      setIsSaving(false);
    }
  };

  // List of blocked or custom price overrides
  const customOverrides = useMemo(() => {
    return unitDays.filter(
      (item) => item.status === "held" || (item.price && item.price > 0) || item.minimumStay,
    );
  }, [unitDays]);

  return (
    <OwnerShell title="Availability & Rate Calendar">
      <div className="space-y-6">
        {/* Subtitle & Controls Bar */}
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-5">
          {/* Property & Unit Pickers */}
          <div className="grid gap-3 sm:flex sm:flex-wrap sm:items-center">
            {/* Property Selector */}
            <div className="flex items-center gap-2">
              <label htmlFor="calendar-property-select" className="sr-only">
                Select Property
              </label>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Building2 className="h-4 w-4 text-[#1b2e4b]" />
                <span>Property:</span>
              </div>
              <select
                id="calendar-property-select"
                aria-label="Select Property"
                value={propertyId}
                onChange={(event) => {
                  const nextPropertyId = event.target.value;
                  const nextProperty = properties.find((p) => p.id === nextPropertyId);
                  setPropertyId(nextPropertyId);
                  setUnitId(
                    nextProperty?.units?.length ? `${nextPropertyId}_unit_1_1` : nextPropertyId,
                  );
                  setDate("");
                }}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-xs transition hover:bg-white focus:border-[#1b2e4b] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1b2e4b]/10 sm:text-sm"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || "Untitled listing"}
                  </option>
                ))}
              </select>
            </div>

            {/* Unit Selector */}
            <div className="flex items-center gap-2">
              <label htmlFor="calendar-unit-select" className="sr-only">
                Select Unit
              </label>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Home className="h-4 w-4 text-[#1b2e4b]" />
                <span>Unit:</span>
              </div>
              <select
                id="calendar-unit-select"
                aria-label="Select Unit"
                value={activeUnitId}
                onChange={(event) => {
                  setUnitId(event.target.value);
                  setDate("");
                }}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-xs transition hover:bg-white focus:border-[#1b2e4b] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1b2e4b]/10 sm:text-sm"
              >
                {unitOptions.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quick Legend */}
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-200" />
              Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-amber-200" />
              Host Blocked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-rose-200" />
              Booked (Locked)
            </span>
          </div>
        </div>

        {/* 2-Column Responsive Workspace */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Main Column: Calendar Grid (8 cols) */}
          <div className="space-y-4 lg:col-span-8">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              {/* Month Switcher Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-[#1b2e4b]" />
                  <h2 className="text-base font-bold text-slate-900 sm:text-lg">{monthLabel}</h2>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setICalModalOpen(true)}
                    className="mr-1 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition active:scale-98 cursor-pointer"
                    title="Sync with Airbnb, Booking.com, and iCal"
                  >
                    <RefreshCw className="h-3 w-3 text-blue-600" />
                    <span>Sync iCal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalendarMonth(new Date())}
                    className="mr-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() => setCalendarMonth(new Date(year, month - 1, 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() => setCalendarMonth(new Date(year, month + 1, 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Weekday Headers */}
              <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs font-bold uppercase tracking-wider text-slate-400 sm:gap-2">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                  <span key={day} className="py-1">
                    {day}
                  </span>
                ))}
              </div>

              {/* Calendar Grid Cells */}
              <div className="mt-2 grid grid-cols-7 gap-1.5 sm:gap-2">
                {calendarCells.map((cell, index) =>
                  cell ? (
                    <button
                      key={cell.dayDate}
                      type="button"
                      onClick={() => selectDate(cell.dayDate, cell.record)}
                      className={`group relative flex min-h-[68px] flex-col justify-between rounded-xl border p-2 text-left transition sm:min-h-[82px] ${
                        date === cell.dayDate
                          ? "border-[#1b2e4b] bg-blue-50/50 ring-2 ring-[#1b2e4b] ring-offset-1"
                          : cell.record?.status === "booked"
                            ? "border-rose-200 bg-rose-50/60 hover:border-rose-300"
                            : cell.record?.status === "held"
                              ? "border-amber-200 bg-amber-50/60 hover:border-amber-300"
                              : "border-slate-200 bg-emerald-50/20 hover:border-emerald-300 hover:bg-emerald-50/40"
                      }`}
                    >
                      {/* Top row: day number + indicator */}
                      <div className="flex items-center justify-between">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                            cell.isToday
                              ? "bg-[#1b2e4b] text-white"
                              : date === cell.dayDate
                                ? "bg-blue-200 text-[#1b2e4b]"
                                : "text-slate-800"
                          }`}
                        >
                          {cell.dayNumber}
                        </span>

                        {cell.record?.status === "booked" ? (
                          <Lock className="h-3 w-3 text-rose-600" />
                        ) : cell.record?.status === "held" ? (
                          <ShieldAlert className="h-3 w-3 text-amber-600" />
                        ) : null}
                      </div>

                      {/* Bottom status badge / custom price */}
                      <div className="mt-1 space-y-0.5">
                        {cell.record?.price ? (
                          <span className="block truncate text-[10px] font-bold text-slate-700">
                            ₹{cell.record.price}
                          </span>
                        ) : null}
                        <span
                          className={`block truncate text-[10px] font-semibold uppercase tracking-wider ${
                            cell.record?.status === "booked"
                              ? "text-rose-700"
                              : cell.record?.status === "held"
                                ? "text-amber-700"
                                : "text-emerald-700"
                          }`}
                        >
                          {statusLabel(cell.record?.status, cell.record?.blockReason === "owner")}
                        </span>
                      </div>
                    </button>
                  ) : (
                    <div
                      key={`empty-${index}`}
                      className="min-h-[68px] rounded-xl bg-slate-50/40 sm:min-h-[82px]"
                    />
                  ),
                )}
              </div>
            </section>

            {/* Overridden Dates List for quick review */}
            {customOverrides.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    Active Blocks & Custom Pricing Overrides ({customOverrides.length})
                  </h3>
                  <span className="text-xs text-slate-500">For selected unit</span>
                </div>

                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {customOverrides.map((ovr) => (
                    <div
                      key={ovr.id ?? ovr.date}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 font-bold text-slate-900">
                          <Calendar className="h-3.5 w-3.5 text-[#1b2e4b]" />
                          <span>{ovr.date}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              ovr.status === "held"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {ovr.status}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-500">
                          {ovr.price ? `₹${ovr.price}/night` : "Base rate"} ·{" "}
                          {ovr.minimumStay ? `${ovr.minimumStay} min nights` : "Standard stay"}
                        </p>
                        {ovr.bookingPurpose && (
                          <p className="mt-0.5 text-slate-400 italic">“{ovr.bookingPurpose}”</p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => selectDate(ovr.date, ovr)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#1b2e4b] shadow-xs hover:bg-slate-100"
                      >
                        Edit
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right Column: Date Inspector & Control Panel (4 cols) */}
          <div className="space-y-4 lg:col-span-4">
            <div className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#1b2e4b]" />
                  <h3 className="text-sm font-bold text-slate-900">Date Inspector</h3>
                </div>
                {date && (
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#1b2e4b]">
                    {date}
                  </span>
                )}
              </div>

              {!date ? (
                <div className="py-10 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                    <Calendar className="h-6 w-6" />
                  </div>
                  <h4 className="mt-3 text-sm font-bold text-slate-800">No Date Selected</h4>
                  <p className="mx-auto mt-1 max-w-xs text-xs text-slate-500">
                    Click any day on the monthly calendar to block dates, adjust nightly rates, or
                    set minimum stays.
                  </p>
                </div>
              ) : selected?.status === "booked" ? (
                <div className="mt-4 space-y-4">
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                    <div className="flex items-start gap-2">
                      <Lock className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                      <div>
                        <p className="font-bold">Reserved by Confirmed Guest</p>
                        <p className="mt-1 leading-relaxed">
                          This date has an active confirmed booking and cannot be modified or
                          blocked.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <span className="text-slate-500">Date:</span>
                      <span className="font-bold text-slate-900">{date}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 py-1.5">
                      <span className="text-slate-500">Status:</span>
                      <span className="font-bold text-rose-700">Confirmed Booking</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  {/* Status Banner */}
                  <div
                    className={`rounded-xl border p-3 text-xs ${
                      selected?.status === "held"
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800"
                    }`}
                  >
                    <p className="font-bold">
                      Current Status:{" "}
                      {selected?.status === "held" ? "Blocked from Guests" : "Available to Book"}
                    </p>
                    <p className="mt-0.5 text-[11px] opacity-90">
                      {entirePropertySelected
                        ? "Action applies across all inventory units in this property."
                        : `Action applies to: ${unitOptions.find((u) => u.id === activeUnitId)?.name ?? "Unit"}.`}
                    </p>
                  </div>

                  {/* Form Inputs */}
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700">
                        Nightly Price Override (₹)
                      </label>
                      <div className="relative mt-1">
                        <IndianRupee className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={price}
                          onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))}
                          placeholder="Leave blank for base listing rate"
                          className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#1b2e4b] focus:outline-none focus:ring-1 focus:ring-[#1b2e4b]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700">
                        Minimum Nights Requirement
                      </label>
                      <div className="relative mt-1">
                        <Moon className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={minimumStay}
                          onChange={(e) => setMinimumStay(e.target.value.replace(/[^\d]/g, ""))}
                          placeholder="e.g. 2 nights"
                          className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs font-semibold text-slate-900 placeholder-slate-400 focus:border-[#1b2e4b] focus:outline-none focus:ring-1 focus:ring-[#1b2e4b]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700">
                        Reason / Internal Note
                      </label>
                      <input
                        type="text"
                        value={bookingPurpose}
                        onChange={(e) => setBookingPurpose(e.target.value)}
                        placeholder="e.g. Deep cleaning, maintenance, family stay"
                        className="mt-1 w-full rounded-xl border border-slate-300 py-2 px-3 text-xs text-slate-900 placeholder-slate-400 focus:border-[#1b2e4b] focus:outline-none focus:ring-1 focus:ring-[#1b2e4b]"
                      />
                    </div>
                  </div>

                  {/* Operational Action Buttons */}
                  <div className="flex flex-col gap-2 pt-2">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void save("held")}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-amber-600 disabled:opacity-50"
                    >
                      {isSaving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ShieldAlert className="h-3.5 w-3.5" />
                      )}
                      <span>Block Date from Guests</span>
                    </button>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void save("available")}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-800 shadow-xs transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      {isSaving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      )}
                      <span>Make Available / Save Rate</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {iCalModalOpen && selectedProperty && (
          <ICalSyncModal
            propertyId={propertyId}
            propertyName={selectedProperty.name || "StayCo Stay"}
            unitId={activeUnitId}
            unitName={unitOptions.find((u) => u.id === activeUnitId)?.name || "Default Unit"}
            onClose={() => setICalModalOpen(false)}
            onSyncComplete={() => {
              void getAvailabilityDays(propertyId).then(setDays);
            }}
          />
        )}
      </div>
    </OwnerShell>
  );
}

export default OwnerCalendarPage;
