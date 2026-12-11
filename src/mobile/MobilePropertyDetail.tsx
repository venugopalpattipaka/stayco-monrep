import AmenityIcon from "@/components/AmenityIcon";
import GuestAddOnsSelector from "@/components/GuestAddOnsSelector";
import { lazy, Suspense, useState } from "react";

const GuestLocationMap = lazy(() => import("@/components/GuestLocationMap"));
import {
  calculateSelectedAddOns,
  type SelectedAddOnInput,
} from "../../functions/src/domain/addOns";
import GuestReviews, { type GuestReview } from "@/components/GuestReviews";
import IndividualUnitPicker from "@/components/IndividualUnitPicker";
import PropertyHouseRules from "@/components/PropertyHouseRules";
import { WishlistButton } from "@/features/wishlist/WishlistButton";
import type { Quote } from "@/services/pricing";
import type { Property } from "@/types/property";
import { formatINR, withCommission } from "@/utils/format";
import { addIndiaDays, stayNights } from "@/utils/indiaDate";
import {
  ArrowRight,
  Bath,
  Bed,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Clock,
  MapPin,
  Navigation,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  Zap,
} from "lucide-react";
import { Link } from "react-router-dom";

type MobilePropertyDetailProps = {
  property: Property;
  galleryImages: string[];
  exactCoordinates: { latitude: number; longitude: number } | null;
  hasUnits: boolean;
  maxPropertyGuests: number;
  checkIn: string;
  checkOut: string;
  guests: number;
  adults: number;
  children: number;
  infants: number;
  propertySearch: string;
  estimate: Quote | null;
  dateError: string | null;
  datesBlocked: boolean;
  liveReviews: GuestReview[];
  recommended: Property[];
  today: string;
  selectedAddOns?: SelectedAddOnInput[];
  onChangeAddOns?: (next: SelectedAddOnInput[]) => void;
  onOpenDatesModal: () => void;
  onQuickDates: (checkIn: string, checkOut: string) => void;
  onOpenMap: () => void;
  onOpenPhotos: (index: number, mode: "grid" | "single") => void;
  onOpenAmenities: () => void;
  onShare: () => void;
  onReserve: () => void;
};

type DetailTab = "units" | "overview" | "amenities" | "location" | "reviews";

function optimizeHeroSrc(src?: string): string {
  if (!src) return "";
  if (src.includes("images.unsplash.com")) {
    return src.replace(/w=\d+/, "w=900").replace(/q=\d+/, "q=80");
  }
  return src;
}

function getWeekendDates(today: string, offsetWeeks = 0): [string, string] {
  const [y, m, d] = today.split("-").map(Number);
  const base = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const day = base.getUTCDay(); // 0=Sun..6=Sat
  const daysToFriday = (5 - day + 7) % 7 + offsetWeeks * 7;
  const start = addIndiaDays(today, daysToFriday);
  const end = addIndiaDays(start, 2);
  return [start, end];
}

function cancellationSummaryText(policy?: string): string {
  const lower = (policy ?? "").toLowerCase();
  if (lower.includes("strict")) {
    return "Strict policy: Non-refundable within 7 days of check-in; partial refunds may apply earlier per listing terms.";
  }
  if (lower.includes("moderate")) {
    return "Moderate policy: Full refund up to 5 days prior to check-in minus processing fees.";
  }
  return "Flexible policy: Cancel up to 48 hours prior to check-in for a full refund minus processing fees.";
}

