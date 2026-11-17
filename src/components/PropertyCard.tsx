import { WishlistButton } from "@/features/wishlist/WishlistButton";
import type { Property } from "@/types/property";
import { formatINR, withCommission } from "@/utils/format";
import { ArrowRight, Bath, Bed, Check, MapPin, Star, Users, Zap } from "lucide-react";
import { Link } from "react-router-dom";

type PropertyCardProps = {
  property: Property;
  mode?: "grid" | "list";
  search?: string;
};

function isUnsplashImage(src?: string): src is string {
  return Boolean(src?.includes("images.unsplash.com"));
}

function getUnsplashVariant(src: string, width: number): string {
  const url = new URL(src);
  url.searchParams.set("auto", "format");
  url.searchParams.set("fit", "crop");
  url.searchParams.set("w", String(width));
  url.searchParams.set("q", "75");
  return url.toString();
}

function getOptimizedThumbnail(src?: string): string {
  if (!src) return "";
  if (isUnsplashImage(src)) return getUnsplashVariant(src, 640);
  return src;
}

function getThumbnailSrcSet(src?: string): string | undefined {
  if (!isUnsplashImage(src)) return undefined;
  return [480, 640, 960].map((width) => `${getUnsplashVariant(src, width)} ${width}w`).join(", ");
}

