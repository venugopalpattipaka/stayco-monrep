import { WishlistButton } from "@/features/wishlist/WishlistButton";
import type { Property } from "@/types/property";
import { formatINR, withCommission } from "@/utils/format";
import { Bath, Bed, Camera, Check, ChevronRight, MapPin, Star, Users, Zap } from "lucide-react";
import { Link } from "react-router-dom";

type MobilePropertyCardProps = {
  property: Property;
  search?: string;
};

function optimizeThumb(src?: string): string {
  if (!src) return "";
  if (src.includes("images.unsplash.com")) {
    return src.replace(/w=\d+/, "w=720").replace(/q=\d+/, "q=75");
  }
  return src;
}

function thumbSrcSet(src?: string): string | undefined {
  if (!src || !src.includes("images.unsplash.com")) return undefined;
  return [400, 720, 1080]
    .map((w) => `${src.replace(/w=\d+/, `w=${w}`).replace(/q=\d+/, "q=75")} ${w}w`)
    .join(", ");
}

export function MobilePropertyCard({ property, search = "" }: MobilePropertyCardProps) {
  const link = `/properties/${property.slug}${search}`;
  const nightlyPrice = withCommission(property.pricePerNight, property.serviceFeePercent);
  const thumb = optimizeThumb(property.images[0]);
  const thumbSet = thumbSrcSet(property.images[0]);
  const photoCount = property.images.length;

  const highlightAmenity = property.amenities.find((item) =>
    /pool|lawn|garden|cricket|bonfire|jacuzzi|wifi/i.test(item),
  );

  return (
    <article className="overflow-hidden rounded-[22px] border border-slate-200/75 bg-white shadow-[0_4px_20px_rgba(15,23,42,0.05)] transition active:scale-[0.995]">
      {/* Full-bleed Rounded Photo Frame */}
      <div className="relative aspect-[16/9] w-full bg-slate-100">
        <Link to={link} className="block h-full w-full">
          <img
            src={thumb}
            srcSet={thumbSet}
            sizes="(max-width: 640px) 100vw, 512px"
            alt={property.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </Link>

        {/* Subtle bottom gradient for crisp badge readability */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />

        {/* Top Bar: Category Pill + Heart */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[var(--color-navy)] shadow-xs backdrop-blur-xs">
              {property.type}
            </span>
            {property.verified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs backdrop-blur-xs">
                <Check className="h-3 w-3" />
                <span>Verified</span>
              </span>
            ) : null}
          </div>

          <div className="pointer-events-auto rounded-full bg-white/90 p-0.5 shadow-sm backdrop-blur-xs">
            <WishlistButton propertyId={property.id} propertySlug={property.slug} iconOnly />
          </div>
        </div>

        {/* Bottom Overlay: Instant Book + Photo Counter */}
        <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2">
          {property.instantBook ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#1b2e4b]/90 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
              <Zap className="h-3 w-3 fill-amber-400 text-amber-400" />
              <span>Instant Book</span>
            </span>
          ) : (
            <span />
          )}

          {photoCount > 1 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
              <Camera className="h-3 w-3" />
              <span>{photoCount} photos</span>
            </span>
          ) : null}
        </div>
      </div>

      {/* Clean Real-App Card Typography */}
      <Link to={link} className="block px-4 py-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-1 text-[16px] font-bold leading-snug text-slate-900">
            {property.title}
          </h3>
          {property.reviewScore ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-slate-800">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <span>{property.reviewScore.toFixed(1)}</span>
            </span>
          ) : null}
        </div>

        <div className="mt-1 flex items-center gap-1 text-xs font-medium text-slate-500">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--color-amber)]" />
          <span className="truncate">{property.location}</span>
        </div>

        {/* Compact Inline Specs (Clean & Airy, Zero Heavy Pills) */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-600">
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5 text-slate-400" />
            {property.guests} guests
          </span>
          <span className="inline-flex items-center gap-1">
            <Bed className="h-3.5 w-3.5 text-slate-400" />
            {property.bedrooms} bed
          </span>
          <span className="inline-flex items-center gap-1">
            <Bath className="h-3.5 w-3.5 text-slate-400" />
            {property.bathrooms} bath
          </span>
          {highlightAmenity ? (
            <span className="font-semibold text-[var(--color-amber)]">· {highlightAmenity}</span>
          ) : null}
        </div>

        {/* Clean Price Row */}
        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
          <div className="flex items-baseline gap-1">
            <span className="text-[17px] font-extrabold text-[var(--color-navy)]">
              {formatINR(nightlyPrice)}
            </span>
            <span className="text-xs font-medium text-slate-500">/ night</span>
          </div>

          <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[var(--color-navy)]">
            <span>View details</span>
            <ChevronRight className="h-4 w-4 text-[var(--color-amber)]" />
          </span>
        </div>
      </Link>
    </article>
  );
}

export default MobilePropertyCard;
