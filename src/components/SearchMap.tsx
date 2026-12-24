import { useState } from "react";
import { Link } from "react-router-dom";
import { Modal } from "./Modal";
import { SmartImage } from "@/components/SmartImage";
import type { Property } from "@/types/property";
import { propertyCoordinates } from "@/services/locationSearch";
import GuestLocationMap from "@/components/GuestLocationMap";
import { formatINR, withCommission } from "@/utils/format";
import { DEFAULT_STAY_FALLBACK_IMAGE } from "@/utils/mediaUrl";

export default function SearchMap({
  properties,
  destination,
  search,
  loading,
  error,
  onClose,
}: {
  properties: Property[];
  destination: string;
  search: string;
  loading: boolean;
  error: string | null;
  onClose: () => void;
}) {
  const [selectedId, setSelectedId] = useState("");
  const selected = properties.find((item) => item.id === selectedId) ?? properties[0];
  const selectedCoordinates = selected ? propertyCoordinates(selected) : null;
  const area = selectedCoordinates
    ? `${selectedCoordinates.latitude},${selectedCoordinates.longitude}`
    : selected?.googleMapsLink || selected?.location || destination;
  return (
    <Modal
      title="Explore stays on the map"
      fullScreen
      onClose={onClose}
      topBar={
        <header className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
          <Link
            to="/"
            aria-label="StayCo home"
            className="focus-ring flex items-center gap-2 rounded text-[var(--color-navy)]"
          >
            <img
              src="/brand/StayCo-no-tagline.svg"
              alt="StayCo"
              className="block h-11 w-auto max-w-[190px] shrink-0 object-contain"
            />
          </Link>
          <nav aria-label="Map navigation" className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="focus-ring min-h-11 rounded-full border border-[var(--color-border)] px-4 text-sm font-semibold text-[var(--color-navy)]"
            >
              <span aria-hidden="true">&larr; </span>Back to search
            </button>
          </nav>
        </header>
      }
    >
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-3 md:grid-cols-[320px_minmax(0,1fr)] md:grid-rows-1">
        <aside
          aria-label="Properties on map"
          className="order-2 min-h-0 overflow-y-auto rounded-lg border border-[var(--color-border)] md:order-1"
        >
          <p
            role="status"
            className="sticky top-0 z-10 border-b bg-white p-3 text-sm font-semibold"
          >
            {loading
              ? "Loading stays..."
              : `${properties.length} stay${properties.length === 1 ? "" : "s"} in your results`}
          </p>
          {error && (
            <p role="alert" className="p-3 text-sm text-red-700">
              {error}
            </p>
          )}
          {!loading && !error && !properties.length && (
            <p className="p-3 text-sm">No matching stays. Close the map to adjust your filters.</p>
          )}
          {properties.map((property) => (
            <article
              key={property.id}
              className={`border-b p-3 ${selected?.id === property.id ? "bg-blue-50" : "bg-white"}`}
            >
              <button
                type="button"
                aria-pressed={selected?.id === property.id}
                onClick={() => setSelectedId(property.id)}
                className="focus-ring flex w-full gap-3 rounded text-left"
              >
                {property.images[0] && (
                  <SmartImage
                    src={property.images[0]}
                    fallbackSrc={DEFAULT_STAY_FALLBACK_IMAGE}
                    alt=""
                    widthHint={400}
                    wrapperClassName="relative block h-20 w-20 shrink-0 overflow-hidden rounded-md bg-slate-100"
                    className="h-full w-full object-cover"
                  />
                )}
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-blue-700">
                    {property.title}
                  </span>
                  <span className="mt-1 block text-xs">{property.location}</span>
                  <span className="mt-2 block text-sm font-semibold">
                    From{" "}
                    {formatINR(withCommission(property.pricePerNight, property.serviceFeePercent))}{" "}
                    / night
                  </span>
                </span>
              </button>
              <Link
                to={`/properties/${encodeURIComponent(property.slug)}${search}`}
                className="focus-ring mt-3 inline-flex min-h-11 items-center rounded-md bg-[var(--color-navy)] px-3 py-2 text-sm font-semibold !text-white"
              >
                See availability
              </Link>
            </article>
          ))}
        </aside>
        <div className="relative order-1 min-h-0 overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] md:order-2">
          {selectedCoordinates ? (
            <GuestLocationMap
              key={area}
              latitude={selectedCoordinates.latitude}
              longitude={selectedCoordinates.longitude}
              title={selected?.title || destination || "Selected stay"}
              zoom={12}
            />
          ) : area ? (
            <p className="p-5 text-sm">Map coordinates are not available for this stay yet.</p>
          ) : (
            <p className="p-5 text-sm">Choose a destination to explore its area.</p>
          )}
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-[400] rounded-lg bg-white/95 p-3 shadow-sm md:bottom-auto md:left-14 md:right-auto md:top-3 md:max-w-sm">
            <p className="text-sm font-semibold">
              {selected?.title || destination || "Explore stays"}
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted-text)]">
              Approximate area only. Select a stay from the list to explore its location. Exact
              addresses are shared after booking.
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
