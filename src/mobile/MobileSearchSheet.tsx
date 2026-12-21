import {
  fallbackServiceCities,
  getEnabledServiceCities,
  type ServiceCity,
} from "@/services/serviceCityService";
import { validateSearchDateRange } from "@/services/availabilityService";
import { addIndiaDays, indiaTimeZone } from "@/utils/indiaDate";
import { defaultSearchFilters, filtersToSearchParams } from "@/utils/searchParams";
import { Calendar, MapPin, Minus, Navigation, Plus, Search, Users, X } from "lucide-react";
import { useEffect, useState } from "react";

type MobileSearchSheetProps = {
  open: boolean;
  initialDestination?: string;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialAdults?: number;
  initialChildren?: number;
  initialInfants?: number;
  onClose: () => void;
  onSubmit: (queryString: string) => void;
};

export function MobileSearchSheet({
  open,
  initialDestination = "",
  initialCheckIn = "",
  initialCheckOut = "",
  initialAdults = 2,
  initialChildren = 0,
  initialInfants = 0,
  onClose,
  onSubmit,
}: MobileSearchSheetProps) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: indiaTimeZone,
  }).format(new Date());
  const [destination, setDestination] = useState(initialDestination);
  const [checkIn, setCheckIn] = useState(initialCheckIn);
  const [checkOut, setCheckOut] = useState(initialCheckOut);
  const [adults, setAdults] = useState(initialAdults);
  const [children, setChildren] = useState(initialChildren);
  const [infants, setInfants] = useState(initialInfants);
  const [cities, setCities] = useState<ServiceCity[]>(fallbackServiceCities);
  const [dateError, setDateError] = useState("");

  useEffect(() => {
    if (!open) return;
    setDestination(initialDestination);
    setCheckIn(initialCheckIn);
    setCheckOut(initialCheckOut);
    setAdults(initialAdults);
    setChildren(initialChildren);
    setInfants(initialInfants);
    setDateError("");
    void getEnabledServiceCities()
      .then((loaded) => {
        if (loaded.length > 0) setCities(loaded.filter((c) => c.enabled));
      })
      .catch(() => undefined);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    open,
    initialDestination,
    initialCheckIn,
    initialCheckOut,
    initialAdults,
    initialChildren,
    initialInfants,
    onClose,
  ]);

  if (!open) return null;

  const setTonight = () => {
    const start = today;
    const end = addIndiaDays(start, 1);
    setCheckIn(start);
    setCheckOut(end);
    setDateError("");
  };

  const setThisWeekend = () => {
    const now = new Date();
    const day = now.getDay(); // 0=Sun..6=Sat
    const daysToFriday = (5 - day + 7) % 7;
    const fri = addIndiaDays(today, daysToFriday);
    const sun = addIndiaDays(fri, 2);
    setCheckIn(fri);
    setCheckOut(sun);
    setDateError("");
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (checkIn || checkOut) {
      const check = validateSearchDateRange(checkIn, checkOut, today);
      if (check) {
        setDateError(check);
        return;
      }
    }
    const guests = adults + children;
    const params = filtersToSearchParams({
      ...defaultSearchFilters,
      destination: destination.trim(),
      checkIn,
      checkOut,
      guests,
    });
    if (adults) params.set("adults", String(adults));
    if (children) params.set("children", String(children));
    if (infants) params.set("infants", String(infants));
    onSubmit(params.toString());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Search stays"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-[#fffdf9] px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-2xl"
      >
        <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-slate-300" />

        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[var(--color-navy)]">Find your stay</h2>
            <p className="text-xs text-slate-500">Villas, farmhouses & private retreats</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="grid h-9 w-9 place-items-center rounded-full border border-slate-200 bg-white text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Destination input + Quick destinations */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <label
            htmlFor="mobile-destination-input"
            className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500"
          >
            <MapPin className="h-3.5 w-3.5 text-[var(--color-amber)]" />
            <span>Where are you going?</span>
          </label>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              id="mobile-destination-input"
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="City, region or property name..."
              className="w-full bg-transparent text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400"
            />
            {destination ? (
              <button
                type="button"
                onClick={() => setDestination("")}
                aria-label="Clear destination"
                className="text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setDestination("Near me")}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                destination.toLowerCase() === "near me"
                  ? "bg-[var(--color-navy)] text-white"
                  : "border border-slate-200 bg-slate-50 text-[var(--color-navy)]"
              }`}
            >
              <Navigation className="h-3 w-3" />
              <span>Near Me</span>
            </button>
            {cities.map((city) => {
              const selected = destination.toLowerCase() === city.name.toLowerCase();
              return (
                <button
                  key={city.key}
                  type="button"
                  onClick={() => setDestination(city.name)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    selected
                      ? "bg-[var(--color-navy)] text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  {city.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dates picker + Quick chips */}
        <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Calendar className="h-3.5 w-3.5 text-[var(--color-amber)]" />
              <span>Select dates</span>
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={setTonight}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 active:bg-slate-100"
              >
                Tonight
              </button>
              <button
                type="button"
                onClick={setThisWeekend}
                className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-[var(--color-amber)] active:bg-amber-100"
              >
                Weekend
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="block text-[10px] font-bold uppercase text-slate-500">Check-in</span>
              <input
                type="date"
                min={today}
                value={checkIn}
                onChange={(e) => {
                  const value = e.target.value;
                  setCheckIn(value);
                  setDateError(validateSearchDateRange(value, checkOut, today) ?? "");
                }}
                className="mt-0.5 w-full bg-transparent text-xs font-semibold text-slate-900 outline-none"
              />
            </label>
            <label className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="block text-[10px] font-bold uppercase text-slate-500">
                Check-out
              </span>
              <input
                type="date"
                min={(() => {
                  try {
                    return addIndiaDays(checkIn && checkIn >= today ? checkIn : today, 1);
                  } catch {
                    return today;
                  }
                })()}
                value={checkOut}
                onChange={(e) => {
                  const value = e.target.value;
                  setCheckOut(value);
                  setDateError(validateSearchDateRange(checkIn, value, today) ?? "");
                }}
                className="mt-0.5 w-full bg-transparent text-xs font-semibold text-slate-900 outline-none"
              />
            </label>
          </div>
          {dateError ? (
            <p role="alert" className="mt-2 text-xs font-medium text-red-600">
              {dateError}
            </p>
          ) : null}
        </div>

        {/* Guests */}
        <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <span className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Users className="h-3.5 w-3.5 text-[var(--color-amber)]" />
            <span>Guests</span>
          </span>
          <div className="space-y-2.5">
            <StepperRow
              label="Adults"
              sub="Ages 13+"
              value={adults}
              min={1}
              max={30}
              onChange={setAdults}
            />
            <StepperRow
              label="Children"
              sub="Ages 2–12"
              value={children}
              min={0}
              max={15}
              onChange={setChildren}
            />
            <StepperRow
              label="Infants"
              sub="Under 2"
              value={infants}
              min={0}
              max={10}
              onChange={setInfants}
            />
          </div>
        </div>

        <div className="mt-4 flex gap-2.5">
          <button
            type="button"
            onClick={() => {
              setDestination("");
              setCheckIn("");
              setCheckOut("");
              setAdults(2);
              setChildren(0);
              setInfants(0);
              setDateError("");
            }}
            className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-xs font-bold text-slate-600"
          >
            Reset
          </button>
          <button
            type="submit"
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--color-navy)] py-3.5 text-sm font-bold text-white shadow-md active:scale-[0.99]"
          >
            <Search className="h-4 w-4" />
            <span>Explore Stays</span>
          </button>
        </div>
      </form>
    </div>
  );
}

function StepperRow({
  label,
  sub,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  sub: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm font-semibold text-slate-900">{label}</p>
        <p className="text-[11px] text-slate-500">{sub}</p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`Decrease ${label}`}
          className="grid h-8 w-8 place-items-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 disabled:opacity-40"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="w-5 text-center text-sm font-bold text-slate-900">{value}</span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={`Increase ${label}`}
          className="grid h-8 w-8 place-items-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export default MobileSearchSheet;
