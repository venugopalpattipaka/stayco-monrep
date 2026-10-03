import { BathIcon, BedIcon, GuestsIcon } from "@/components/icons";
import AmenityIcon from "@/components/AmenityIcon";
import { Modal } from "@/components/Modal";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { PropertyCard } from "@/components/PropertyCard";
import IndividualUnitPicker from "@/components/IndividualUnitPicker";
import GuestReviews from "@/components/GuestReviews";
import GuestLocationMap from "@/components/GuestLocationMap";
import PropertyHouseRules from "@/components/PropertyHouseRules";
import { WishlistButton } from "@/features/wishlist/WishlistButton";
import { calculateQuote } from "@/services/pricing";
import { validateStayRules } from "@/services/availabilityService";
import { publicPropertyRepository } from "@/services/propertyService";
import { propertyCoordinates } from "@/services/locationSearch";
import { properties as catalogueProperties } from "@/data/properties";
import type { Property } from "@/types/property";
import { formatINR, withCommission } from "@/utils/format";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

export function PropertyPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const selectedCheckIn = searchParams.get("checkIn") ?? "";
  const selectedCheckOut = searchParams.get("checkOut") ?? "";
  const selectedAdults = positiveNumber(
    searchParams.get("adults"),
    positiveNumber(searchParams.get("guests"), 2),
  );
  const selectedChildren = nonNegativeNumber(searchParams.get("children"));
  const selectedInfants = nonNegativeNumber(searchParams.get("infants"));
  const [property, setProperty] = useState<Property | null | undefined>(undefined);
  const [similar, setSimilar] = useState<Property[]>([]);
  const [checkIn, setCheckIn] = useState(selectedCheckIn);
  const [checkOut, setCheckOut] = useState(selectedCheckOut);
  const [adults, setAdults] = useState(selectedAdults);
  const [children, setChildren] = useState(selectedChildren);
  const [infants, setInfants] = useState(selectedInfants);
  const [draftAdults, setDraftAdults] = useState(selectedAdults);
  const [draftChildren, setDraftChildren] = useState(selectedChildren);
  const [draftInfants, setDraftInfants] = useState(selectedInfants);
  const [guestPickerOpen, setGuestPickerOpen] = useState(false);
  const [photoIndex, setPhotoIndex] = useState<number | null>(null);
  const [galleryMode, setGalleryMode] = useState<"grid" | "single" | null>(null);
  const [mapOpen, setMapOpen] = useState(searchParams.get("map") === "1");
  const [shareMessage, setShareMessage] = useState("");
  const [searchRevision, setSearchRevision] = useState(0);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [dateToast, setDateToast] = useState<string | null>(null);
  const guestPickerRef = useRef<HTMLDivElement>(null);
  const recommendationsRef = useRef<HTMLDivElement>(null);
  const guests = adults + children;
  const draftGuests = draftAdults + draftChildren;
  const today = new Date().toISOString().slice(0, 10);
  const earliestCheckIn = addCalendarDays(today, 1);
  const earliestCheckOut = checkIn ? addCalendarDays(checkIn, 1) : earliestCheckIn;
  useEffect(() => {
    let active = true;
    const loadProperty = () => {
      void publicPropertyRepository.getBySlug(slug).then((item) => {
        if (!active) return;
        setProperty(item);
        if (item)
          void publicPropertyRepository.similar(item, 8).then((items) => {
            if (active) setSimilar(items);
          });
      });
    };
    loadProperty();
    const refresh = () => {
      if (document.visibilityState === "visible") loadProperty();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [slug]);
  useEffect(() => {
    setCheckIn(selectedCheckIn);
    setCheckOut(selectedCheckOut);
    setAdults(selectedAdults);
    setChildren(selectedChildren);
    setInfants(selectedInfants);
    setDraftAdults(selectedAdults);
    setDraftChildren(selectedChildren);
    setDraftInfants(selectedInfants);
  }, [selectedAdults, selectedCheckIn, selectedCheckOut, selectedChildren, selectedInfants]);
  useEffect(() => {
    const closeGuestPicker = (event: MouseEvent) => {
      if (!guestPickerRef.current?.contains(event.target as Node)) setGuestPickerOpen(false);
    };
    document.addEventListener("mousedown", closeGuestPicker);
    return () => document.removeEventListener("mousedown", closeGuestPicker);
  }, []);
  useEffect(() => {
    const nextDateError =
      property && checkIn && checkOut
        ? validateStayRules(
            checkIn,
            checkOut,
            { minimumStay: property.minimumStay ?? 1, allowSameDayBooking: false },
            today,
          )
        : null;
    if (!nextDateError) {
      setDateToast(null);
      return;
    }
    setDateToast(nextDateError);
    const timer = window.setTimeout(() => setDateToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [checkIn, checkOut, property, today]);
  if (property === undefined)
    return (
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <LoadingSkeleton className="h-[600px]" />
      </section>
    );
  if (!property)
    return (
      <section className="px-4 py-4 sm:px-6">
        <div className="mx-auto max-w-3xl rounded-[32px] border border-[var(--color-border)] bg-white p-6 text-center">
          <h1 className="font-display text-4xl text-[var(--color-navy)]">
            This stay is not available
          </h1>
          <p className="mt-4 text-sm leading-7 text-[var(--color-muted-text)]">
            The property may be unavailable, unpublished, or the link is incorrect.
          </p>

          <Link
            to="/search"
            className="focus-ring mt-6 inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white"
          >
            Browse stays
          </Link>
        </div>
      </section>
    );
  const hasUnits = Boolean(property.individualUnitBookingEnabled || property.units?.length);
  const maxPropertyGuests = property.units?.length
    ? property.units.reduce(
        (total, unit) => total + unit.maxGuests * Math.max(1, unit.quantity ?? 1),
        0,
      )
    : property.guests;
  const recommended = (
    similar.length ? similar : catalogueProperties.filter((item) => item.id !== property.id)
  ).slice(0, 8);
  let estimate = null;
  const dateError =
    checkIn && checkOut
      ? validateStayRules(
          checkIn,
          checkOut,
          {
            minimumStay: property?.minimumStay ?? 1,
            allowSameDayBooking: false,
          },
        today,
      )
      : null;
  if (checkIn && checkOut) {
    try {
      estimate = calculateQuote({
        checkIn,
        checkOut,
        guests,
        includedGuests: property.includedGuests ?? property.guests,
        baseNightlyRate: property.pricePerNight,
        weekendNightlyRate: property.weekendNightlyRate,
        cleaningFee: property.cleaningFee,
        extraGuestFee: property.extraGuestFee ?? 0,
        serviceFeePercent: property.serviceFeePercent ?? 8,
        taxPercent: property.taxPercent ?? 0,
      });
    } catch {
      estimate = null;
    }
  }
  const stayDetails = (
    <>
      <Detail title="Your host">
        <div className="rounded-[24px] border border-[var(--color-border)] bg-white p-5">
          <p className="font-semibold text-[var(--color-navy)]">{property.host.name}</p>
          <p className="mt-1 text-sm text-[var(--color-muted-text)]">{property.host.role}</p>
          <p className="mt-3 text-sm leading-7 text-[var(--color-muted-text)]">
            {property.host.note}
          </p>
        </div>
      </Detail>
    </>
  );
  const galleryImages = property.images.filter(Boolean);
  const galleryReviewPanel = (
    <aside
      aria-label="Guest reviews"
      className="min-h-0 overflow-y-auto rounded-xl border border-[var(--color-border)] bg-white p-4"
    >
      <div className="flex items-start gap-3 border-b border-[var(--color-border)] pb-4">
        <span className="grid size-9 place-items-center rounded bg-[var(--color-navy)] text-sm font-semibold text-white">
          -
        </span>
        <div>
          <p className="font-semibold text-[var(--color-navy)]">Guest reviews</p>
          <p className="text-xs text-[var(--color-muted-text)]">Not rated yet</p>
        </div>
      </div>
      <p className="mt-5 text-sm font-semibold text-[var(--color-navy)]">
        See what guests loved the most
      </p>
      <p className="mt-3 text-sm leading-6 text-[var(--color-muted-text)]">
        Guest reviews are not available for this property yet. Ratings and guest experiences will
        appear here when available.
      </p>
    </aside>
  );
  const exactCoordinates = propertyCoordinates(property);
  return (
    <>
      {dateToast ? (
        <div
          role="alert"
          className="fixed inset-x-4 top-20 z-[70] mx-auto max-w-md rounded-2xl border border-red-200 bg-white px-4 py-3 text-sm font-semibold text-red-800 shadow-[0_18px_45px_rgba(27,46,75,0.2)]"
        >
          {dateToast}
        </div>
      ) : null}
      {mapOpen && (
        <Modal title="Explore the area" fullScreen onClose={() => setMapOpen(false)}>
          <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(200px,1fr)] gap-3 overflow-y-auto md:grid-cols-[300px_minmax(0,1fr)] md:grid-rows-1">
            <aside className="min-w-0 space-y-3 md:overflow-y-auto">
              <div className="flex gap-3 md:block">
                {property.images[0] && (
                  <img
                    src={property.images[0]}
                    alt={property.title}
                    className="h-24 w-28 rounded-lg object-cover md:mb-3 md:h-44 md:w-full"
                  />
                )}
                <div>
                  <h3 className="text-lg font-semibold text-[var(--color-navy)]">
                    {property.title}
                  </h3>
                  <p className="mt-1 text-sm text-[var(--color-muted-text)]">
                    {property.publicLocation || property.location}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[var(--color-border)] py-3">
                <p className="text-sm">
                  From <strong>{formatINR(withCommission(property.pricePerNight, property.serviceFeePercent))}</strong>
                  <span className="block text-xs text-[var(--color-muted-text)]">
                    per night, commission included
                  </span>
                </p>
                <a
                  href={hasUnits ? "#availability" : "#stay-search"}
                  onClick={() => setMapOpen(false)}
                  className="focus-ring rounded-md bg-[var(--color-navy)] px-4 py-3 text-sm font-semibold !text-white"
                >
                  See availability
                </a>
              </div>
              {property.transportDetails && (
                <p className="whitespace-pre-line break-words text-sm">
                  {property.transportDetails}
                </p>
              )}
              <p className="text-xs text-[var(--color-muted-text)]">
                Approximate area only. Exact address and directions are shared after reservation
                confirmation.
              </p>
            </aside>
            <div className="relative min-h-[240px] overflow-hidden rounded-lg border border-[var(--color-border)]">
              {exactCoordinates ? (
                <GuestLocationMap
                  latitude={exactCoordinates.latitude}
                  longitude={exactCoordinates.longitude}
                  title={property.title}
                />
              ) : (
                <p className="p-5 text-sm text-[var(--color-muted-text)]">
                  Exact map coordinates are not available yet.
                </p>
              )}
            </div>
          </div>
        </Modal>
      )}
      {photoIndex !== null && galleryMode !== null && galleryImages.length > 0 && (
        <Modal
          title={`${property.title} gallery`}
          fullScreen
          hideHeader
          onClose={() => setPhotoIndex(null)}
          topBar={
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-[var(--color-border)] pb-3">
              <button
                type="button"
                onClick={() =>
                  galleryMode === "single" ? setGalleryMode("grid") : setPhotoIndex(null)
                }
                className="focus-ring justify-self-start text-sm font-semibold text-[var(--color-navy)]"
              >
                <span className="mr-2 text-lg" aria-hidden="true">
                  &larr;
                </span>
                {galleryMode === "single" ? "Gallery" : "Back"}
              </button>
              <div className="flex items-center gap-3">
                <h2
                  id="modal-title"
                  className="hidden truncate text-sm font-semibold text-[var(--color-navy)] sm:block"
                >
                  {property.title}
                </h2>
                <a
                  href={hasUnits ? "#availability" : "#stay-search"}
                  onClick={() => {
                    setPhotoIndex(null);
                    setGalleryMode(null);
                  }}
                  className="focus-ring rounded-lg bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold !text-white"
                >
                  Reserve now
                </a>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPhotoIndex(null);
                  setGalleryMode(null);
                }}
                className="focus-ring justify-self-end text-sm font-semibold text-[var(--color-navy)]"
              >
                Close{" "}
                <span className="ml-2 text-xl font-normal" aria-hidden="true">
                  x
                </span>
              </button>
            </div>
          }
        >
          {galleryMode === "grid" ? (
            <div className="grid min-h-0 flex-1 gap-4 overflow-hidden lg:grid-cols-[minmax(0,1fr)_280px]">
              <div className="min-h-0 overflow-y-auto pr-1">
                <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
                  {galleryImages.map((src, index) => (
                    <button
                      key={`${src}:${index}`}
                      type="button"
                      aria-label={`Open photo ${index + 1} of ${galleryImages.length}`}
                      onClick={() => {
                        setPhotoIndex(index);
                        setGalleryMode("single");
                      }}
                      className="focus-ring group relative aspect-[4/3] overflow-hidden rounded-xl bg-[var(--color-surface)]"
                    >
                      <GalleryImage
                        src={src}
                        alt={`${property.title}, photo ${index + 1}`}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              </div>
              {galleryReviewPanel}
            </div>
          ) : (
            <div className="grid min-h-0 flex-1 gap-4 overflow-hidden lg:grid-cols-[minmax(0,1fr)_280px]">
              <div className="flex min-h-0 flex-col items-center justify-center overflow-hidden rounded-xl bg-[var(--color-surface)] p-3 sm:p-5">
                <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
                  <GalleryImage
                    key={galleryImages[photoIndex]}
                    src={galleryImages[photoIndex]}
                    alt={`${property.title}, photo ${photoIndex + 1}`}
                    className="max-h-full w-full rounded-xl object-contain"
                  />
                  {galleryImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous photo"
                        onClick={() =>
                          setPhotoIndex(
                            (photoIndex - 1 + galleryImages.length) % galleryImages.length,
                          )
                        }
                        className="focus-ring absolute left-2 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-2xl text-[var(--color-navy)] shadow-lg"
                      >
                        &larr;
                      </button>
                      <button
                        type="button"
                        aria-label="Next photo"
                        onClick={() => setPhotoIndex((photoIndex + 1) % galleryImages.length)}
                        className="focus-ring absolute right-2 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-2xl text-[var(--color-navy)] shadow-lg"
                      >
                        &rarr;
                      </button>
                    </>
                  )}
                </div>
                <p className="mt-3 text-sm font-semibold text-[var(--color-navy)]">
                  {photoIndex + 1} / {galleryImages.length}
                </p>
                <div
                  className="mt-3 flex max-w-full gap-2 overflow-x-auto pb-1"
                  aria-label="Photo thumbnails"
                >
                  {galleryImages.map((src, index) => (
                    <button
                      key={`${src}:${index}`}
                      type="button"
                      aria-label={`Show photo ${index + 1}`}
                      aria-pressed={photoIndex === index}
                      onClick={() => setPhotoIndex(index)}
                      className={`focus-ring h-16 w-24 shrink-0 overflow-hidden rounded-md border-2 ${photoIndex === index ? "border-blue-600" : "border-transparent opacity-70 hover:opacity-100"}`}
                    >
                      <GalleryImage src={src} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
              {galleryReviewPanel}
            </div>
          )}
        </Modal>
      )}
      <section id="overview" className="scroll-mt-24 px-4 pb-0 pt-3 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <nav aria-label="Breadcrumb" className="mb-2 text-xs text-[var(--color-navy)]">
            <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {[
                { label: "Home", to: "/" },
                { label: "Stays", to: "/search" },
                { label: property.type, to: `/search?type=${encodeURIComponent(property.type)}` },
                ...Array.from(
                  new Set(
                    property.location
                      .split(",")
                      .map((part) => part.trim())
                      .filter(Boolean)
                      .reverse(),
                  ),
                ).map((label) => ({
                  label,
                  to: `/search?${new URLSearchParams({ type: property.type, destination: label })}`,
                })),
              ].map((crumb, index) => (
                <li key={`${index}-${crumb.label}`} className="flex items-center gap-2">
                  <Link to={crumb.to} className="focus-ring py-1 !text-blue-600 hover:underline">
                    {crumb.label}
                  </Link>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    className="h-3 w-3 shrink-0 text-[var(--color-muted-text)]"
                    fill="none"
                    stroke="currentColor"
                  >
                    <path d="m6 3 5 5-5 5" />
                  </svg>
                </li>
              ))}
              <li className="min-w-0 break-words py-1">
                <a href="#overview" aria-current="page" className="focus-ring hover:underline">
                  {property.title}
                </a>
              </li>
            </ol>
          </nav>
          <nav
            aria-label="Property sections"
            className="mb-5 flex overflow-x-auto border-b border-[var(--color-border)] text-sm font-semibold text-[var(--color-navy)]"
          >
            {[
              ["overview", "Overview"],
              [
                property.individualUnitBookingEnabled || property.units?.length
                  ? "availability"
                  : "stay-search",
                "Units & prices",
              ],
              ["facilities", "Facilities"],
              ["house-rules", "House rules"],
              ["cancellation-policy", "Cancellation policy"],
            ].map(([anchor, label]) => (
              <a
                key={anchor}
                href={`#${anchor}`}
                className={`focus-ring min-w-max flex-1 border-b-2 px-5 py-4 text-center ${anchor === "overview" ? "border-[var(--color-navy)]" : "border-transparent hover:border-[var(--color-navy)]"}`}
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h1 className="text-2xl font-semibold leading-tight text-[var(--color-navy)] sm:text-3xl">
                {property.title}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5 shrink-0 text-blue-600"
                  fill="currentColor"
                >
                  <path d="M12 2a8 8 0 0 0-8 8c0 6 8 12 8 12s8-6 8-12a8 8 0 0 0-8-8Zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z" />
                </svg>
                <span>{property.location}</span>
                <a
                  href="#property-area-map"
                  className="focus-ring hidden font-semibold !text-blue-600 hover:underline md:inline"
                >
                  Show on map
                </a>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end">
              <div className="flex items-center gap-2">
                <WishlistButton propertyId={property.id} propertySlug={property.slug} iconOnly />
                <button
                  type="button"
                  aria-label="Share property"
                  className="focus-ring flex h-11 w-11 items-center justify-center rounded-full text-blue-600 hover:bg-blue-50"
                  onClick={async () => {
                    const url = `${window.location.origin}/properties/${encodeURIComponent(property.slug)}`;
                    try {
                      if (navigator.share) await navigator.share({ title: property.title, url });
                      else {
                        await navigator.clipboard.writeText(url);
                        setShareMessage("Property link copied");
                      }
                    } catch (error) {
                      if (!(error instanceof Error && error.name === "AbortError"))
                        setShareMessage("Could not share. Copy the address from your browser.");
                    }
                  }}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-6 w-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  >
                    <circle cx="6" cy="12" r="3" />
                    <circle cx="18" cy="5" r="3" />
                    <circle cx="18" cy="19" r="3" />
                    <path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" />
                  </svg>
                </button>
              </div>
              {shareMessage && (
                <p role="status" className="mt-1 max-w-56 text-xs">
                  {shareMessage}
                </p>
              )}
            </div>
          </div>

          <div className="mt-5 grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(240px,1fr)]">
            <div className="flex min-w-0 flex-col gap-2 lg:h-[480px]">
              <div
                className={`grid h-64 min-h-0 gap-2 sm:h-[360px] lg:h-auto lg:flex-1 ${galleryImages.length > 1 ? "grid-cols-[minmax(0,2fr)_minmax(0,1fr)] grid-rows-2" : "grid-cols-1"}`}
              >
                {galleryImages.length ? (
                  galleryImages.slice(0, 3).map((src, index) => (
                    <button
                      key={index}
                      type="button"
                      aria-label={`View all property photos, photo ${index + 1}`}
                      onClick={() => {
                        setPhotoIndex(index);
                        setGalleryMode("grid");
                      }}
                      className={`focus-ring relative min-h-0 overflow-hidden rounded-md ${index === 0 ? "row-span-2" : ""} ${galleryImages.length === 2 && index === 1 ? "row-span-2" : ""}`}
                    >
                      <GalleryImage
                        src={src}
                        alt={`${property.title}, photo ${index + 1}`}
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                      {index === 0 && galleryImages.length < 4 && (
                        <span className="absolute bottom-3 right-3 rounded-lg bg-white/95 px-3 py-2 text-sm font-semibold">
                          View all {galleryImages.length} photos
                        </span>
                      )}
                    </button>
                  ))
                ) : (
                  <div className="grid place-items-center rounded-md bg-[var(--color-surface)] text-sm">
                    Property photos unavailable
                  </div>
                )}
              </div>
              {galleryImages.length > 3 && (
                <div className="grid shrink-0 grid-cols-5 gap-2 overflow-hidden">
                  {galleryImages.slice(3, 8).map((src, index) => (
                    <button
                      key={index}
                      type="button"
                      aria-label={`View photo ${index + 4} of ${galleryImages.length}`}
                      onClick={() => {
                        setPhotoIndex(index + 3);
                        setGalleryMode("grid");
                      }}
                      className="focus-ring relative h-16 min-w-0 overflow-hidden rounded-md sm:h-24"
                    >
                      <GalleryImage src={src} alt="" className="h-full w-full object-cover" />
                      {index === Math.min(4, galleryImages.length - 4) && (
                        <span className="absolute inset-0 grid place-items-center bg-black/45 px-1 text-center text-xs font-semibold text-white sm:text-sm">
                          +
                          {galleryImages.length > 8
                            ? galleryImages.length - 8
                            : Math.max(1, galleryImages.length - 3)}{" "}
                          photos
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <aside
              aria-label="Guest reviews and area map"
              className="hidden min-w-0 gap-3 sm:grid-cols-2 lg:grid lg:h-[480px] lg:grid-cols-1 lg:grid-rows-[minmax(0,1fr)_240px]"
            >
              <section
                aria-labelledby="guest-reviews-title"
                className="flex min-h-0 flex-col overflow-y-auto rounded-md border border-[var(--color-border)] bg-white text-sm"
              >
                <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] p-4">
                  <h2 id="guest-reviews-title" className="font-semibold">
                    Guest reviews
                  </h2>
                  <span className="rounded bg-[var(--color-surface)] px-2 py-1 text-xs text-[var(--color-muted-text)]">
                    Not rated yet
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-center p-4">
                  <p className="font-semibold">Get to know this stay</p>
                  <p className="mt-3 leading-6 text-[var(--color-muted-text)]">
                    Guest reviews are not available for this property yet.
                  </p>
                </div>
                <div className="border-t border-[var(--color-border)] px-4 py-3 text-xs text-[var(--color-muted-text)]">
                  Explore the photos, amenities and house rules before reserving.
                </div>
              </section>
              <div
                id="property-area-map"
                className="relative min-h-[180px] scroll-mt-24 overflow-hidden rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]"
              >
                {property.location ? (
                  <>
                    {exactCoordinates ? (
                      <GuestLocationMap
                        latitude={exactCoordinates.latitude}
                        longitude={exactCoordinates.longitude}
                        title={property.title}
                      />
                    ) : (
                      <p className="p-5 text-sm text-[var(--color-muted-text)]">
                        Exact map coordinates are not available yet.
                      </p>
                    )}
                    <span className="pointer-events-none absolute left-2 top-2 rounded bg-white/95 px-2 py-1 text-xs text-[var(--color-navy)]">
                      Approximate area
                    </span>
                    <a
                      href={`/properties/${encodeURIComponent(slug)}?${new URLSearchParams({ ...Object.fromEntries(searchParams), map: "1" }).toString()}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="focus-ring absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold !text-white"
                    >
                      Show area on map<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </>
                ) : (
                  <p className="grid h-full min-h-[180px] place-items-center text-sm">
                    Area map is not available.
                  </p>
                )}
              </div>
            </aside>
          </div>
        </div>
      </section>
      <section className="px-4 pb-8 pt-3 sm:px-6">
        <div
          className={`mx-auto grid max-w-7xl gap-x-3 gap-y-3 ${hasUnits ? "lg:grid-cols-[minmax(0,3fr)_minmax(240px,1fr)]" : "lg:grid-cols-[minmax(0,1fr)_380px]"}`}
        >
          <div
            className={
              hasUnits
                ? "contents"
                : "grid min-w-0 gap-4 lg:col-span-full lg:grid-cols-[minmax(0,3fr)_minmax(240px,1fr)]"
            }
          >
            <div className="min-w-0">
              <p
                className={`text-base leading-6 text-[var(--color-muted-text)] ${descriptionExpanded ? "" : "line-clamp-3 md:line-clamp-none"}`}
              >
                {property.summary}
              </p>
              <button
                type="button"
                aria-expanded={descriptionExpanded}
                onClick={() => setDescriptionExpanded((expanded) => !expanded)}
                className="focus-ring mt-2 text-sm font-semibold text-[var(--color-navy)] underline underline-offset-4 md:hidden"
              >
                {descriptionExpanded ? "View less" : "View more"}
              </button>
              <div
                id="facilities"
                className="mt-3 flex scroll-mt-24 flex-wrap gap-x-4 gap-y-2 text-sm text-[var(--color-navy)]"
              >
                <span className="inline-flex items-center gap-2">
                  <GuestsIcon />
                  {maxPropertyGuests} guests
                </span>
                <span className="inline-flex items-center gap-2">
                  <BedIcon />
                  {property.bedrooms} bedrooms · {property.beds} beds
                </span>
                <span className="inline-flex items-center gap-2">
                  <BathIcon />
                  {property.bathrooms} bathrooms
                </span>
                {property.amenities.map((amenity) => (
                  <span key={amenity} className="inline-flex items-center gap-2">
                    <AmenityIcon name={amenity} />
                    {amenity}
                  </span>
                ))}
              </div>
            </div>
            <div
              aria-label="Property address and transport"
              className={`min-w-0 w-full space-y-1 rounded-md border border-[var(--color-border)] bg-white p-2 text-[11px] text-[var(--color-navy)] ${hasUnits ? "lg:col-start-2 lg:row-start-1 lg:self-start" : "self-start"}`}
            >
              <div className="flex items-start gap-2">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="mt-0.5 h-5 w-5 shrink-0"
                >
                  <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <div className="min-w-0 break-words leading-4">
                  <p>
                    {property.publicLocation ||
                      property.location ||
                      "Area details are not available yet."}
                  </p>
                  <p className="mt-1 text-[10px] leading-4 text-[var(--color-muted-text)]">
                    Exact address and directions are shared after reservation confirmation.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="mt-0.5 h-5 w-5 shrink-0"
                >
                  <rect x="5" y="3" width="14" height="16" rx="3" />
                  <path d="M5 11h14M8 19v3m8-3v3M9 6h6M8 15h2m4 0h2" />
                </svg>
                <p className="min-w-0 whitespace-pre-line break-words leading-4 text-[var(--color-muted-text)]">
                  {property.transportDetails ||
                    "Ask the host for nearby transport options and travel distances."}
                </p>
              </div>
            </div>
          </div>
          <div className="space-y-4 empty:hidden">
            {!hasUnits && (
              <PropertyHouseRules property={property} availabilityAnchor="stay-search" />
            )}
            {!hasUnits && stayDetails}
          </div>
          <aside
            id="stay-search"
            className={`min-w-0 scroll-mt-40 ${hasUnits ? "lg:col-start-1 lg:row-start-2" : ""}`}
          >
            <div
              className={
                hasUnits
                  ? "lg:flex lg:h-full lg:flex-col"
                  : "sticky top-20 rounded-[28px] border border-[var(--color-border)] bg-white p-4 shadow-[0_20px_55px_rgba(27,46,75,0.10)] sm:p-5"
              }
            >
              <div className="flex items-end justify-between">
                <p
                  className={
                    hasUnits
                      ? "text-xl font-semibold text-[var(--color-navy)]"
                      : "font-display text-2xl text-[var(--color-navy)] sm:text-3xl"
                  }
                >
                  {hasUnits
                    ? "Availability"
                    : formatINR(withCommission(property.pricePerNight, property.serviceFeePercent))}
                </p>
                {!property.individualUnitBookingEnabled && !property.units?.length && (
                  <p className="text-sm text-[var(--color-muted-text)]">per night</p>
                )}
              </div>
              {!hasUnits && (
                <div className="mt-3 rounded-2xl bg-[var(--color-surface)] p-3.5">
                  <p className="text-sm font-semibold text-[var(--color-navy)]">
                    {property.availability.label}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-[var(--color-muted-text)]">
                    {property.availability.detail}
                  </p>
                </div>
              )}
              <div
                className={`mt-2 grid ${hasUnits ? "items-end gap-2 rounded-md border border-[var(--color-border)] bg-white p-3 lg:flex-1 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto]" : "gap-3 sm:grid-cols-2 lg:grid-cols-1"}`}
              >
                <label className="text-xs font-semibold text-[var(--color-navy)]">
                  Check-in
                  <input
                    aria-label="Check-in date"
                    type="date"
                    min={earliestCheckIn}
                    value={checkIn}
                    onChange={(event) => setCheckIn(event.target.value)}
                    className="focus-ring mt-1 block w-full rounded-xl border border-[var(--color-border-strong)] bg-white px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-semibold text-[var(--color-navy)]">
                  Check-out
                  <input
                    aria-label="Check-out date"
                    type="date"
                    min={earliestCheckOut}
                    value={checkOut}
                    onChange={(event) => setCheckOut(event.target.value)}
                    className="focus-ring mt-1 block w-full rounded-xl border border-[var(--color-border-strong)] bg-white px-3 py-2 text-sm"
                  />
                </label>
                <div
                  ref={guestPickerRef}
                  className="relative text-xs font-semibold text-[var(--color-navy)]"
                >
                  Guests
                  <button
                    type="button"
                    onClick={() => setGuestPickerOpen((open) => !open)}
                    aria-expanded={guestPickerOpen}
                    aria-haspopup="dialog"
                    className="focus-ring mt-1 flex w-full items-center justify-between rounded-xl border border-[var(--color-border-strong)] bg-white px-3 py-2 text-left text-sm font-medium text-[var(--color-navy)]"
                  >
                    <span>{guestSummary(draftAdults, draftChildren, draftInfants)}</span>
                    <svg
                      viewBox="0 0 20 20"
                      aria-hidden="true"
                      className="h-4 w-4 fill-none stroke-current stroke-2"
                    >
                      <path d="m5 7 5 5 5-5" />
                    </svg>
                  </button>
                  {guestPickerOpen ? (
                    <div
                      role="dialog"
                      aria-label="Choose guests"
                      onKeyDown={(event) => {
                        if (event.key === "Escape") setGuestPickerOpen(false);
                      }}
                      className="absolute right-0 z-30 mt-2 max-h-[calc(100vh-6rem)] w-80 max-w-[calc(100vw-4rem)] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-xl"
                    >
                      <GuestStepper
                        label="Adults"
                        detail="Ages 13 or above"
                        value={draftAdults}
                        onDecrease={() => setDraftAdults((value) => Math.max(1, value - 1))}
                        onIncrease={() =>
                          setDraftAdults((value) =>
                            value + draftChildren < maxPropertyGuests ? value + 1 : value,
                          )
                        }
                        canDecrease={draftAdults > 1}
                        canIncrease={draftGuests < maxPropertyGuests}
                      />
                      <GuestStepper
                        label="Children"
                        detail="Ages 2-12"
                        value={draftChildren}
                        onDecrease={() => setDraftChildren((value) => Math.max(0, value - 1))}
                        onIncrease={() =>
                          setDraftChildren((value) =>
                            draftAdults + value < maxPropertyGuests ? value + 1 : value,
                          )
                        }
                        canDecrease={draftChildren > 0}
                        canIncrease={draftGuests < maxPropertyGuests}
                      />
                      <GuestStepper
                        label="Infants"
                        detail="Under 2"
                        value={draftInfants}
                        onDecrease={() => setDraftInfants((value) => Math.max(0, value - 1))}
                        onIncrease={() => setDraftInfants((value) => Math.min(5, value + 1))}
                        canDecrease={draftInfants > 0}
                        canIncrease={draftInfants < 5}
                        last
                      />
                      <p className="mt-3 text-xs font-normal leading-5 text-[var(--color-muted-text)]">
                        This stay accommodates up to {maxPropertyGuests} guests, excluding infants.
                      </p>
                      {hasUnits && (
                        <p className="mt-2 text-xs font-normal">
                          Select one or more unit types to meet your guest count.
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => setGuestPickerOpen(false)}
                        className="focus-ring mt-4 w-full rounded-xl border border-[var(--color-navy)] px-4 py-2 text-sm font-semibold"
                      >
                        Done
                      </button>
                    </div>
                  ) : null}
                </div>
                {hasUnits && (
                  <button
                    type="button"
                    disabled={!checkIn || !checkOut || Boolean(dateError)}
                    onClick={() => {
                      setAdults(draftAdults);
                      setChildren(draftChildren);
                      setInfants(draftInfants);
                      setGuestPickerOpen(false);
                      setSearchRevision((value) => value + 1);
                      document
                        .getElementById("stay-search")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    className="focus-ring rounded-xl bg-[var(--color-navy)] px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    Search
                  </button>
                )}
              </div>
              {estimate && !property.individualUnitBookingEnabled && !property.units?.length ? (
                <dl className="mt-3 space-y-2 text-sm text-[var(--color-muted-text)]">
                  <div className="flex justify-between">
                    <dt>{estimate.nights} nights</dt>
                    <dd>{formatINR(estimate.accommodation)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Cleaning fee</dt>
                    <dd>{formatINR(estimate.cleaningFee)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Commission included in nightly price</dt>
                    <dd>{formatINR(estimate.serviceFee)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Taxes</dt>
                    <dd>{formatINR(estimate.taxes)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-[var(--color-border)] pt-2 font-semibold text-[var(--color-navy)]">
                    <dt>Estimated total</dt>
                    <dd>{formatINR(estimate.total)}</dd>
                  </div>
                </dl>
              ) : !hasUnits ? (
                <p className="mt-3 text-sm text-[var(--color-muted-text)]">
                  Add your dates and guests to see a price estimate.
                </p>
              ) : null}
              {dateError ? (
                <p role="alert" className="mt-3 text-xs font-medium text-red-700">
                  {dateError}
                </p>
              ) : null}
              {!hasUnits && (
                <p className="mt-3 text-xs leading-5 text-[var(--color-muted-text)]">
                  Final availability and price are confirmed before payment.
                </p>
              )}
              {hasUnits ? null : estimate && !dateError ? (
                <Link
                  to={`/checkout/${property.id}?checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}&guests=${guests}&adults=${adults}&children=${children}&infants=${infants}&propertyTitle=${encodeURIComponent(property.title)}&bookingMode=${property.instantBook ? "instant" : "request"}`}
                  className="focus-ring mt-3 block w-full rounded-full bg-[var(--color-navy)] px-5 py-3 text-center text-sm font-semibold !text-white"
                >
                  Continue to checkout
                </Link>
              ) : (
                <p className="mt-3 text-center text-xs font-medium text-[var(--color-muted-text)]">
                  Select valid dates to continue.
                </p>
              )}
            </div>
          </aside>
          {hasUnits ? (
            <div className="lg:col-span-full">
              <IndividualUnitPicker
                adults={adults}
                children={children}
                infants={infants}
                onResetSearch={() => {
                  setCheckIn("");
                  setCheckOut("");
                  setAdults(2);
                  setChildren(0);
                  setInfants(0);
                  setDraftAdults(2);
                  setDraftChildren(0);
                  setDraftInfants(0);
                  setGuestPickerOpen(false);
                  setSearchRevision((value) => value + 1);
                }}
                propertyId={property.id}
                propertyTitle={property.title}
                fallbackImage={property.images[0]}
                stayCheckIn={property.checkIn}
                stayCheckOut={property.checkOut}
                cancellationPolicy={property.cancellationPolicy}
                checkIn={checkIn}
                checkOut={checkOut}
                guests={guests}
                previewUnits={property.units}
                weekendPremium={property.weekendPremium}
                serviceFeePercent={property.serviceFeePercent}
                bookingEnabled={property.individualUnitBookingEnabled === true}
                dateError={dateError}
                occupancyLabel={guestSummary(adults, children, infants)}
              />
            </div>
          ) : null}
          {hasUnits && (
            <div className="lg:col-span-full">
              <PropertyHouseRules property={property} availabilityAnchor="availability" />
            </div>
          )}
          <div className="hidden md:block lg:col-span-full">
            <GuestReviews availabilityAnchor={hasUnits ? "availability" : "stay-search"} />
          </div>
          {hasUnits && <div className="space-y-6 lg:col-span-full">{stayDetails}</div>}
        </div>
      </section>
      <section className="px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-amber)]">
                Relevant stays
              </p>
              <h2 className="mt-2 font-display text-3xl text-[var(--color-navy)] sm:text-4xl">
                More stays to consider
              </h2>
            </div>
            <Link
              to="/search"
              className="focus-ring shrink-0 text-sm font-semibold text-[var(--color-navy)] underline underline-offset-4"
            >
              Browse all stays
            </Link>
          </div>
          <div className="mt-3 flex justify-end gap-2" aria-label="Property carousel controls">
            <button
              type="button"
              aria-label="Previous properties"
              className="focus-ring rounded-full border border-[var(--color-border)] bg-white px-4 py-2"
              onClick={() => {
                const track = recommendationsRef.current;
                if (track)
                  track.scrollBy({
                    left: -track.clientWidth,
                    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                      ? "instant"
                      : "smooth",
                  });
              }}
            >
              Previous
            </button>
            <button
              type="button"
              aria-label="Next properties"
              className="focus-ring rounded-full border border-[var(--color-border)] bg-white px-4 py-2"
              onClick={() => {
                const track = recommendationsRef.current;
                if (track)
                  track.scrollBy({
                    left: track.clientWidth,
                    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                      ? "instant"
                      : "smooth",
                  });
              }}
            >
              Next
            </button>
          </div>
          <div
            ref={recommendationsRef}
            role="region"
            aria-label="More stays to consider"
            aria-roledescription="carousel"
            tabIndex={0}
            className="focus-ring mt-3 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3"
          >
            {recommended.map((item) => (
              <div
                key={item.id}
                className="min-w-0 w-full shrink-0 snap-start sm:w-[calc((100%_-_1rem)/2)] xl:w-[calc((100%_-_3rem)/4)]"
              >
                <PropertyCard property={item} />
              </div>
            ))}
          </div>
        </div>
        <WishlistButton propertyId={property.id} propertySlug={property.slug} />
      </section>
    </>
  );
}

type DetailProps = {
  title: string;
  children: ReactNode;
};

function Detail({ title, children }: DetailProps) {
  return (
    <section
      id={title === "What you'll find" ? "facilities" : title.toLowerCase().replace(/ /g, "-")}
      className="scroll-mt-24 border-t border-[var(--color-border)] pt-8"
    >
      <h2 className="font-display text-3xl text-[var(--color-navy)]">{title}</h2>
      <div className="mt-4 text-sm leading-7 text-[var(--color-muted-text)]">{children}</div>
    </section>
  );
}

function GuestStepper({
  label,
  detail,
  value,
  onDecrease,
  onIncrease,
  canDecrease,
  canIncrease,
  last = false,
}: {
  label: string;
  detail: string;
  value: number;
  onDecrease: () => void;
  onIncrease: () => void;
  canDecrease: boolean;
  canIncrease: boolean;
  last?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between py-3 ${last ? "" : "border-b border-[var(--color-border)]"}`}
    >
      <div>
        <p className="text-sm font-semibold text-[var(--color-navy)]">{label}</p>
        <p className="mt-0.5 text-xs font-normal text-[var(--color-muted-text)]">{detail}</p>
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
          disabled={!canIncrease}
          className="focus-ring grid size-9 place-items-center rounded-full bg-[var(--color-surface)] text-lg font-medium text-[var(--color-navy)] disabled:cursor-not-allowed disabled:opacity-40"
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

function GalleryImage({ src, alt, className }: { src?: string; alt: string; className: string }) {
  const [failed, setFailed] = useState(!src);
  if (failed)
    return (
      <div
        className={`${className} grid place-items-center bg-[linear-gradient(135deg,#d8e4dc,#f4eadb)] p-4 text-center text-sm font-medium text-[var(--color-navy)]`}
      >
        <span>StayCo photo unavailable</span>
      </div>
    );
  return <img src={src} alt={alt} onError={() => setFailed(true)} className={className} />;
}

function addCalendarDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function positiveNumber(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function nonNegativeNumber(value: string | null) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
}