export function PropertyCard({ property, mode = "grid", search = "" }: PropertyCardProps) {
  const propertyLink = `/properties/${property.slug}${search}`;
  const displayedNightlyPrice = withCommission(property.pricePerNight, property.serviceFeePercent);
  const cardImage = getOptimizedThumbnail(property.images[0]);
  const cardImageSrcSet = getThumbnailSrcSet(property.images[0]);

  if (mode === "list") {
    return (
      <article className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xs transition-all duration-300 hover:border-slate-300 hover:shadow-md sm:flex-row sm:gap-4 sm:p-4 md:gap-5">
        {/* Left Column: Image with Overlays */}
        <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:aspect-[4/3] sm:w-56 md:w-64 lg:w-72">
          <Link
            to={propertyLink}
            className="block h-full w-full outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] focus-visible:ring-inset"
            tabIndex={-1}
            aria-hidden="true"
          >
            <img
              src={cardImage}
              srcSet={cardImageSrcSet}
              sizes="(min-width: 1024px) 288px, (min-width: 640px) 256px, 100vw"
              alt={property.title}
              width={640}
              height={480}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          </Link>

          {/* Badges on Image */}
          <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-1.5">
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-[#1b2e4b] shadow-xs backdrop-blur-xs">
                {property.type}
              </span>
              {property.verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white shadow-xs">
                  <Check className="h-3 w-3" />
                  <span>Verified</span>
                </span>
              )}
            </div>
            <div className="pointer-events-auto shrink-0 rounded-full bg-white/90 p-0.5 shadow-xs backdrop-blur-xs transition hover:bg-white">
              <WishlistButton propertyId={property.id} propertySlug={property.slug} iconOnly />
            </div>
          </div>

          {property.instantBook && (
            <div className="pointer-events-none absolute bottom-2.5 left-2.5">
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#1b2e4b]/95 px-2 py-1 text-xs font-semibold text-white shadow-xs backdrop-blur-xs">
                <Zap className="h-3 w-3 fill-amber-400 text-amber-400" />
                <span>Instant Book</span>
              </span>
            </div>
          )}
        </div>

        {/* Middle & Right Content Wrapper */}
        <div className="mt-3 flex min-w-0 flex-1 flex-col justify-between sm:mt-0 lg:flex-row lg:gap-6">
          {/* Middle Details */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-amber-700">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{property.location}</span>
            </div>

            <Link
              to={propertyLink}
              className="mt-1 block rounded outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            >
              <h3 className="line-clamp-1 text-lg font-bold text-slate-900 transition-colors duration-200 group-hover:text-[#1b2e4b] sm:text-xl">
                {property.title}
              </h3>
            </Link>

            {/* Specifications Row */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium">
                <Users className="h-3 w-3 text-slate-500" />
                <span>{property.guests} guests</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium">
                <Bed className="h-3 w-3 text-slate-500" />
                <span>{property.bedrooms} bedrooms</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium">
                <Bed className="h-3 w-3 text-slate-500" />
                <span>{property.beds} beds</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium">
                <Bath className="h-3 w-3 text-slate-500" />
                <span>{property.bathrooms} baths</span>
              </span>
            </div>

            {/* Summary */}
            <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
              {property.summary}
            </p>

            <Link
              to={propertyLink}
              aria-label={`Show more about ${property.title}`}
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            >
              <span>Show more</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {/* Right Action & Pricing Rail */}
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3 sm:mt-3 lg:mt-0 lg:w-48 lg:shrink-0 lg:flex-col lg:items-end lg:justify-between lg:border-l lg:border-t-0 lg:border-slate-100 lg:pl-5 lg:pt-0 lg:text-right">
            {property.reviewScore || property.starRating ? (
              <div className="hidden items-center gap-1.5 lg:flex">
                <div className="text-right">
                  <p className="text-xs font-bold text-slate-900">
                    {property.reviewScore && property.reviewScore >= 9
                      ? "Wonderful"
                      : property.reviewScore && property.reviewScore >= 8
                        ? "Very Good"
                        : "Good"}
                  </p>
                  <p className="text-[11px] text-slate-500">Rating</p>
                </div>
                <span className="flex h-7 items-center justify-center rounded-lg bg-[#1b2e4b] px-2 text-xs font-bold text-white shadow-2xs">
                  {property.reviewScore
                    ? property.reviewScore.toFixed(1)
                    : `${property.starRating}.0`}
                </span>
              </div>
            ) : (
              <div className="hidden lg:block" />
            )}

            <div>
              <p className="text-[11px] font-medium text-slate-500">From, per night</p>
              <p className="text-xl font-bold text-slate-900 sm:text-2xl">
                {formatINR(displayedNightlyPrice)}
              </p>
              <p className="text-[11px] text-slate-500">Commission included</p>
            </div>

            <Link
              to={propertyLink}
              aria-label={`See availability for ${property.title}`}
              className="group inline-flex min-h-10 items-center justify-between gap-3 rounded-full bg-[#1b2e4b] py-1.5 pl-4 pr-1.5 text-xs font-semibold tracking-wide !text-white no-underline shadow-sm outline-none transition-all duration-200 hover:bg-[#243d64] hover:!text-white hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#1b2e4b] focus-visible:ring-offset-2 active:scale-[0.98] sm:w-auto sm:justify-center lg:w-full lg:justify-between"
            >
              <span className="!text-white">See availability</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 !text-white transition-colors duration-200 group-hover:bg-white/25">
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </span>
            </Link>


          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition-all duration-300 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-lg">
      {/* Image Container with Badges */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
        <Link
          to={propertyLink}
          className="block h-full w-full outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] focus-visible:ring-inset"
          tabIndex={-1}
          aria-hidden="true"
        >
          <img
            src={cardImage}
            srcSet={cardImageSrcSet}
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            alt={property.title}
            width={640}
            height={480}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        </Link>

        {/* Top Badges Overlay */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-[#1b2e4b] shadow-xs backdrop-blur-xs">
              {property.type}
            </span>
            {property.verified && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white shadow-xs">
                <Check className="h-3 w-3" />
                <span>Verified</span>
              </span>
            )}
          </div>

          <div className="pointer-events-auto shrink-0 rounded-full bg-white/90 p-0.5 shadow-xs backdrop-blur-xs transition hover:bg-white">
            <WishlistButton propertyId={property.id} propertySlug={property.slug} iconOnly />
          </div>
        </div>

        {/* Bottom Badges Overlay: Instant Book & Rating */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
          {property.instantBook ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-[#1b2e4b]/95 px-2 py-1 text-xs font-semibold text-white shadow-xs backdrop-blur-xs">
              <Zap className="h-3 w-3 fill-amber-400 text-amber-400" />
              <span>Instant Book</span>
            </span>
          ) : (
            <span />
          )}

          {property.reviewScore || property.starRating ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-white/95 px-2 py-1 text-xs font-bold text-slate-800 shadow-xs backdrop-blur-xs">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              <span>
                {property.reviewScore
                  ? property.reviewScore.toFixed(1)
                  : `${property.starRating}.0`}
              </span>
            </span>
          ) : null}
        </div>
      </div>

      {/* Content Body */}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-amber-700">
          <MapPin className="h-3 w-3 shrink-0" />
          <span className="truncate">{property.location}</span>
        </div>

        <Link
          to={propertyLink}
          className="mt-1.5 block rounded outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
        >
          <h3 className="line-clamp-1 text-base font-bold text-slate-900 transition-colors duration-200 group-hover:text-[#1b2e4b] sm:text-lg">
            {property.title}
          </h3>
        </Link>

        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
          {property.summary}
        </p>

        <Link
          to={propertyLink}
          aria-label={`Show more about ${property.title}`}
          className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
        >
          <span>Show more</span>
          <ArrowRight className="h-3 w-3" />
        </Link>

        {/* Specifications Pills */}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium">
            <Users className="h-3 w-3 text-slate-500" />
            <span>
              {property.guests} {property.guests === 1 ? "guest" : "guests"}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium">
            <Bed className="h-3 w-3 text-slate-500" />
            <span>
              {property.bedrooms || property.beds}{" "}
              {(property.bedrooms || property.beds) === 1 ? "bed" : "beds"}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium">
            <Bath className="h-3 w-3 text-slate-500" />
            <span>
              {property.bathrooms} {property.bathrooms === 1 ? "bath" : "baths"}
            </span>
          </span>
        </div>

        {/* Footer: Price & CTA */}
        <div className="mt-auto flex items-end justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-slate-500">From</span>
            <div className="flex items-baseline gap-1">
              <span className="text-base font-bold text-slate-900 sm:text-lg">
                {formatINR(displayedNightlyPrice)}
              </span>
              <span className="text-xs text-slate-500">/ night</span>
            </div>
          </div>

          <Link
            to={propertyLink}
            aria-label={`See availability for ${property.title}`}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#1b2e4b] px-3.5 py-2 text-xs font-semibold text-white shadow-xs outline-none transition-all duration-200 hover:bg-[#243d64] hover:shadow-sm focus-visible:ring-2 focus-visible:ring-[#1b2e4b] focus-visible:ring-offset-1 active:scale-95"
          >
            <span>See availability</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export default PropertyCard;
