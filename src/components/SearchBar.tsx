import { publicPropertyRepository } from "@/services/propertyService";
import { searchLocationSuggestions } from "@/services/locationSearch";
import { validateSearchDateRange } from "@/services/availabilityService";
import { addIndiaDays } from "@/utils/indiaDate";
import { defaultSearchFilters } from "@/utils/searchParams";
import type { Property, SearchFilters } from "@/types/property";
import {
  AlertCircle,
  Building2,
  Calendar,
  ChevronDown,
  MapPin,
  Minus,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

type SearchBarProps = {
  initialFilters?: Partial<SearchFilters>;
  initialGuestBreakdown?: { adults: number; children: number; infants: number };
  onSearch: (filters: SearchSubmission) => void;
  compact?: boolean;
};

export type SearchSubmission = Pick<
  SearchFilters,
  "destination" | "checkIn" | "checkOut" | "guests"
> & {
  adults: number | null;
  children: number | null;
  infants: number | null;
};

type DestinationSuggestion = {
  label: string;
  detail?: string;
  kind: "Property" | "Destination";
};

export function SearchBar({
  initialFilters = {},
  initialGuestBreakdown,
  onSearch,
  compact = false,
}: SearchBarProps) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());

  const [destination, setDestination] = useState(initialFilters.destination ?? "");
  const [checkIn, setCheckIn] = useState(
    initialFilters.checkIn && initialFilters.checkIn >= today ? initialFilters.checkIn : "",
  );
  const [checkOut, setCheckOut] = useState(
    initialFilters.checkOut && initialFilters.checkOut >= today ? initialFilters.checkOut : "",
  );
  const [dateError, setDateError] = useState("");
  const initialGuestCount = initialFilters.guests ?? 2;
  const [adults, setAdults] = useState(
    Math.max(2, initialGuestBreakdown?.adults ?? initialGuestCount),
  );
  const [children, setChildren] = useState(Math.max(0, initialGuestBreakdown?.children ?? 0));
  const [infants, setInfants] = useState(Math.max(0, initialGuestBreakdown?.infants ?? 0));
  const [hasGuestSelection, setHasGuestSelection] = useState(
    initialGuestCount > 0 || Boolean(initialGuestBreakdown),
  );
  const [guestPickerOpen, setGuestPickerOpen] = useState(false);
  const [destinationFocused, setDestinationFocused] = useState(false);
  const [destinationSuggestions, setDestinationSuggestions] = useState<DestinationSuggestion[]>([]);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const guestPickerRef = useRef<HTMLDivElement>(null);
  const suggestionSourceRef = useRef<Property[] | null>(null);

  const safeNextDay = (isoDate: string) => {
    try {
      return isoDate ? addIndiaDays(isoDate, 1) : "";
    } catch {
      return "";
    }
  };
  const minCheckOutDate = safeNextDay(checkIn && checkIn >= today ? checkIn : today) || today;

  const guests = adults + children;

  useEffect(() => {
    const closePicker = (event: MouseEvent) => {
      if (!guestPickerRef.current?.contains(event.target as Node)) {
        setGuestPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", closePicker);
    return () => document.removeEventListener("mousedown", closePicker);
  }, []);

  useEffect(() => {
    if (!dateError) return;
    const timer = window.setTimeout(() => setDateError(""), 5000);
    return () => window.clearTimeout(timer);
  }, [dateError]);

  useEffect(() => {
    const query = destination.trim().toLowerCase();
    if (!query) {
      setDestinationSuggestions([]);
      setActiveSuggestion(-1);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const source =
          suggestionSourceRef.current ??
          (
            await publicPropertyRepository.search({
              ...defaultSearchFilters,
              destination: "",
            })
          ).items;
        suggestionSourceRef.current = source;
        const locationSuggestions = await searchLocationSuggestions(query);
        const propertySuggestions = buildDestinationSuggestions(source, query);
        const merged = [
          ...locationSuggestions.map((item) => ({
            ...item,
            kind: "Destination" as const,
          })),
          ...propertySuggestions,
        ];
        const seen = new Set<string>();
        setDestinationSuggestions(
          merged
            .filter((item) => {
              const key = item.kind + ":" + item.label.toLowerCase();
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            })
            .slice(0, 7),
        );
        setActiveSuggestion(-1);
      } catch {
        setDestinationSuggestions([]);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [destination]);

  return (
    <form
      className={`relative z-30 transition-all ${
        compact
          ? "p-0 shadow-none"
          : "rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-sm sm:p-5 backdrop-blur-xs"
      }`}
      onSubmit={(event) => {
        event.preventDefault();
        const searchDateError = validateSearchDateRange(checkIn, checkOut, today);
        if (searchDateError) {
          setDateError(searchDateError);
          return;
        }
        setDateError("");
        onSearch({
          destination,
          checkIn,
          checkOut,
          guests: hasGuestSelection ? guests : null,
          adults: hasGuestSelection ? adults : null,
          children: hasGuestSelection ? children : null,
          infants: hasGuestSelection ? infants : null,
        });
      }}
    >
      {dateError ? (
        <div
          role="alert"
          aria-live="assertive"
          className="absolute left-4 right-4 top-[calc(100%+0.75rem)] z-50 flex items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50/95 px-4 py-3 text-sm font-semibold text-red-800 shadow-lg backdrop-blur-xs"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{dateError}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setDateError("")}
            className="inline-flex h-5 w-5 items-center justify-center rounded-full text-red-500 outline-none hover:bg-red-100 hover:text-red-700 focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <div
        className={`${
          compact ? "gap-2.5" : "gap-3"
        } grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.3fr_0.85fr_0.85fr_0.8fr_auto] md:items-end`}
      >
        {/* Destination Field */}
        <div className="min-w-0 space-y-1.5 md:col-span-2 lg:col-span-1">
          <label
            htmlFor="stay-destination"
            className="block text-xs font-bold uppercase tracking-wider text-slate-600"
          >
            Destination
          </label>
          <div className="relative">
            <div className="relative flex items-center rounded-xl border border-slate-200 bg-slate-50/70 transition-all hover:bg-slate-50 focus-within:border-[#1b2e4b] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1b2e4b]/15">
              <MapPin className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
              <input
                id="stay-destination"
                value={destination}
                onFocus={() => setDestinationFocused(true)}
                onBlur={() => window.setTimeout(() => setDestinationFocused(false), 120)}
                onKeyDown={(event) => {
                  if (!destinationSuggestions.length) return;
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setActiveSuggestion((index) => (index + 1) % destinationSuggestions.length);
                  } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setActiveSuggestion(
                      (index) =>
                        (index - 1 + destinationSuggestions.length) % destinationSuggestions.length,
                    );
                  } else if (event.key === "Enter" && activeSuggestion >= 0) {
                    event.preventDefault();
                    setDestination(destinationSuggestions[activeSuggestion].label);
                    setDestinationFocused(false);
                    setActiveSuggestion(-1);
                  } else if (event.key === "Escape") {
                    setDestinationFocused(false);
                    setActiveSuggestion(-1);
                  }
                }}
                onChange={(event) => setDestination(event.target.value)}
                placeholder="Where would you like to go?"
                role="combobox"
                aria-autocomplete="list"
                aria-controls="stay-destination-suggestions"
                aria-expanded={destinationFocused && destinationSuggestions.length > 0}
                className="w-full bg-transparent py-2.5 pl-9.5 pr-8 text-sm text-slate-900 outline-none placeholder:text-slate-400"
              />
              {destination && (
                <button
                  type="button"
                  aria-label="Clear destination"
                  onClick={() => setDestination("")}
                  className="absolute right-2.5 flex h-5 w-5 items-center justify-center rounded-full text-slate-400 outline-none hover:bg-slate-200/60 hover:text-slate-600 focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Destination Autocomplete Suggestions */}
            {destinationFocused && destinationSuggestions.length > 0 && (
              <div
                id="stay-destination-suggestions"
                role="listbox"
                className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white/98 py-1.5 shadow-xl backdrop-blur-md"
              >
                <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Suggestions
                </div>
                {destinationSuggestions.map((suggestion, index) => {
                  const isSelected = activeSuggestion === index;
                  return (
                    <button
                      key={suggestion.kind + suggestion.label}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setDestination(suggestion.label);
                        setDestinationFocused(false);
                        setActiveSuggestion(-1);
                      }}
                      className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors outline-none ${
                        isSelected
                          ? "bg-slate-100 text-slate-900"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            suggestion.kind === "Property"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {suggestion.kind === "Property" ? (
                            <Building2 className="h-4 w-4" />
                          ) : (
                            <MapPin className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-slate-900">
                            {suggestion.label}
                          </span>
                          {suggestion.detail && (
                            <span className="block truncate text-xs text-slate-500">
                              {suggestion.detail}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                          suggestion.kind === "Property"
                            ? "bg-amber-100/70 text-amber-800"
                            : "bg-blue-100/70 text-blue-800"
                        }`}
                      >
                        {suggestion.kind}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Check-in and Check-out Grid Container: 2-cols on mobile & tablet, contents on desktop */}
        <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 md:col-span-2 lg:contents">
          {/* Check-in Field */}
          <div className="min-w-0 space-y-1.5">
            <label
              htmlFor="stay-check-in"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600"
            >
              Check-in
            </label>
            <div className="relative flex min-h-[42px] items-center rounded-xl border border-slate-200 bg-slate-50/70 transition-all hover:bg-slate-50 focus-within:border-[#1b2e4b] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1b2e4b]/15">
              <Calendar className="pointer-events-none absolute left-3 hidden h-4 w-4 text-slate-400 sm:block" />
              <input
                id="stay-check-in"
                type="date"
                min={today}
                value={checkIn}
                onChange={(event) => {
                  const value = event.target.value;
                  setCheckIn(value);
                  setDateError(validateSearchDateRange(value, checkOut, today) ?? "");
                }}
                className="w-full min-w-0 cursor-pointer bg-transparent px-2 py-2.5 text-xs text-slate-900 outline-none sm:pl-9.5 sm:pr-2.5 sm:text-sm"
              />
            </div>
          </div>

          {/* Check-out Field */}
          <div className="min-w-0 space-y-1.5">
            <label
              htmlFor="stay-check-out"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600"
            >
              Check-out
            </label>
            <div className="relative flex min-h-[42px] items-center rounded-xl border border-slate-200 bg-slate-50/70 transition-all hover:bg-slate-50 focus-within:border-[#1b2e4b] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1b2e4b]/15">
              <Calendar className="pointer-events-none absolute left-3 hidden h-4 w-4 text-slate-400 sm:block" />
              <input
                id="stay-check-out"
                type="date"
                value={checkOut}
                min={minCheckOutDate}
                onChange={(event) => {
                  const value = event.target.value;
                  setCheckOut(value);
                  setDateError(validateSearchDateRange(checkIn, value, today) ?? "");
                }}
                className="w-full min-w-0 cursor-pointer bg-transparent px-2 py-2.5 text-xs text-slate-900 outline-none sm:pl-9.5 sm:pr-2.5 sm:text-sm"
              />
            </div>
          </div>
        </div>

        {/* Guests Field */}
        <div ref={guestPickerRef} className="relative min-w-0 space-y-1.5">
          <label
            htmlFor="stay-guests"
            className="block text-xs font-bold uppercase tracking-wider text-slate-600"
          >
            Guests
          </label>
          <div className="relative flex items-center rounded-xl border border-slate-200 bg-slate-50/70 transition-all hover:bg-slate-50 focus-within:border-[#1b2e4b] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1b2e4b]/15">
            <Users className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
            <button
              id="stay-guests"
              type="button"
              onClick={() => setGuestPickerOpen((open) => !open)}
              aria-expanded={guestPickerOpen}
              aria-haspopup="dialog"
              className="flex w-full items-center justify-between py-2.5 pl-9.5 pr-3 text-left text-sm font-medium text-slate-800 outline-none"
            >
              <span className="truncate">
                {hasGuestSelection ? guestSummary(adults, children, infants) : "Any"}
              </span>
              <ChevronDown
                className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
                  guestPickerOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>

          {/* Guest Stepper Modal */}
          {guestPickerOpen ? (
            <div
              role="dialog"
              aria-label="Choose guests"
              className="absolute right-0 top-[calc(100%+0.5rem)] z-50 max-h-[60dvh] w-80 max-w-[calc(100vw_-_2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-4 shadow-xl"
            >
              <GuestStepper
                label="Adults"
                detail="Ages 13 or above"
                value={adults}
                onDecrease={() => {
                  setAdults((value) => Math.max(2, value - 1));
                  setHasGuestSelection(true);
                }}
                onIncrease={() => {
                  setAdults((value) => value + 1);
                  setHasGuestSelection(true);
                }}
                canDecrease={adults > 2}
              />
              <GuestStepper
                label="Children"
                detail="Ages 2-12"
                value={children}
                onDecrease={() => {
                  setChildren((value) => Math.max(0, value - 1));
                  setHasGuestSelection(true);
                }}
                onIncrease={() => {
                  setChildren((value) => value + 1);
                  setHasGuestSelection(true);
                }}
                canDecrease={children > 0}
              />
              <GuestStepper
                label="Infants"
                detail="Under 2"
                value={infants}
                onDecrease={() => {
                  setInfants((value) => Math.max(0, value - 1));
                  setHasGuestSelection(true);
                }}
                onIncrease={() => {
                  setInfants((value) => value + 1);
                  setHasGuestSelection(true);
                }}
                canDecrease={infants > 0}
                last
              />
              <p className="mt-3 rounded-lg bg-slate-50 p-2 text-xs leading-relaxed text-slate-500">
                Infants do not count toward the property guest limit.
              </p>
            </div>
          ) : null}
        </div>

        {/* Search Submit Button */}
        <button
          type="submit"
          onClick={() => {
            if (checkIn && checkOut && checkOut <= checkIn) {
              setDateError("Check-out must be after check-in.");
            }
          }}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-6 text-sm font-semibold text-white shadow-xs outline-none transition-all duration-200 hover:bg-[#243d64] hover:shadow-sm focus-visible:ring-2 focus-visible:ring-[#1b2e4b] focus-visible:ring-offset-2 active:scale-95 lg:w-auto"
        >
          <Search className="h-4 w-4" />
          <span>Search</span>
        </button>
      </div>
    </form>
  );
}

function buildDestinationSuggestions(properties: Property[], query: string) {
  const candidates: DestinationSuggestion[] = [];
  const seen = new Set<string>();
  for (const property of properties) {
    const location = property.location?.trim();
    const region = property.region?.trim();
    const options: DestinationSuggestion[] = [
      { label: property.title, detail: location, kind: "Property" },
      {
        label: location?.split(",")[0]?.trim() ?? "",
        detail: region,
        kind: "Destination",
      },
      { label: region ?? "", detail: "Destination", kind: "Destination" },
    ];
    for (const suggestion of options) {
      const key = suggestion.kind + ":" + suggestion.label.toLowerCase();
      const searchable = (suggestion.label + " " + (suggestion.detail ?? "")).toLowerCase();
      if (!suggestion.label || seen.has(key) || !searchable.includes(query)) continue;
      seen.add(key);
      candidates.push(suggestion);
    }
  }
  return candidates
    .sort((a, b) => {
      const aStarts = a.label.toLowerCase().startsWith(query) ? 0 : 1;
      const bStarts = b.label.toLowerCase().startsWith(query) ? 0 : 1;
      return aStarts - bStarts || a.label.localeCompare(b.label);
    })
    .slice(0, 7);
}

function GuestStepper({
  label,
  detail,
  value,
  onDecrease,
  onIncrease,
  canDecrease,
  last = false,
}: {
  label: string;
  detail: string;
  value: number;
  onDecrease: () => void;
  onIncrease: () => void;
  canDecrease: boolean;
  last?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between py-3 ${
        last ? "" : "border-b border-slate-100"
      }`}
    >
      <div>
        <p className="text-sm font-semibold text-slate-900">{label}</p>
        <p className="text-xs text-slate-500">{detail}</p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          onClick={onDecrease}
          disabled={!canDecrease}
          title={!canDecrease ? `Minimum ${label.toLowerCase()} reached` : undefined}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 outline-none transition hover:border-slate-300 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-slate-50 active:scale-95"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="w-5 text-center text-sm font-bold text-slate-900">{value}</span>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          onClick={onIncrease}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 outline-none transition hover:border-slate-300 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-[#1b2e4b] active:scale-95"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function guestSummary(adults: number, children: number, infants: number) {
  const parts = [`${adults} adult${adults === 1 ? "" : "s"}`];
  if (children) parts.push(`${children} child${children === 1 ? "" : "ren"}`);
  if (infants) parts.push(`${infants} infant${infants === 1 ? "" : "s"}`);
  return parts.join(", ");
}

export default SearchBar;
