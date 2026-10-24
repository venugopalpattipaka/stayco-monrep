import { FormField } from "@/components/FormField";
import { SearchIcon } from "@/components/icons";
import { publicPropertyRepository } from "@/services/propertyService";
import { searchLocationSuggestions } from "@/services/locationSearch";
import { validateSearchDateRange } from "@/services/availabilityService";
import { defaultSearchFilters } from "@/utils/searchParams";
import type { Property } from "@/types/property";
import type { SearchFilters } from "@/types/property";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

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
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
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
  const [destinationSuggestions, setDestinationSuggestions] = useState<
    DestinationSuggestion[]
  >([]);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const guestPickerRef = useRef<HTMLDivElement>(null);
  const suggestionSourceRef = useRef<Property[] | null>(null);
  const guests = adults + children;
  useEffect(() => {
    const closePicker = (event: MouseEvent) => {
      if (!guestPickerRef.current?.contains(event.target as Node)) setGuestPickerOpen(false);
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
          ...locationSuggestions.map((item) => ({ ...item, kind: "Destination" as const })),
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
    <>
    <form
      className={`relative z-30 ${compact ? "p-0 shadow-none" : "rounded-[28px] p-4 shadow-[0_20px_70px_rgba(27,46,75,0.13)]"} ${compact ? "" : "border border-[var(--color-border)] bg-white/95 backdrop-blur"} ${
        compact ? "" : "sm:p-5"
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
      <div
        className={`${compact ? "gap-2" : "gap-3"} grid md:grid-cols-[1.35fr_0.85fr_0.85fr_0.65fr_auto] md:items-end`}
      >
        <FormField id="stay-destination" label="Destination">
          <div className="relative">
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
                      (index - 1 + destinationSuggestions.length) %
                      destinationSuggestions.length,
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
              aria-autocomplete="list"
              aria-controls="stay-destination-suggestions"
              aria-expanded={destinationFocused && destinationSuggestions.length > 0}
              className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-sm text-[var(--color-charcoal)] outline-none placeholder:text-[var(--color-muted-text)]"
            />
            {destinationFocused && destinationSuggestions.length ? (
              <div
                id="stay-destination-suggestions"
                role="listbox"
                className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-50 overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white py-2 text-left shadow-[0_18px_36px_rgba(27,46,75,0.18)]"
              >
                {destinationSuggestions.map((suggestion, index) => (
                  <button
                    key={suggestion.kind + suggestion.label}
                    type="button"
                    role="option"
                    aria-selected={activeSuggestion === index}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setDestination(suggestion.label);
                      setDestinationFocused(false);
                      setActiveSuggestion(-1);
                    }}
                    className={
                      activeSuggestion === index
                        ? "flex w-full items-start justify-between gap-3 bg-[var(--color-surface)] px-4 py-3 text-left transition"
                        : "flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition hover:bg-[var(--color-surface)]"
                    }
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-[var(--color-navy)]">
                        {suggestion.label}
                      </span>
                      {suggestion.detail ? (
                        <span className="mt-0.5 block truncate text-xs text-[var(--color-muted-text)]">
                          {suggestion.detail}
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--color-muted-text)]">
                      {suggestion.kind}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </FormField>
        <FormField id="stay-check-in" label="Check-in">
          <input
            id="stay-check-in"
            type="date"
            min={today}
            value={checkIn}
            onChange={(event) => {
              const value = event.target.value;
              setDateError("");
              setCheckIn(value && value >= today ? value : "");
              if (checkOut && value && checkOut < value) setCheckOut("");
            }}
            className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-sm text-[var(--color-charcoal)] outline-none"
          />
        </FormField>
        <FormField id="stay-check-out" label="Check-out">
          <input
            id="stay-check-out"
            type="date"
            value={checkOut}
            min={checkIn || today}
            onChange={(event) => {
              const value = event.target.value;
              setDateError("");
              setCheckOut(value && value >= (checkIn || today) ? value : "");
            }}
            className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-sm text-[var(--color-charcoal)] outline-none"
          />
        </FormField>
        <div ref={guestPickerRef} className="relative space-y-2">
          <label
            htmlFor="stay-guests"
            className="block text-sm font-medium text-[var(--color-navy)]"
          >
            Guests
          </label>
          <button
            id="stay-guests"
            type="button"
            onClick={() => setGuestPickerOpen((open) => !open)}
            aria-expanded={guestPickerOpen}
            aria-haspopup="dialog"
            className="focus-ring flex w-full items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-left text-sm font-medium text-[var(--color-charcoal)] outline-none"
          >
            <span>{hasGuestSelection ? guestSummary(adults, children, infants) : "Any"}</span>
            <ChevronDown />
          </button>
          {guestPickerOpen ? (
            <div
              role="dialog"
              aria-label="Choose guests"
              className="absolute right-0 top-[calc(100%+0.5rem)] z-50 max-h-[60dvh] w-80 max-w-[calc(100vw_-_2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-[0_18px_36px_rgba(27,46,75,0.18)]"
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
              <p className="mt-3 text-xs leading-5 text-[var(--color-muted-text)]">
                Infants do not count toward the property guest limit.
              </p>
            </div>
          ) : null}
        </div>
        <button
          type="submit"
          onClick={() => {
            if (checkIn && checkOut && checkOut <= checkIn) {
              setDateError("Check-out must be after check-in.");
            }
          }}
          className="focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[var(--color-amber)] px-5 text-sm font-semibold text-white transition hover:bg-[var(--color-amber-dark)]"
        >
          <SearchIcon />
          Search
        </button>
      </div>
    </form>
    {dateError
      ? createPortal(
          <div
            role="alert"
            aria-live="assertive"
            className="fixed right-4 top-4 z-[1000] flex max-w-[calc(100vw-2rem)] items-start gap-4 rounded-2xl border border-red-200 bg-white px-4 py-3 text-sm font-semibold text-red-700 shadow-[0_18px_45px_rgba(27,46,75,0.2)]"
          >
            <span>{dateError}</span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setDateError("")}
              className="focus-ring -mr-1 -mt-1 rounded-full px-2 text-lg leading-5 text-red-500 hover:bg-red-50"
            >
              ×
            </button>
          </div>,
          document.body,
        )
      : null}
    </>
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
      className={`flex items-center justify-between py-3 ${last ? "" : "border-b border-[var(--color-border)]"}`}
    >
      <div>
        <p className="text-sm font-semibold text-[var(--color-navy)]">{label}</p>
        <p className="mt-0.5 text-xs text-[var(--color-muted-text)]">{detail}</p>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          onClick={onDecrease}
          disabled={!canDecrease}
          className="focus-ring grid size-9 place-items-center rounded-full bg-[var(--color-surface)] text-lg font-medium text-[var(--color-navy)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          -
        </button>
        <span className="w-3 text-center text-sm font-semibold text-[var(--color-navy)]">
          {value}
        </span>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          onClick={onIncrease}
          className="focus-ring grid size-9 place-items-center rounded-full bg-[var(--color-surface)] text-lg font-medium text-[var(--color-navy)]"
        >
          +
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

function ChevronDown() {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className="h-4 w-4 shrink-0 fill-none stroke-current stroke-2"
    >
      <path d="m5 7 5 5 5-5" />
    </svg>
  );
}
