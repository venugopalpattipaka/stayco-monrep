import { Modal } from "@/components/Modal";
import useSearchMapNavigation from "@/hooks/useSearchMapNavigation";
import { SearchBar, type SearchSubmission } from "@/components/SearchBar";
import { SearchFiltersPanel } from "@/features/discovery/components/SearchFiltersPanel";
import { PropertyGrid } from "@/features/discovery/components/PropertyGrid";
import { usePropertySearch } from "@/hooks/usePropertySearch";
import { isNativePlatform } from "@/platform";
import type { SearchFilters } from "@/types/property";
import { withCommission } from "@/utils/format";
import {
  defaultSearchFilters,
  filtersFromSearchParams,
  filtersToSearchParams,
} from "@/utils/searchParams";
import {
  ArrowUpDown,
  Calendar,
  ChevronRight,
  Home,
  LayoutGrid,
  List,
  Map as MapIcon,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { lazy, Suspense, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

const SearchMap = lazy(() => import("@/components/SearchMap"));
const MobileSearchSheet = lazy(() => import("@/mobile/MobileSearchSheet"));

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchSheetOpen, setSearchSheetOpen] = useState(false);
  const { mapOpen, setMapOpen } = useSearchMapNavigation();

  const filters = useMemo(() => {
    const parsed = filtersFromSearchParams(
      searchParams.has("view")
        ? searchParams
        : new URLSearchParams([...searchParams, ["view", "list"]]),
    );
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
    }).format(new Date());
    const checkIn = parsed.checkIn >= today ? parsed.checkIn : "";
    const checkOut = parsed.checkOut >= (checkIn || today) ? parsed.checkOut : "";
    return { ...parsed, checkIn, checkOut };
  }, [searchParams]);

  const {
    data,
    error,
    isLoading,
    isLoadingMore,
    hasMore,
    loadMore,
    notice,
    locationMessage,
    blockedCount,
    blockedProperties,
  } = usePropertySearch(filters);

  const displayProperties = useMemo(() => {
    if (filters.minPrice === null && filters.maxPrice === null) return data;
    return data.map((property) => {
      if (!property.units || property.units.length === 0) return property;
      const matchingUnits = property.units.filter((unit) => {
        const unitPrice = withCommission(unit.pricePerNight, property.serviceFeePercent);
        const matchesMin = filters.minPrice === null || unitPrice >= filters.minPrice;
        const matchesMax = filters.maxPrice === null || unitPrice <= filters.maxPrice;
        const matchesBeds =
          !filters.bedrooms || Number(unit.bedrooms ?? property.bedrooms ?? 0) >= filters.bedrooms;
        const matchesBaths =
          !filters.bathrooms ||
          Number(unit.bathrooms ?? property.bathrooms ?? 0) >= filters.bathrooms;
        return matchesMin && matchesMax && matchesBeds && matchesBaths;
      });
      if (!matchingUnits.length) return property;
      const lowestMatchingPrice = Math.min(...matchingUnits.map((u) => u.pricePerNight));
      if (lowestMatchingPrice === property.pricePerNight) return property;
      return { ...property, pricePerNight: lowestMatchingPrice };
    });
  }, [data, filters.minPrice, filters.maxPrice, filters.bedrooms, filters.bathrooms]);

  const update = (next: SearchFilters) => {
    const params = filtersToSearchParams(next);
    preserveGuestBreakdown(params, searchParams);
    setSearchParams(params);
  };

  const updateSearch = (next: SearchSubmission) => {
    const params = filtersToSearchParams({ ...filters, ...next });
    setGuestBreakdown(params, next);
    setSearchParams(params);
  };

  const propertySearch = useMemo(() => propertySearchParams(searchParams), [searchParams]);

  return (
    <div className="min-h-screen bg-slate-50/60 pb-16">
      {mapOpen && (
        <Suspense fallback={null}>
          <SearchMap
            properties={data}
            destination={filters.destination}
            search={propertySearch}
            loading={isLoading}
            error={error}
            onClose={() => setMapOpen(false)}
          />
        </Suspense>
      )}

      {/* Top Search & Breadcrumb Bar */}
      {isNativePlatform() ? (
        <>
          <section className="border-b border-slate-200/80 bg-white px-4 py-2.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setSearchSheetOpen(true)}
              className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left shadow-2xs active:bg-slate-100"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--color-navy)] text-white">
                <Search className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-900">
                  {filters.destination || "All Private Stays"}
                </span>
                <span className="block truncate text-[11px] font-medium text-slate-500">
                  {filters.checkIn && filters.checkOut
                    ? `${filters.checkIn} → ${filters.checkOut}`
                    : "Any dates"}{" "}
                  · {filters.guests || 2} {(filters.guests || 2) === 1 ? "guest" : "guests"}
                </span>
              </span>
              <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[var(--color-navy)]">
                Edit
              </span>
            </button>
          </section>
          {searchSheetOpen && (
            <Suspense fallback={null}>
              <MobileSearchSheet
                open={searchSheetOpen}
                initialDestination={filters.destination}
                initialCheckIn={filters.checkIn}
                initialCheckOut={filters.checkOut}
                initialAdults={
                  guestBreakdown(searchParams)?.adults ?? Math.max(1, filters.guests || 2)
                }
                initialChildren={guestBreakdown(searchParams)?.children ?? 0}
                initialInfants={guestBreakdown(searchParams)?.infants ?? 0}
                onClose={() => setSearchSheetOpen(false)}
                onSubmit={(queryString) => {
                  setSearchSheetOpen(false);
                  setSearchParams(new URLSearchParams(queryString));
                }}
              />
            </Suspense>
          )}
        </>
      ) : (
        <section className="border-b border-slate-200/80 bg-white px-4 py-4 shadow-xs sm:px-6">
          <div className="mx-auto max-w-7xl">
            <div className="rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm shadow-slate-900/5 transition hover:border-slate-300 sm:p-2">
              <SearchBar
                key={searchParams.toString()}
                initialFilters={filters}
                initialGuestBreakdown={guestBreakdown(searchParams)}
                compact
                onSearch={updateSearch}
              />
            </div>

            {/* Breadcrumb Navigation (web only) */}
            {!isNativePlatform() ? (
              <nav
                aria-label="Breadcrumb"
                className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-500"
              >
                <Link
                  to="/"
                  className="inline-flex items-center gap-1 rounded font-medium text-slate-600 outline-none transition hover:text-[#1b2e4b] focus-visible:ring-2 focus-visible:ring-slate-400"
                >
                  <Home className="h-3.5 w-3.5" />
                  <span>Home</span>
                </Link>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                {filters.destination && (
                  <>
                    <Link
                      to={`/search?destination=${encodeURIComponent(filters.destination)}`}
                      className="max-w-[200px] truncate rounded font-medium text-slate-600 outline-none transition hover:text-[#1b2e4b] focus-visible:ring-2 focus-visible:ring-slate-400"
                    >
                      {filters.destination}
                    </Link>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </>
                )}
                <span className="font-semibold text-slate-900" aria-current="page">
                  Search results
                </span>
              </nav>
            ) : null}
          </div>
        </section>
      )}

      {/* Main Results Layout */}
      <section className={isNativePlatform() ? "px-4 pt-3" : "px-4 pt-6 sm:px-6"}>
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
          {/* Desktop Left Sidebar */}
          <aside className="hidden lg:block">
            <div className="sticky top-20 space-y-4">
              {filters.destination && (
                <div className="group relative h-40 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm transition hover:shadow-md">
                  <iframe
                    title={`Map of ${filters.destination}`}
                    src={`https://www.google.com/maps?q=${encodeURIComponent(filters.destination)}&output=embed`}
                    loading="lazy"
                    className="h-full w-full border-0 brightness-95 filter"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/60 via-transparent to-transparent" />
                  <button
                    type="button"
                    onClick={() => setMapOpen(true)}
                    className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#1b2e4b] px-3.5 py-2 text-xs font-semibold text-white shadow-md outline-none transition hover:bg-[#243d64] hover:scale-[1.02] active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <MapIcon className="h-3.5 w-3.5" />
                    <span>Show area on map</span>
                  </button>
                </div>
              )}

              {/* Filter Panel Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-900/5">
                <SearchFiltersPanel
                  filters={filters}
                  onChange={update}
                  onClear={() => update(defaultSearchFilters)}
                />
              </div>
            </div>
          </aside>

          {/* Results Main Content */}
          <div className="min-w-0">
            {/* Header & Meta Bar */}
            <div className="mb-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  {notice ? (
                    <>
                      <span>{notice}</span>
                      <span className="ml-2 text-sm font-normal text-slate-500">
                        {isLoading
                          ? "Finding nearby stays..."
                          : `• ${data.length} ${data.length === 1 ? "property" : "properties"} nearby`}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>{filters.destination || "All Private Stays"}</span>
                      <span className="ml-2 text-sm font-normal text-slate-500">
                        {isLoading
                          ? "• Finding stays..."
                          : `• ${data.length} ${data.length === 1 ? "stay" : "stays"} available`}
                      </span>
                    </>
                  )}
                </h1>
              </div>

              {locationMessage && !filters.destination ? (
                <p className="mt-1 text-xs text-slate-500" role="status">
                  {locationMessage}
                </p>
              ) : null}

              {filters.checkIn && filters.checkOut && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200/80 bg-blue-50/80 px-3.5 py-2.5 text-xs text-blue-900 shadow-2xs">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 shrink-0 text-[#1b2e4b]" />
                    <span>
                      Filtered for{" "}
                      <strong className="font-semibold text-slate-900">{filters.checkIn}</strong> to{" "}
                      <strong className="font-semibold text-slate-900">{filters.checkOut}</strong>.
                      {blockedCount > 0 ? (
                        <>
                          {" "}
                          <span className="font-semibold text-amber-800">
                            {blockedCount} {blockedCount === 1 ? "stay is" : "stays are"} hidden
                          </span>{" "}
                          because calendar dates are already booked or blocked by hosts.
                        </>
                      ) : (
                        " Stays with host-blocked or booked calendar dates are excluded."
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => update({ ...filters, checkIn: "", checkOut: "" })}
                    className="font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900 cursor-pointer"
                  >
                    Clear dates
                  </button>
                </div>
              )}
            </div>

            {/* Controls Toolbar (Count, Mobile Filter, Sort, View Modes) */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs">
              {/* Left: Status / Count Indicator */}
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                {isLoading ? (
                  <span className="flex items-center gap-1.5 text-amber-700">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
                    Finding luxury stays...
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-slate-700">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    Showing {data.length} {data.length === 1 ? "stay" : "stays"}
                  </span>
                )}
              </div>

              {/* Right: Controls Toolbar */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Mobile Filters Toggle */}
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs outline-none transition hover:border-slate-400 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-[#1b2e4b] lg:hidden"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-slate-600" />
                  <span>Filters</span>
                  {filters.types.length > 0 && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#1b2e4b] text-[10px] text-white">
                      {filters.types.length}
                    </span>
                  )}
                </button>

                {/* Sort Dropdown */}
                <label className="sr-only" htmlFor="sort-stays">
                  Sort stays
                </label>
                <div className="relative">
                  <select
                    id="sort-stays"
                    value={filters.sort}
                    onChange={(event) =>
                      update({
                        ...filters,
                        sort: event.target.value as SearchFilters["sort"],
                      })
                    }
                    className="cursor-pointer appearance-none rounded-xl border border-slate-300 bg-white py-1.5 pl-3 pr-8 text-xs font-semibold text-slate-800 shadow-2xs outline-none transition hover:border-slate-400 focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/15"
                  >
                    <option value="recommended">Recommended</option>
                    <option value="price-low">Price: low to high</option>
                    <option value="price-high">Price: high to low</option>
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2.5 text-slate-500">
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </div>

                {/* View Mode Toggle Switch (Web only — mobile uses unified native cards) */}
                {!isNativePlatform() ? (
                  <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                    <button
                      type="button"
                      aria-label="View map"
                      onClick={() => setMapOpen(true)}
                      className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 outline-none transition hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                    >
                      <MapIcon className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Map</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={filters.view === "grid"}
                      onClick={() => update({ ...filters, view: "grid" })}
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold outline-none transition ${
                        filters.view === "grid"
                          ? "bg-white font-bold text-[#1b2e4b] shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      <span>Grid</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={filters.view === "list"}
                      onClick={() => update({ ...filters, view: "list" })}
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold outline-none transition ${
                        filters.view === "list"
                          ? "bg-white font-bold text-[#1b2e4b] shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <List className="h-3.5 w-3.5" />
                      <span>List</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label="View map"
                    onClick={() => setMapOpen(true)}
                    className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs"
                  >
                    <MapIcon className="h-3.5 w-3.5 text-[var(--color-amber)]" />
                    <span>Map</span>
                  </button>
                )}
              </div>
            </div>

            {/* Active Filter Tags */}
            {filters.types.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-500">Active filters:</span>
                {filters.types.map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-label={`Remove ${type} filter`}
                    onClick={() =>
                      update({
                        ...filters,
                        types: filters.types.filter((value) => value !== type),
                      })
                    }
                    className="group inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white py-1 pl-3 pr-2 text-xs font-medium text-slate-800 shadow-2xs outline-none transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus-visible:ring-2 focus-visible:ring-slate-400"
                  >
                    <span>{type}</span>
                    <X className="h-3.5 w-3.5 text-slate-400 group-hover:text-red-600" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => update({ ...filters, types: [] })}
                  className="ml-1 text-xs font-semibold text-[#1b2e4b] outline-none hover:underline"
                >
                  Clear all
                </button>
              </div>
            )}

            {/* Property Results List / Grid */}
            <PropertyGrid
              properties={displayProperties}
              isLoading={isLoading}
              error={error}
              onRetry={() => update({ ...filters })}
              view={filters.view}
              propertySearch={propertySearch}
              checkIn={filters.checkIn}
              checkOut={filters.checkOut}
              blockedCount={blockedCount}
              blockedProperties={blockedProperties}
              destination={filters.destination}
              onClearDates={() => update({ ...filters, checkIn: "", checkOut: "" })}
            />
            {hasMore && !isLoading && data.length > 0 && (
              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  disabled={isLoadingMore}
                  onClick={() => void loadMore()}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-2 text-xs font-bold text-[#1b2e4b] shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
                >
                  {isLoadingMore ? "Loading more stays..." : "Load more stays"}
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Mobile Refine Search Modal Drawer */}
      {drawerOpen ? (
        <Modal
          title="Refine your search"
          description="Choose the details that matter for your stay."
          onClose={() => setDrawerOpen(false)}
          size="lg"
        >
          <SearchFiltersPanel
            filters={filters}
            onChange={(next) => {
              update(next);
              setDrawerOpen(false);
            }}
            onClear={() => {
              update(defaultSearchFilters);
              setDrawerOpen(false);
            }}
          />
        </Modal>
      ) : null}
    </div>
  );
}

function setGuestBreakdown(
  params: URLSearchParams,
  values: {
    adults: number | null;
    children: number | null;
    infants: number | null;
  },
) {
  if (values.adults) params.set("adults", String(values.adults));
  if (values.children) params.set("children", String(values.children));
  if (values.infants) params.set("infants", String(values.infants));
}

function preserveGuestBreakdown(target: URLSearchParams, source: URLSearchParams) {
  ["adults", "children", "infants"].forEach((key) => {
    const value = source.get(key);
    if (value) target.set(key, value);
  });
}

function propertySearchParams(params: URLSearchParams) {
  const propertyParams = new URLSearchParams();
  ["checkIn", "checkOut", "guests", "adults", "children", "infants"].forEach((key) => {
    const value = params.get(key);
    if (value) propertyParams.set(key, value);
  });
  const query = propertyParams.toString();
  return query ? `?${query}` : "";
}

function guestBreakdown(params: URLSearchParams) {
  const parse = (key: string) => Math.max(0, Number(params.get(key) ?? 0));
  const adults = parse("adults");
  const children = parse("children");
  const infants = parse("infants");
  return adults || children || infants ? { adults, children, infants } : undefined;
}

export default SearchPage;
