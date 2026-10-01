import type { PropertyType, SearchFilters } from "@/types/property";
import { propertyTypes } from "@/types/property";
import { useState } from "react";

const amenityOptions = ["Wi-Fi", "Pool", "Kitchen", "Parking", "Air conditioning", "Heater"];
type Props = {
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
  onClear: () => void;
};

const numberFrom = (value: string) => (value ? Number(value) : null);

export function SearchFiltersPanel({ filters, onChange, onClear }: Props) {
  const [customAmenity, setCustomAmenity] = useState("");
  const update = <Key extends keyof SearchFilters>(key: Key, value: SearchFilters[Key]) =>
    onChange({ ...filters, [key]: value });
  const toggle = <Value,>(values: Value[], value: Value) =>
    values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl text-[var(--color-navy)]">Filters</h2>
        <p className="mt-1 text-xs text-[var(--color-muted-text)]">Refine your stay</p>
      </div>
      <fieldset>
        <legend className="text-sm font-semibold text-[var(--color-navy)]">Property type</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {propertyTypes.map((type) => (
            <label
              key={type}
              className={`cursor-pointer rounded-full border px-3 py-2 text-sm ${
                filters.types.includes(type)
                  ? "border-[var(--color-navy)] bg-[var(--color-navy)] text-white"
                  : "border-[var(--color-border-strong)] text-[var(--color-navy)]"
              }`}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={filters.types.includes(type)}
                onChange={() => update("types", toggle<string>(filters.types, type))}
              />
              {type}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold text-[var(--color-navy)]">
          Min price
          <input
            aria-label="Minimum nightly price"
            inputMode="numeric"
            value={filters.minPrice ?? ""}
            onChange={(event) => update("minPrice", numberFrom(event.target.value))}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-normal outline-none"
            placeholder="₹ per night"
          />
        </label>
        <label className="text-sm font-semibold text-[var(--color-navy)]">
          Max price
          <input
            aria-label="Maximum nightly price"
            inputMode="numeric"
            value={filters.maxPrice ?? ""}
            onChange={(event) => update("maxPrice", numberFrom(event.target.value))}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-normal outline-none"
            placeholder="₹ per night"
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold text-[var(--color-navy)]">
          Bedrooms
          <select
            value={filters.bedrooms ?? ""}
            onChange={(event) => update("bedrooms", numberFrom(event.target.value))}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-normal outline-none"
          >
            <option value="">Any</option>
            {[1, 2, 3, 4].map((value) => (
              <option key={value} value={value}>
                {value}+
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold text-[var(--color-navy)]">
          Bathrooms
          <select
            value={filters.bathrooms ?? ""}
            onChange={(event) => update("bathrooms", numberFrom(event.target.value))}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-normal outline-none"
          >
            <option value="">Any</option>
            {[1, 2, 3, 4].map((value) => (
              <option key={value} value={value}>
                {value}+
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset>
        <legend className="text-sm font-semibold text-[var(--color-navy)]">Property rating</legend>
        <div className="mt-3 space-y-2">
          {[5, 4, 3, 2, 1].map((rating) => (
            <label
              key={rating}
              className="flex cursor-pointer items-center gap-3 text-sm text-[var(--color-muted-text)]"
            >
              <input
                type="checkbox"
                checked={filters.starRatings.includes(rating)}
                onChange={() => update("starRatings", toggle<number>(filters.starRatings, rating))}
                className="h-4 w-4 accent-[var(--color-navy)]"
              />
              {rating} star{rating === 1 ? "" : "s"}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-semibold text-[var(--color-navy)]">Review score</legend>
        <div className="mt-3 space-y-2">
          {[
            [9, "Wonderful: 9+"],
            [8, "Very Good: 8+"],
            [7, "Good: 7+"],
            [6, "Pleasant: 6+"],
          ].map(([score, label]) => (
            <label
              key={score}
              className="flex cursor-pointer items-center gap-3 text-sm text-[var(--color-muted-text)]"
            >
              <input
                type="checkbox"
                checked={filters.reviewScores.includes(score as number)}
                onChange={() =>
                  update("reviewScores", toggle<number>(filters.reviewScores, score as number))
                }
                className="h-4 w-4 accent-[var(--color-navy)]"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-semibold text-[var(--color-navy)]">Amenities</legend>
        <div className="mt-3 space-y-2">
          {amenityOptions.map((amenity) => (
            <label
              key={amenity}
              className="flex cursor-pointer items-center gap-3 text-sm text-[var(--color-muted-text)]"
            >
              <input
                type="checkbox"
                checked={filters.amenities.includes(amenity)}
                onChange={() => update("amenities", toggle<string>(filters.amenities, amenity))}
                className="h-4 w-4 accent-[var(--color-navy)]"
              />
              {amenity}
            </label>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <input
            aria-label="Search custom amenities"
            value={customAmenity}
            onChange={(event) => setCustomAmenity(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                const value = customAmenity.trim();
                if (value && !filters.amenities.includes(value))
                  update("amenities", [...filters.amenities, value]);
                setCustomAmenity("");
              }
            }}
            placeholder="Search another amenity"
            className="focus-ring min-w-0 flex-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none"
          />
          <button
            type="button"
            onClick={() => {
              const value = customAmenity.trim();
              if (value && !filters.amenities.includes(value))
                update("amenities", [...filters.amenities, value]);
              setCustomAmenity("");
            }}
            className="focus-ring rounded-xl border border-[var(--color-navy)] px-3 py-2 text-sm font-semibold text-[var(--color-navy)]"
          >
            Add
          </button>
        </div>
        {filters.amenities.filter((amenity) => !amenityOptions.includes(amenity)).length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {filters.amenities
              .filter((amenity) => !amenityOptions.includes(amenity))
              .map((amenity) => (
                <button
                  key={amenity}
                  type="button"
                  onClick={() =>
                    update(
                      "amenities",
                      filters.amenities.filter((value) => value !== amenity),
                    )
                  }
                  className="focus-ring rounded-full bg-[var(--color-navy)] px-3 py-1.5 text-xs font-semibold !text-white"
                >
                  {amenity} ×
                </button>
              ))}
          </div>
        )}
      </fieldset>
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-[var(--color-surface)] p-3 text-sm text-[var(--color-navy)]">
        <input
          type="checkbox"
          checked={filters.instantBook}
          onChange={(event) => update("instantBook", event.target.checked)}
          className="mt-0.5 h-4 w-4 accent-[var(--color-navy)]"
        />
        <span>
          <strong className="block">Instant booking available</strong>
          <span className="text-xs text-[var(--color-muted-text)]">
            Only shows stays that offer the instant booking flow.
          </span>
        </span>
      </label>
      <button
        type="button"
        onClick={onClear}
        className="focus-ring text-sm font-semibold text-[var(--color-navy)] underline underline-offset-4"
      >
        Clear all filters
      </button>
    </div>
  );
}
