import { FormField } from "@/components/FormField";
import { SearchIcon } from "@/components/icons";
import type { SearchFilters } from "@/types/property";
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

export function SearchBar({
  initialFilters = {},
  initialGuestBreakdown,
  onSearch,
  compact = false,
}: SearchBarProps) {
  const [destination, setDestination] = useState(initialFilters.destination ?? "");
  const [checkIn, setCheckIn] = useState(initialFilters.checkIn ?? "");
  const [checkOut, setCheckOut] = useState(initialFilters.checkOut ?? "");
  const initialGuestCount = initialFilters.guests ?? 0;
  const [adults, setAdults] = useState(
    Math.max(2, initialGuestBreakdown?.adults ?? initialGuestCount),
  );
  const [children, setChildren] = useState(Math.max(0, initialGuestBreakdown?.children ?? 0));
  const [infants, setInfants] = useState(Math.max(0, initialGuestBreakdown?.infants ?? 0));
  const [hasGuestSelection, setHasGuestSelection] = useState(
    initialGuestCount > 0 || Boolean(initialGuestBreakdown),
  );
  const [guestPickerOpen, setGuestPickerOpen] = useState(false);
  const guestPickerRef = useRef<HTMLDivElement>(null);
  const guests = adults + children;
  useEffect(() => {
    const closePicker = (event: MouseEvent) => {
      if (!guestPickerRef.current?.contains(event.target as Node)) setGuestPickerOpen(false);
    };
    document.addEventListener("mousedown", closePicker);
    return () => document.removeEventListener("mousedown", closePicker);
  }, []);
  return (
    <form
      className={`relative z-30 ${compact ? "p-0 shadow-none" : "rounded-[28px] p-4 shadow-[0_20px_70px_rgba(27,46,75,0.13)]"} ${compact ? "" : "border border-[var(--color-border)] bg-white/95 backdrop-blur"} ${
        compact ? "" : "sm:p-5"
      }`}
      onSubmit={(event) => {
        event.preventDefault();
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
          <input
            id="stay-destination"
            value={destination}
            onChange={(event) => setDestination(event.target.value)}
            placeholder="Where would you like to go?"
            className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-sm text-[var(--color-charcoal)] outline-none placeholder:text-[var(--color-muted-text)]"
          />
        </FormField>
        <FormField id="stay-check-in" label="Check-in">
          <input
            id="stay-check-in"
            type="date"
            value={checkIn}
            onChange={(event) => setCheckIn(event.target.value)}
            className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-3 text-sm text-[var(--color-charcoal)] outline-none"
          />
        </FormField>
        <FormField id="stay-check-out" label="Check-out">
          <input
            id="stay-check-out"
            type="date"
            value={checkOut}
            min={checkIn || undefined}
            onChange={(event) => setCheckOut(event.target.value)}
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
          className="focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[var(--color-amber)] px-5 text-sm font-semibold text-white transition hover:bg-[var(--color-amber-dark)]"
        >
          <SearchIcon />
          Search
        </button>
      </div>
    </form>
  );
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
