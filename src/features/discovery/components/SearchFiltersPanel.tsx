import type { SearchFilters } from "@/types/property";
import { propertyTypes } from "@/types/property";
import {
  Car,
  Check,
  Coffee,
  Flame,
  PawPrint,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Tv,
  Utensils,
  Waves,
  Wifi,
  Wind,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

const amenityOptions = [
  "Wi-Fi",
  "Pool",
  "Kitchen",
  "Parking",
  "Air conditioning",
  "Heater",
  "Pet friendly",
  "Power backup",
];

const pricePresets = [
  { label: "Under ₹3k", min: null, max: 3000 },
  { label: "₹3k - ₹7k", min: 3000, max: 7000 },
  { label: "₹7k - ₹15k", min: 7000, max: 15000 },
  { label: "₹15k+", min: 15000, max: null },
];

type Props = {
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
  onClear: () => void;
};

const numberFrom = (value: string) => {
  const cleaned = value.replace(/\D/g, "");
  return cleaned ? Number(cleaned) : null;
};

function getAmenityIcon(name: string) {
  switch (name.toLowerCase()) {
    case "wi-fi":
      return Wifi;
    case "pool":
      return Waves;
    case "kitchen":
      return Utensils;
    case "parking":
      return Car;
    case "air conditioning":
      return Wind;
    case "heater":
      return Flame;
    case "pet friendly":
      return PawPrint;
    case "power backup":
      return Zap;
    case "tv":
      return Tv;
    default:
      return Wifi;
  }
}

export function SearchFiltersPanel({ filters, onChange, onClear }: Props) {
  const [customAmenity, setCustomAmenity] = useState("");
  const [minDraft, setMinDraft] = useState(() => (filters.minPrice != null ? String(filters.minPrice) : ""));
  const [maxDraft, setMaxDraft] = useState(() => (filters.maxPrice != null ? String(filters.maxPrice) : ""));
  const latestFiltersRef = useRef(filters);
  latestFiltersRef.current = filters;

  useEffect(() => {
    setMinDraft(filters.minPrice != null ? String(filters.minPrice) : "");
  }, [filters.minPrice]);

  useEffect(() => {
    setMaxDraft(filters.maxPrice != null ? String(filters.maxPrice) : "");
  }, [filters.maxPrice]);

  useEffect(() => {
    const parsedMin = numberFrom(minDraft);
    const parsedMax = numberFrom(maxDraft);
    if (
      parsedMin === latestFiltersRef.current.minPrice &&
      parsedMax === latestFiltersRef.current.maxPrice
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      onChange({ ...latestFiltersRef.current, minPrice: parsedMin, maxPrice: parsedMax });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [minDraft, maxDraft, onChange]);

  const update = <Key extends keyof SearchFilters>(key: Key, value: SearchFilters[Key]) =>
    onChange({ ...filters, [key]: value });

  const toggle = <Value,>(values: Value[], value: Value) =>
    values.includes(value) ? values.filter((item) => item !== value) : [...values, value];

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.types.length > 0) count += filters.types.length;
    if (filters.minPrice !== null && filters.minPrice > 0) count++;
    if (filters.maxPrice !== null && filters.maxPrice > 0) count++;
    if (filters.bedrooms !== null && filters.bedrooms > 0) count++;
    if (filters.bathrooms !== null && filters.bathrooms > 0) count++;
    if (filters.starRatings.length > 0) count += filters.starRatings.length;
    if (filters.reviewScores.length > 0) count += filters.reviewScores.length;
    if (filters.amenities.length > 0) count += filters.amenities.length;
    if (filters.instantBook) count++;
    return count;
  }, [filters]);

  return (
    <div className="space-y-6">
      {/* Panel Header */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#1b2e4b]" />
          <h2 className="text-base font-bold text-slate-900">Filters</h2>
          {activeFilterCount > 0 && (
            <span className="flex h-5 items-center justify-center rounded-full bg-[#1b2e4b] px-2 text-[11px] font-bold text-white">
              {activeFilterCount}
            </span>
          )}
        </div>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 rounded text-xs font-semibold text-[#1b2e4b] outline-none transition hover:text-[#243d64] hover:underline focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Property Type Selection */}
      <fieldset>
        <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Property Type
        </legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {propertyTypes.map((type) => {
            const isSelected = filters.types.includes(type);
            return (
              <label
                key={type}
                className={`inline-flex cursor-pointer select-none items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold outline-none transition focus-within:ring-2 focus-within:ring-[#1b2e4b] ${
                  isSelected
                    ? "border-[#1b2e4b] bg-[#1b2e4b] text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={isSelected}
                  onChange={() => update("types", toggle<string>(filters.types, type))}
                />
                {isSelected ? <Check className="h-3.5 w-3.5" /> : null}
                <span>{type}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Price Range */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Price Range (₹ per night)
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Min price</label>
            <div className="relative flex items-center rounded-xl border border-slate-300 bg-white transition focus-within:border-[#1b2e4b] focus-within:ring-2 focus-within:ring-[#1b2e4b]/15 hover:border-slate-400">
              <span className="select-none pl-3 text-xs font-semibold text-slate-400">₹</span>
              <input
                aria-label="Minimum nightly price"
                inputMode="numeric"
                value={minDraft}
                onChange={(event) => setMinDraft(event.target.value.replace(/\D/g, ""))}
                className="w-full bg-transparent py-2 pl-1.5 pr-3 text-xs text-slate-900 outline-none placeholder:text-slate-400"
                placeholder="0"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Max price</label>
            <div className="relative flex items-center rounded-xl border border-slate-300 bg-white transition focus-within:border-[#1b2e4b] focus-within:ring-2 focus-within:ring-[#1b2e4b]/15 hover:border-slate-400">
              <span className="select-none pl-3 text-xs font-semibold text-slate-400">₹</span>
              <input
                aria-label="Maximum nightly price"
                inputMode="numeric"
                value={maxDraft}
                onChange={(event) => setMaxDraft(event.target.value.replace(/\D/g, ""))}
                className="w-full bg-transparent py-2 pl-1.5 pr-3 text-xs text-slate-900 outline-none placeholder:text-slate-400"
                placeholder="No limit"
              />
            </div>
          </div>
        </div>

        {/* Quick Price Presets */}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {pricePresets.map((preset) => {
            const isSelected =
              filters.minPrice === preset.min && filters.maxPrice === preset.max;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  if (isSelected) {
                    onChange({ ...filters, minPrice: null, maxPrice: null });
                  } else {
                    onChange({ ...filters, minPrice: preset.min, maxPrice: preset.max });
                  }
                }}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  isSelected
                    ? "border-[#1b2e4b] bg-[#1b2e4b] text-white shadow-2xs"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bedrooms & Bathrooms Segmented Selectors */}
      <div className="space-y-4">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Bedrooms
            </label>
            {filters.bedrooms !== null && (
              <button
                type="button"
                onClick={() => update("bedrooms", null)}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-900"
              >
                Reset
              </button>
            )}
          </div>
          <div className="grid grid-cols-5 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
            {[null, 1, 2, 3, 4].map((count) => {
              const isSelected =
                count === null ? filters.bedrooms === null : filters.bedrooms === count;
              return (
                <button
                  key={count ?? "any-bed"}
                  type="button"
                  onClick={() => update("bedrooms", count)}
                  className={`rounded-lg py-1.5 text-xs font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-[#1b2e4b] ${
                    isSelected
                      ? "bg-white font-bold text-[#1b2e4b] shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {count === null ? "Any" : `${count}+`}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Bathrooms
            </label>
            {filters.bathrooms !== null && (
              <button
                type="button"
                onClick={() => update("bathrooms", null)}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-900"
              >
                Reset
              </button>
            )}
          </div>
          <div className="grid grid-cols-5 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
            {[null, 1, 2, 3, 4].map((count) => {
              const isSelected =
                count === null ? filters.bathrooms === null : filters.bathrooms === count;
              return (
                <button
                  key={count ?? "any-bath"}
                  type="button"
                  onClick={() => update("bathrooms", count)}
                  className={`rounded-lg py-1.5 text-xs font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-[#1b2e4b] ${
                    isSelected
                      ? "bg-white font-bold text-[#1b2e4b] shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {count === null ? "Any" : `${count}+`}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Star Ratings */}
      <fieldset>
        <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Property Rating
        </legend>
        <div className="mt-3 space-y-1.5">
          {[5, 4, 3, 2, 1].map((rating) => {
            const isChecked = filters.starRatings.includes(rating);
            return (
              <label
                key={rating}
                className={`flex cursor-pointer select-none items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                  isChecked
                    ? "border border-amber-200 bg-amber-50 text-amber-950 font-semibold"
                    : "border border-transparent text-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() =>
                      update("starRatings", toggle<number>(filters.starRatings, rating))
                    }
                    className="h-4 w-4 rounded border-slate-300 accent-[#1b2e4b]"
                  />
                  <div className="flex items-center gap-1">
                    {Array.from({ length: rating }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                </div>
                <span className="font-semibold text-slate-600">
                  {rating} Star{rating === 1 ? "" : "s"}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Review Scores */}
      <fieldset>
        <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Review Score
        </legend>
        <div className="mt-3 space-y-1.5">
          {[
            [9, "Wonderful: 9+"],
            [8, "Very Good: 8+"],
            [7, "Good: 7+"],
            [6, "Pleasant: 6+"],
          ].map(([score, label]) => {
            const isChecked = filters.reviewScores.includes(score as number);
            return (
              <label
                key={score}
                className={`flex cursor-pointer select-none items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                  isChecked
                    ? "border border-slate-300 bg-slate-100 font-semibold text-slate-900"
                    : "border border-transparent text-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() =>
                      update("reviewScores", toggle<number>(filters.reviewScores, score as number))
                    }
                    className="h-4 w-4 rounded border-slate-300 accent-[#1b2e4b]"
                  />
                  <span>{label}</span>
                </div>
                <span className="rounded-md bg-[#1b2e4b] px-2 py-0.5 text-[11px] font-bold text-white">
                  {score}.0+
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Amenities */}
      <fieldset>
        <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Amenities
        </legend>
        <div className="mt-3 space-y-1.5">
          {amenityOptions.map((amenity) => {
            const isChecked = filters.amenities.includes(amenity);
            const Icon = getAmenityIcon(amenity);
            return (
              <label
                key={amenity}
                className={`flex cursor-pointer select-none items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                  isChecked
                    ? "border border-slate-300 bg-slate-100 font-semibold text-slate-900"
                    : "border border-transparent text-slate-700 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => update("amenities", toggle<string>(filters.amenities, amenity))}
                    className="h-4 w-4 rounded border-slate-300 accent-[#1b2e4b]"
                  />
                  <span className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5 text-slate-500" />
                    <span>{amenity}</span>
                  </span>
                </div>
                {isChecked && <Check className="h-3.5 w-3.5 text-[#1b2e4b]" />}
              </label>
            );
          })}
        </div>

        {/* Custom Amenity Search / Add */}
        <div className="mt-3">
          <div className="flex gap-2">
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
              placeholder="Search or add amenity..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-3 pr-2 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/15"
            />
            <button
              type="button"
              onClick={() => {
                const value = customAmenity.trim();
                if (value && !filters.amenities.includes(value))
                  update("amenities", [...filters.amenities, value]);
                setCustomAmenity("");
              }}
              disabled={!customAmenity.trim()}
              title={!customAmenity.trim() ? "Type an amenity name to add" : undefined}
              className="flex min-h-[38px] items-center gap-1 rounded-xl bg-[#1b2e4b] px-3.5 py-2 text-xs font-semibold text-white shadow-xs outline-none transition hover:bg-[#243d64] focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:opacity-50 active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </div>

          {/* Active Custom Amenity Chips */}
          {filters.amenities.filter((amenity) => !amenityOptions.includes(amenity)).length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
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
                    className="group inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white py-1 pl-2.5 pr-2 text-xs font-medium text-slate-800 outline-none transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                  >
                    <span>{amenity}</span>
                    <X className="h-3 w-3 text-slate-400 group-hover:text-red-600" />
                  </button>
                ))}
            </div>
          )}
        </div>
      </fieldset>

      {/* Instant Booking Toggle */}
      <label className="flex cursor-pointer select-none items-start gap-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50/90 to-amber-50/40 p-3.5 transition hover:bg-amber-50">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
          <Zap className="h-4 w-4 fill-amber-500 text-amber-500" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900">Instant Booking Available</span>
            <input
              type="checkbox"
              checked={filters.instantBook}
              onChange={(event) => update("instantBook", event.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-[#1b2e4b]"
            />
          </div>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
            Show only stays that can be booked instantly without host pre-approval.
          </p>
        </div>
      </label>

      {/* Clear All Filters Button */}
      <div className="border-t border-slate-200 pt-2">
        <button
          type="button"
          onClick={onClear}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-700 outline-none transition hover:border-slate-300 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-slate-400"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Clear all filters</span>
        </button>
      </div>
    </div>
  );
}

export default SearchFiltersPanel;
