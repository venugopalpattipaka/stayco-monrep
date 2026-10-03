import { BathIcon, BedIcon, GuestsIcon } from "@/components/icons";
import type { Property } from "@/types/property";
import { formatINR, withCommission } from "@/utils/format";
import { Link } from "react-router-dom";

type PropertyCardProps = {
  property: Property;
  mode?: "grid" | "list";
  search?: string;
};

export function PropertyCard({ property, mode = "grid", search = "" }: PropertyCardProps) {
  const propertyLink = `/properties/${property.slug}${search}`;
  const displayedNightlyPrice = withCommission(property.pricePerNight, property.serviceFeePercent);
  if (mode === "list")
    return (
      <article className="grid min-w-0 gap-4 rounded-lg border border-[var(--color-border)] bg-white p-3 sm:grid-cols-[180px_minmax(0,1fr)] xl:grid-cols-[200px_minmax(0,1fr)_170px]">
        <Link to={propertyLink} className="focus-ring block overflow-hidden rounded-md">
          <div className="relative">
            <img
              src={property.images[0]}
              alt={property.title}
              loading="lazy"
              className="h-48 w-full object-cover sm:h-full sm:min-h-48"
            />
            <div className="absolute left-3 top-3 flex flex-wrap gap-2">
              <span className="rounded-full bg-white/95 px-2 py-1 text-xs font-semibold text-[var(--color-navy)]">
                {property.type}
              </span>
              {property.verified ? (
                <span className="rounded-full bg-emerald-700 px-2 py-1 text-xs font-semibold text-white">
                  Verified
                </span>
              ) : null}
            </div>
          </div>
        </Link>
        <div className="min-w-0">
          <Link
            to={propertyLink}
            className="focus-ring text-xl font-semibold !text-blue-700 hover:underline"
          >
            {property.title}
          </Link>
          <p className="mt-1 text-xs text-[var(--color-muted-text)]">{property.location}</p>
          <p className="mt-3 text-sm font-semibold">{property.type}</p>
          <p className="mt-1 text-xs text-[var(--color-muted-text)]">
            {property.guests} guests · {property.bedrooms} bedrooms · {property.beds} beds
          </p>
          <p className="mt-3 line-clamp-2 text-sm leading-6 text-[var(--color-muted-text)]">
            {property.summary}
          </p>
          <Link
            to={propertyLink}
            className="focus-ring mt-1 inline-flex text-xs font-semibold text-[var(--color-navy)] underline underline-offset-2"
          >
            Show more
          </Link>
          {property.instantBook && (
            <p className="mt-2 text-xs font-semibold text-emerald-700">Instant booking available</p>
          )}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-[var(--color-border)] pt-3 sm:col-span-2 xl:col-span-1 xl:flex-col xl:justify-end xl:border-t-0 xl:text-right">
          <div>
            <p className="text-xs text-[var(--color-muted-text)]">From, per night</p>
            <p className="mt-1 text-2xl font-semibold">{formatINR(displayedNightlyPrice)}</p>
            <p className="mt-1 text-xs text-[var(--color-muted-text)]">
              Commission included
            </p>
          </div>
          <Link
            to={propertyLink}
            className="focus-ring inline-flex min-h-11 items-center justify-center rounded-md bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold !text-white"
          >
            See availability{" "}
            <span aria-hidden="true" className="ml-2">
              ›
            </span>
          </Link>
        </div>
      </article>
    );
  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-[0_18px_55px_rgba(27,46,75,0.08)]">
      <Link to={propertyLink} className="focus-ring block rounded-[28px]">
        <div className="relative aspect-[4/3] overflow-hidden bg-[var(--color-surface)]">
          <img
            src={property.images[0]}
            alt={property.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-x-3 top-3 flex flex-wrap items-start gap-2">
            <span className="rounded-full bg-white/92 px-2 py-1 text-xs font-semibold text-[var(--color-navy)]">
              {property.type}
            </span>
            {property.verified ? (
              <span className="rounded-full bg-emerald-700 px-2 py-1 text-xs font-semibold text-white">
                Verified
              </span>
            ) : null}
          </div>
          {property.instantBook ? (
            <span className="absolute bottom-4 left-4 rounded-full bg-[var(--color-navy)] px-3 py-1 text-xs font-semibold text-white">
              Instant booking available
            </span>
          ) : null}
        </div>
      </Link>
      <div className="flex min-w-0 flex-1 flex-col break-words p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-amber)]">
          {property.location}
        </p>
        <Link to={propertyLink} className="focus-ring mt-2 rounded-lg">
          <h3 className="font-display text-2xl leading-tight text-[var(--color-navy)]">
            {property.title}
          </h3>
        </Link>
        <p className="mt-3 line-clamp-2 text-sm leading-5 text-[var(--color-muted-text)]">
          {property.summary}
        </p>
        <Link
          to={propertyLink}
          className="focus-ring mt-1 inline-flex text-xs font-semibold text-[var(--color-navy)] underline underline-offset-2"
        >
          Show more
        </Link>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-[var(--color-muted-text)]">
          <span className="inline-flex items-center gap-2">
            <GuestsIcon />
            {property.guests} guests
          </span>
          <span className="inline-flex items-center gap-2">
            <BedIcon />
            {property.beds} beds
          </span>
          <span className="inline-flex items-center gap-2">
            <BathIcon />
            {property.bathrooms} baths
          </span>
        </div>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-3 border-t border-[var(--color-border)] pt-4">
          <p className="text-sm text-[var(--color-muted-text)]">
            From{" "}
            <strong className="text-[var(--color-navy)]">
              {formatINR(displayedNightlyPrice)}
            </strong>
            <br />
            per night
          </p>
          <Link
            to={propertyLink}
            className="focus-ring inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--color-navy)] px-3 py-2 text-center text-sm font-semibold text-[var(--color-navy)] transition hover:bg-[var(--color-navy)] hover:text-white"
          >
            See availability
          </Link>
        </div>
      </div>
    </article>
  );
}
