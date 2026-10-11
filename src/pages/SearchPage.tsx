import { Modal } from "@/components/Modal";
import SearchMap from "@/components/SearchMap";
import useSearchMapNavigation from "@/hooks/useSearchMapNavigation";
import { SearchBar, type SearchSubmission } from "@/components/SearchBar";
import { SearchFiltersPanel } from "@/features/discovery/components/SearchFiltersPanel";
import { PropertyGrid } from "@/features/discovery/components/PropertyGrid";
import { usePropertySearch } from "@/hooks/usePropertySearch";
import type { SearchFilters } from "@/types/property";
import {
  defaultSearchFilters,
  filtersFromSearchParams,
  filtersToSearchParams,
} from "@/utils/searchParams";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { mapOpen, setMapOpen } = useSearchMapNavigation();
  const filters = useMemo(
    () => {
      const parsed = filtersFromSearchParams(
        searchParams.has("view")
          ? searchParams
          : new URLSearchParams([...searchParams, ["view", "list"]]),
      );
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
      const checkIn = parsed.checkIn >= today ? parsed.checkIn : "";
      const checkOut = parsed.checkOut >= (checkIn || today) ? parsed.checkOut : "";
      return { ...parsed, checkIn, checkOut };
    },
    [searchParams],
  );
  const { data, error, isLoading, notice, locationMessage } = usePropertySearch(filters);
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
    <>
      {mapOpen && (
        <SearchMap
          properties={data}
          destination={filters.destination}
          search={propertySearch}
          loading={isLoading}
          error={error}
          onClose={() => setMapOpen(false)}
        />
      )}
      <section className="px-4 pb-4 pt-3 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <div className="rounded-lg border-2 border-[var(--color-amber)] bg-white p-2">
            <SearchBar
              key={searchParams.toString()}
              initialFilters={filters}
              initialGuestBreakdown={guestBreakdown(searchParams)}
              compact
              onSearch={updateSearch}
            />
          </div>
          <nav aria-label="Breadcrumb" className="mt-3 flex flex-wrap gap-2 text-xs">
            <Link to="/" className="focus-ring !text-blue-700">
              Home
            </Link>
            <span aria-hidden="true">›</span>
            {filters.destination && (
              <>
                <Link
                  to={`/search?destination=${encodeURIComponent(filters.destination)}`}
                  className="focus-ring !text-blue-700"
                >
                  {filters.destination}
                </Link>
                <span aria-hidden="true">›</span>
              </>
            )}
            <span aria-current="page">Search results</span>
          </nav>
        </div>
      </section>
      <section className="px-4 pb-16 sm:px-6">
        <div className="mx-auto grid max-w-7xl gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            {filters.destination && (
              <div className="relative mb-3 h-40 overflow-hidden rounded-lg border border-[var(--color-border)]">
                <iframe
                  title={`Map of ${filters.destination}`}
                  src={`https://www.google.com/maps?q=${encodeURIComponent(filters.destination)}&output=embed`}
                  loading="lazy"
                  className="h-full w-full border-0"
                />
                <button
                  type="button"
                  onClick={() => setMapOpen(true)}
                  className="focus-ring absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--color-navy)] px-3 py-2 text-xs font-semibold !text-white"
                >
                  Show area on map
                </button>
              </div>
            )}
            <div className="rounded-lg border border-[var(--color-border)] bg-white p-4">
              <SearchFiltersPanel
                filters={filters}
                onChange={update}
                onClear={() => update(defaultSearchFilters)}
              />
            </div>
          </aside>
          <div className="min-w-0">
            <h1 className="mb-3 text-xl font-semibold text-[var(--color-navy)]">
              {notice ? (
                <>
                  <strong>{notice}</strong>{" "}
                  {isLoading
                    ? "Finding nearby stays..."
                    : `We found ${data.length} ${data.length === 1 ? "property" : "properties"} nearby you`}
                </>
              ) : (
                <>
                  {`${filters.destination || "Stays near you"}:`} {" "}
                  {isLoading ? "Finding properties..." : `${data.length} properties found`}
                </>
              )}
            </h1>
            {locationMessage && !filters.destination ? (
              <p className="mb-3 text-sm text-[var(--color-muted-text)]" role="status">
                {locationMessage}
              </p>
            ) : null}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[var(--color-muted-text)]">
                {isLoading
                  ? "Refreshing stays..."
                  : `${data.length} stay${data.length === 1 ? "" : "s"} shown`}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="focus-ring rounded-full border border-[var(--color-border-strong)] px-4 py-2 text-sm font-semibold text-[var(--color-navy)] lg:hidden"
                >
                  Filters
                </button>
                <label className="sr-only" htmlFor="sort-stays">
                  Sort stays
                </label>
                <select
                  id="sort-stays"
                  value={filters.sort}
                  onChange={(event) =>
                    update({
                      ...filters,
                      sort: event.target.value as SearchFilters["sort"],
                    })
                  }
                  className="focus-ring rounded-full border border-[var(--color-border-strong)] bg-white px-4 py-2 text-sm text-[var(--color-navy)] outline-none"
                >
                  <option value="recommended">Recommended</option>
                  <option value="price-low">Price: low to high</option>
                  <option value="price-high">Price: high to low</option>
                </select>
                <div className="flex rounded-full border border-[var(--color-border-strong)] bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setMapOpen(true)}
                    className="focus-ring rounded-full px-3 py-1 text-xs font-semibold text-[var(--color-navy)]"
                  >
                    Map
                  </button>
                  <button
                    type="button"
                    aria-pressed={filters.view === "grid"}
                    onClick={() => update({ ...filters, view: "grid" })}
                    className={`focus-ring rounded-full px-3 py-1 text-xs font-semibold ${
                      filters.view === "grid"
                        ? "bg-[var(--color-navy)] text-white"
                        : "text-[var(--color-navy)]"
                    }`}
                  >
                    Grid
                  </button>
                  <button
                    type="button"
                    aria-pressed={filters.view === "list"}
                    onClick={() => update({ ...filters, view: "list" })}
                    className={`focus-ring rounded-full px-3 py-1 text-xs font-semibold ${
                      filters.view === "list"
                        ? "bg-[var(--color-navy)] text-white"
                        : "text-[var(--color-navy)]"
                    }`}
                  >
                    List
                  </button>
                </div>
              </div>
            </div>
            {filters.types.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {filters.types.map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-label={`Remove ${type} filter`}
                    onClick={() =>
                      update({ ...filters, types: filters.types.filter((value) => value !== type) })
                    }
                    className="focus-ring rounded-full border border-blue-600 px-3 py-2 text-xs text-blue-700"
                  >
                    {type} <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
            )}
            <PropertyGrid
              properties={data}
              isLoading={isLoading}
              error={error}
              onRetry={() => update({ ...filters })}
              view={filters.view}
              propertySearch={propertySearch}
            />
          </div>
        </div>
      </section>
      {drawerOpen ? (
        <Modal
          title="Refine your search"
          description="Choose the details that matter for your stay."
          onClose={() => setDrawerOpen(false)}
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
    </>
  );
}

function setGuestBreakdown(
  params: URLSearchParams,
  values: { adults: number | null; children: number | null; infants: number | null },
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