export function MobilePropertyDetail({
  property,
  galleryImages,
  exactCoordinates,
  hasUnits,
  maxPropertyGuests,
  checkIn,
  checkOut,
  guests,
  adults,
  children,
  infants,
  propertySearch,
  estimate,
  dateError,
  datesBlocked,
  liveReviews,
  recommended,
  today,
  selectedAddOns = [],
  onChangeAddOns,
  onOpenDatesModal,
  onQuickDates,
  onOpenMap,
  onOpenPhotos,
  onOpenAmenities,
  onShare,
  onReserve,
}: MobilePropertyDetailProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>(hasUnits ? "units" : "overview");
  const [descExpanded, setDescExpanded] = useState(false);

  const nightlyPrice = withCommission(property.pricePerNight, property.serviceFeePercent);
  const nights = checkIn && checkOut && checkOut > checkIn ? stayNights(checkIn, checkOut) : 0;

  const [friStart, friEnd] = getWeekendDates(today, 0);
  const tonightEnd = addIndiaDays(today, 1);

  const guestLabel = (() => {
    const parts = [`${adults} adult${adults === 1 ? "" : "s"}`];
    if (children) parts.push(`${children} child${children === 1 ? "" : "ren"}`);
    if (infants) parts.push(`${infants} infant${infants === 1 ? "" : "s"}`);
    return parts.join(", ");
  })();

  const tabs: Array<{ id: DetailTab; label: string }> = hasUnits
    ? [
        { id: "units", label: `Units (${property.units?.length || "Rates"})` },
        { id: "overview", label: "Overview" },
        { id: "location", label: "Map & Amenities" },
        { id: "reviews", label: "Rules & Reviews" },
      ]
    : [
        { id: "overview", label: "Overview" },
        { id: "amenities", label: `Amenities (${property.amenities.length})` },
        { id: "location", label: "Map & Rules" },
        { id: "reviews", label: `Reviews${liveReviews.length ? ` (${liveReviews.length})` : ""}` },
      ];

  const canDirectReserve = Boolean(
    !hasUnits && checkIn && checkOut && estimate && !dateError && !datesBlocked,
  );
  const addOnsCalc = calculateSelectedAddOns(property.addOns, selectedAddOns, {
    nights: Math.max(1, nights),
    guests,
  });
  const estimatedGrandTotal = (estimate?.total ?? 0) + addOnsCalc.addOnsTotal;

  return (
    <div className="min-h-full bg-[#f8f9fb] pb-24">
      {/* Full-bleed Swipeable Photo Hero */}
      <div className="relative h-[236px] w-full bg-slate-200">
        {galleryImages.length > 0 ? (
          <div className="no-scrollbar flex h-full w-full snap-x snap-mandatory overflow-x-auto">
            {galleryImages.slice(0, 8).map((src, idx) => (
              <button
                key={`${src}-${idx}`}
                type="button"
                aria-label={`View photo ${idx + 1}`}
                onClick={() => onOpenPhotos(idx, "single")}
                className="relative h-full w-full shrink-0 snap-center overflow-hidden bg-slate-200"
              >
                <img
                  src={optimizeHeroSrc(src)}
                  alt={`${property.title} photo ${idx + 1}`}
                  loading={idx === 0 ? "eager" : "lazy"}
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-xs font-medium text-slate-500">
            Photos coming soon
          </div>
        )}

        {/* Top gradient + Floating Share & Wishlist overlay */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/35 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent" />

        <div className="absolute right-3 top-3 flex items-center gap-2">
          <button
            type="button"
            aria-label="Share property"
            onClick={onShare}
            className="grid h-9 w-9 place-items-center rounded-full bg-white/95 text-slate-800 shadow-sm backdrop-blur-xs active:scale-95"
          >
            <Share2 className="h-4 w-4" />
          </button>
          <div className="rounded-full bg-white/95 p-0.5 shadow-sm backdrop-blur-xs">
            <WishlistButton propertyId={property.id} propertySlug={property.slug} iconOnly />
          </div>
        </div>

        {galleryImages.length > 0 ? (
          <button
            type="button"
            onClick={() => onOpenPhotos(0, "grid")}
            className="absolute bottom-6 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-xs active:scale-95"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>
              {galleryImages.length} {galleryImages.length === 1 ? "photo" : "photos"}
            </span>
          </button>
        ) : null}
      </div>

      {/* Main Curved Sheet Header + Quick Booking Bar */}
      <div className="relative -mt-4 rounded-t-[24px] bg-white px-4 pt-4 pb-3 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
        {/* Compact Badges */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-[var(--color-navy)]">
            {property.type}
          </span>
          {property.verified ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
              <Check className="h-3 w-3" />
              Verified
            </span>
          ) : null}
          {property.instantBook ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
              <Zap className="h-3 w-3 fill-amber-500 text-amber-500" />
              Instant Book
            </span>
          ) : null}
          {(property.reviewScore || property.starRating) ? (
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-900">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              {property.reviewScore ? property.reviewScore.toFixed(1) : `${property.starRating}.0`}
            </span>
          ) : null}
        </div>

        {/* Title & Location */}
        <h1 className="mt-2 text-[20px] font-extrabold leading-tight tracking-tight text-slate-900">
          {property.title}
        </h1>

        <button
          type="button"
          onClick={onOpenMap}
          className="mt-1 flex w-full items-center justify-between gap-2 text-left text-xs font-medium text-slate-600"
        >
          <span className="inline-flex min-w-0 items-center gap-1">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--color-amber)]" />
            <span className="truncate">{property.publicLocation || property.location}</span>
          </span>
          <span className="shrink-0 font-bold text-[var(--color-navy)] underline">Map</span>
        </button>

        {/* Compact Single-Row Specs */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-600">
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5 text-slate-400" />
            {maxPropertyGuests} guests
          </span>
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <Bed className="h-3.5 w-3.5 text-slate-400" />
            {property.bedrooms} bed
          </span>
          <span>·</span>
          <span className="inline-flex items-center gap-1">
            <Bath className="h-3.5 w-3.5 text-slate-400" />
            {property.bathrooms} bath
          </span>
          {property.checkIn || property.checkOut ? (
            <>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                {property.checkIn ? `In ${property.checkIn}` : ""}
                {property.checkIn && property.checkOut ? " · " : ""}
                {property.checkOut ? `Out ${property.checkOut}` : ""}
              </span>
            </>
          ) : null}
        </div>

        {/* Always-Visible 1-Tap Trip Dates & Guests Bar */}
        <div className="mt-3.5 rounded-2xl border border-slate-200/90 bg-slate-50/80 p-3">
          <button
            type="button"
            onClick={onOpenDatesModal}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-[var(--color-navy)] shadow-2xs border border-slate-200/70">
                <Calendar className="h-4 w-4 text-[var(--color-amber)]" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-slate-900">
                  {checkIn && checkOut
                    ? `${checkIn} → ${checkOut}${nights > 0 ? ` (${nights}N)` : ""}`
                    : "Select dates to calculate total"}
                </p>
                <p className="truncate text-[11px] font-medium text-slate-500">{guestLabel}</p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-[var(--color-navy)] border border-slate-200 shadow-2xs">
              {checkIn && checkOut ? "Edit" : "Pick"}
            </span>
          </button>

          {/* 1-Tap Quick Date Presets when dates are empty */}
          {(!checkIn || !checkOut) && (
            <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-200/70 pt-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
                Quick pick:
              </span>
              <button
                type="button"
                onClick={() => onQuickDates(today, tonightEnd)}
                className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 active:bg-slate-100"
              >
                Tonight (1N)
              </button>
              <button
                type="button"
                onClick={() => onQuickDates(friStart, friEnd)}
                className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 active:bg-amber-100"
              >
                This Weekend
              </button>
            </div>
          )}

          {dateError ? (
            <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700">
              {dateError}
            </p>
          ) : datesBlocked ? (
            <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800">
              Selected dates are booked/blocked. Tap Edit to pick other dates.
            </p>
          ) : null}
        </div>
      </div>

      {/* Sticky Segmented Section Tabs (Eliminates Long Scrolling!) */}
      <div className="sticky top-[calc(3.5rem+var(--safe-area-top))] z-20 border-y border-slate-200/90 bg-white/95 backdrop-blur-md">
        <div
          role="tablist"
          aria-label="Property sections"
          className="no-scrollbar flex items-center gap-1 overflow-x-auto px-3 py-2"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-[var(--color-navy)] text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tab Body (Zero Vertical Bloat) */}
      <div className="space-y-3 px-4 pt-3">
        {/* UNITS TAB (Multi-unit default) */}
        {activeTab === "units" && hasUnits ? (
          <section id="availability" className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Choose your unit</h2>
                <p className="text-[11px] text-slate-500">Tap + to select rooms & reserve immediately</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Live rates
              </span>
            </div>
            <IndividualUnitPicker
              adults={adults}
              children={children}
              infants={infants}
              onResetSearch={onOpenDatesModal}
              onChangeDates={onOpenDatesModal}
              propertyId={property.id}
              propertyTitle={property.title}
              fallbackImage={property.images[0]}
              stayCheckIn={property.checkIn}
              stayCheckOut={checkIn && checkOut && checkIn === checkOut ? "23:59" : property.checkOut}
              cancellationPolicy={property.cancellationPolicy}
              checkIn={checkIn}
              checkOut={checkOut}
              guests={guests}
              previewUnits={property.units}
              weekendPremium={property.weekendPremium}
              serviceFeePercent={property.serviceFeePercent}
              bookingEnabled={
                property.individualUnitBookingEnabled === true || property.inventoryVersion === 2
              }
              dateError={dateError}
              occupancyLabel={guestLabel}
            />
          </section>
        ) : null}

        {/* OVERVIEW TAB */}
        {activeTab === "overview" ? (
          <div className="space-y-3">
            {/* Instant Price Summary Card for single-unit stays */}
            {!hasUnits && estimate ? (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Price summary ({estimate.nights} {estimate.nights === 1 ? "night" : "nights"})
                  </span>
                  <span className="text-base font-extrabold text-[var(--color-navy)]">
                    {formatINR(estimate.total)}
                  </span>
                </div>
                <dl className="mt-2.5 space-y-1.5 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <dt>Accommodation</dt>
                    <dd className="font-semibold text-slate-900">{formatINR(estimate.accommodation)}</dd>
                  </div>
                  {estimate.cleaningFee > 0 ? (
                    <div className="flex justify-between">
                      <dt>Cleaning fee</dt>
                      <dd className="font-semibold text-slate-900">{formatINR(estimate.cleaningFee)}</dd>
                    </div>
                  ) : null}
                  {estimate.extraGuestFee > 0 ? (
                    <div className="flex justify-between">
                      <dt>Extra guest charges</dt>
                      <dd className="font-semibold text-slate-900">{formatINR(estimate.extraGuestFee)}</dd>
                    </div>
                  ) : null}
                  {estimate.serviceFee > 0 ? (
                    <div className="flex justify-between">
                      <dt>Commission included</dt>
                      <dd className="font-semibold text-slate-900">{formatINR(estimate.serviceFee)}</dd>
                    </div>
                  ) : null}
                  {estimate.taxes > 0 ? (
                    <div className="flex justify-between">
                      <dt>Taxes</dt>
                      <dd className="font-semibold text-slate-900">{formatINR(estimate.taxes)}</dd>
                    </div>
                  ) : null}
                  {addOnsCalc.addOnsTotal > 0 ? (
                    <>
                      <div className="flex justify-between text-emerald-700">
                        <dt>Add-ons ({addOnsCalc.lines.length})</dt>
                        <dd className="font-bold">+{formatINR(addOnsCalc.addOnsTotal)}</dd>
                      </div>
                      <div className="flex justify-between border-t border-slate-100 pt-1.5 text-slate-900">
                        <dt className="font-bold">Total with add-ons</dt>
                        <dd className="font-extrabold text-[var(--color-navy)]">
                          {formatINR(estimatedGrandTotal ?? estimate.total + addOnsCalc.addOnsTotal)}
                        </dd>
                      </div>
                    </>
                  ) : null}
                </dl>
              </div>
            ) : null}

            {/* Optional Stay Add-ons (Pre-selectable on Mobile App too) */}
            {property.addOns && property.addOns.length > 0 && onChangeAddOns ? (
              <GuestAddOnsSelector
                compact
                addOns={property.addOns}
                selected={selectedAddOns}
                nights={Math.max(1, nights)}
                guests={guests}
                onChange={onChangeAddOns}
              />
            ) : null}

            {/* About this stay */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <h2 className="text-sm font-extrabold text-slate-900">About this stay</h2>
              <p
                className={`mt-1.5 text-xs leading-relaxed text-slate-600 ${
                  descExpanded ? "" : "line-clamp-3"
                }`}
              >
                {property.summary || property.description}
              </p>
              <button
                type="button"
                onClick={() => setDescExpanded((v) => !v)}
                className="mt-1.5 text-xs font-bold text-[var(--color-navy)] underline"
              >
                {descExpanded ? "Show less" : "Read more"}
              </button>

              {/* Top 4 Quick Amenities preview */}
              {property.amenities.length > 0 ? (
                <div className="mt-3.5 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Top highlights</span>
                    <button
                      type="button"
                      onClick={onOpenAmenities}
                      className="text-xs font-bold text-[var(--color-navy)] underline"
                    >
                      All {property.amenities.length}
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {property.amenities.slice(0, 4).map((amenity) => (
                      <div
                        key={amenity}
                        className="flex items-center gap-2 rounded-xl bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700"
                      >
                        <AmenityIcon name={amenity} />
                        <span className="truncate">{amenity}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>

            {/* Compact Host Card */}
            <section className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#1b2e4b] text-base font-bold text-white">
                {property.host.name ? property.host.name.charAt(0).toUpperCase() : "H"}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-bold text-slate-900">{property.host.name}</p>
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                </div>
                <p className="truncate text-xs text-slate-500">
                  {property.host.note || property.host.role || "Verified StayCo host"}
                </p>
              </div>
            </section>
          </div>
        ) : null}

        {/* AMENITIES TAB */}
        {activeTab === "amenities" ? (
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">What this place offers</h2>
              {property.amenities.length > 10 ? (
                <button
                  type="button"
                  onClick={onOpenAmenities}
                  className="text-xs font-bold text-[var(--color-navy)] underline"
                >
                  View all {property.amenities.length}
                </button>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {property.amenities.slice(0, 10).map((amenity) => (
                <div
                  key={amenity}
                  className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-xs font-medium text-slate-800"
                >
                  <AmenityIcon name={amenity} />
                  <span className="truncate">{amenity}</span>
                </div>
              ))}
            </div>
            {property.amenities.length > 10 ? (
              <button
                type="button"
                onClick={onOpenAmenities}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-800"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                <span>Show all {property.amenities.length} amenities</span>
              </button>
            ) : null}
          </section>
        ) : null}

        {/* LOCATION / MAP & RULES TAB */}
        {activeTab === "location" ? (
          <div className="space-y-3">
            <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">Where you will stay</h2>
                  <p className="text-xs text-slate-500">{property.publicLocation || property.location}</p>
                </div>
                <button
                  type="button"
                  onClick={onOpenMap}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1b2e4b] px-3 py-1.5 text-[11px] font-bold text-white"
                >
                  <Navigation className="h-3 w-3" />
                  <span>Full map</span>
                </button>
              </div>
              <div className="relative h-44 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                {exactCoordinates ? (
                  <Suspense
                    fallback={
                      <div className="flex h-full items-center justify-center text-xs text-slate-400">
                        Loading map...
                      </div>
                    }
                  >
                    <GuestLocationMap
                      latitude={exactCoordinates.latitude}
                      longitude={exactCoordinates.longitude}
                      title={property.title}
                    />
                  </Suspense>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-500">
                    Approximate area shared after booking
                  </div>
                )}
              </div>
              {property.transportDetails ? (
                <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                  <strong className="text-slate-800">Getting there:</strong> {property.transportDetails}
                </p>
              ) : null}
            </section>

            {hasUnits && property.amenities.length > 0 ? (
              <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Amenities</h3>
                  <button
                    type="button"
                    onClick={onOpenAmenities}
                    className="text-xs font-bold text-[var(--color-navy)] underline"
                  >
                    View all {property.amenities.length}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {property.amenities.slice(0, 6).map((amenity) => (
                    <div
                      key={amenity}
                      className="flex items-center gap-2 rounded-xl bg-slate-50 p-2 text-xs font-medium text-slate-700"
                    >
                      <AmenityIcon name={amenity} />
                      <span className="truncate">{amenity}</span>
                    </div>
                  ))}
                </div>
              </section>
            ) : (
              <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs space-y-3">
                <PropertyHouseRules property={property} availabilityAnchor="availability" />
                <div className="border-t border-slate-100 pt-3">
                  <p className="text-xs font-bold text-slate-900">
                    Cancellation: {property.cancellationPolicy || "Flexible Cancellation"}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    {cancellationSummaryText(property.cancellationPolicy)}
                  </p>
                </div>
              </section>
            )}
          </div>
        ) : null}

        {/* REVIEWS (OR RULES & REVIEWS) TAB */}
        {activeTab === "reviews" ? (
          <div className="space-y-3">
            {hasUnits ? (
              <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs space-y-3">
                <PropertyHouseRules property={property} availabilityAnchor="availability" />
                <div className="border-t border-slate-100 pt-3">
                  <p className="text-xs font-bold text-slate-900">
                    Cancellation: {property.cancellationPolicy || "Flexible Cancellation"}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    {cancellationSummaryText(property.cancellationPolicy)}
                  </p>
                </div>
              </section>
            ) : null}

            <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
              <GuestReviews reviews={liveReviews} availabilityAnchor={hasUnits ? "availability" : "stay-search"} />
            </section>
          </div>
        ) : null}

        {/* Compact Horizontal Similar Stays Strip */}
        {recommended.length > 0 ? (
          <section className="pt-2">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">Similar stays</h2>
              <Link to="/search" className="inline-flex items-center gap-0.5 text-xs font-bold text-[var(--color-navy)]">
                <span>See all</span>
                <ChevronRight className="h-3.5 w-3.5 text-[var(--color-amber)]" />
              </Link>
            </div>
            <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1">
              {recommended.map((item) => (
                <Link
                  key={item.id}
                  to={`/properties/${item.slug}${propertySearch}`}
                  className="w-[210px] shrink-0 snap-start overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs"
                >
                  <div className="aspect-[16/10] w-full bg-slate-100">
                    <img
                      src={optimizeHeroSrc(item.images[0])}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-2.5">
                    <p className="line-clamp-1 text-xs font-bold text-slate-900">{item.title}</p>
                    <p className="line-clamp-1 text-[11px] text-slate-500">{item.location}</p>
                    <p className="mt-1 text-xs font-extrabold text-[var(--color-navy)]">
                      {formatINR(withCommission(item.pricePerNight, item.serviceFeePercent))}
                      <span className="font-normal text-slate-500"> / night</span>
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </div>

      {/* Fixed Bottom One-Tap Reserve Bar (Single-unit properties) */}
      {!hasUnits ? (
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] shadow-[0_-8px_24px_rgba(15,23,42,0.1)] backdrop-blur-md">
          <div className="min-w-0">
            <p className="text-base font-extrabold text-slate-900">
              {canDirectReserve && estimate
                ? formatINR(estimatedGrandTotal)
                : formatINR(nightlyPrice)}
              <span className="text-xs font-normal text-slate-500">
                {canDirectReserve && estimate
                  ? ` total (${estimate.nights}N)`
                  : " / night"}
              </span>
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {checkIn && checkOut ? `${checkIn} → ${checkOut}` : "Tap to select dates & book"}
            </p>
          </div>
          <button
            type="button"
            onClick={canDirectReserve ? onReserve : onOpenDatesModal}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1b2e4b] px-5 text-sm font-bold text-white shadow-xs transition active:scale-95"
          >
            <span>
              {canDirectReserve
                ? "I'll Reserve"
                : datesBlocked
                  ? "Change dates"
                  : "Pick dates"}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default MobilePropertyDetail;
