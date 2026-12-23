import AmenityIcon from "@/components/AmenityIcon";
import GuestReviews, { type GuestReview } from "@/components/GuestReviews";
import { getPropertyGuestReviews } from "@/services/reviewService";
import IndividualUnitPicker from "@/components/IndividualUnitPicker";
import { Modal } from "@/components/Modal";
import { PropertyCard } from "@/components/PropertyCard";
import PropertyHouseRules from "@/components/PropertyHouseRules";
import { PropertyDetailSkeleton } from "@/components/ui/PropertyDetailSkeleton";
import { properties as catalogueProperties } from "@/data/properties";
import { WishlistButton } from "@/features/wishlist/WishlistButton";
import { usePropertyDetail, useSimilarProperties } from "@/hooks/useProperties";
import {
  validateStayRules,
  getPropertyAvailability,
  hasUnavailableNight,
} from "@/services/availabilityService";
import type { AvailabilityDayDocument } from "@/types/firestore";
import { propertyCoordinates } from "@/services/locationSearch";
import { calculateQuote } from "@/services/pricing";
import { resolveGstSlabPercent } from "../../functions/src/domain/gst";
import type { Property } from "@/types/property";
import { formatINR, withCommission } from "@/utils/format";
import { addIndiaDays, stayNights } from "@/utils/indiaDate";
import {
  AlertCircle,
  ArrowRight,
  Bath,
  Bed,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Home,
  LayoutGrid,
  Lock,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  X,
  Zap,
} from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { getPublicSiteOrigin, isNativePlatform, shareLinkOrCopy } from "@/platform";
import GuestAddOnsSelector from "@/components/GuestAddOnsSelector";
import {
  calculateSelectedAddOns,
  type SelectedAddOnInput,
} from "../../functions/src/domain/addOns";

const GuestLocationMap = lazy(() => import("@/components/GuestLocationMap"));
const CheckoutPage = lazy(() =>
  import("@/pages/CheckoutPage").then((m) => ({ default: m.CheckoutPage })),
);
const MobilePropertyDetail = lazy(() => import("@/mobile/MobilePropertyDetail"));

export function PropertyPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedCheckIn = searchParams.get("checkIn") ?? "";
  const selectedCheckOut = searchParams.get("checkOut") ?? "";
  const checkoutMode = searchParams.get("checkout") === "1";
  const selectedAdults = positiveNumber(
    searchParams.get("adults"),
    positiveNumber(searchParams.get("guests"), 2),
  );
  const selectedChildren = nonNegativeNumber(searchParams.get("children"));
  const selectedInfants = nonNegativeNumber(searchParams.get("infants"));

  const { data: property, isLoading } = usePropertyDetail(slug);
  const { data: similar = [] } = useSimilarProperties(property);

  const [checkIn, setCheckIn] = useState(selectedCheckIn);
  const [checkOut, setCheckOut] = useState(selectedCheckOut);
  const [adults, setAdults] = useState(selectedAdults);
  const [children, setChildren] = useState(selectedChildren);
  const [infants, setInfants] = useState(selectedInfants);

  // Draft state for "Change dates & guests" Modal
  const [draftCheckIn, setDraftCheckIn] = useState(selectedCheckIn);
  const [draftCheckOut, setDraftCheckOut] = useState(selectedCheckOut);
  const [draftAdults, setDraftAdults] = useState(selectedAdults);
  const [draftChildren, setDraftChildren] = useState(selectedChildren);
  const [draftInfants, setDraftInfants] = useState(selectedInfants);

  const [datesModalOpen, setDatesModalOpen] = useState(false);
  const [amenitiesModalOpen, setAmenitiesModalOpen] = useState(false);
  const [guestPickerOpen, setGuestPickerOpen] = useState(false);
  const [photoIndex, setPhotoIndex] = useState<number | null>(null);
  const [galleryMode, setGalleryMode] = useState<"grid" | "single" | null>(null);
  const [mapOpen, setMapOpen] = useState(searchParams.get("map") === "1");
  const [shareMessage, setShareMessage] = useState("");
  const [liveReviews, setLiveReviews] = useState<GuestReview[]>([]);
  const [selectedAddOns, setSelectedAddOns] = useState<SelectedAddOnInput[]>([]);

  useEffect(() => {
    if (!property?.id) return;
    void getPropertyGuestReviews(property.id).then((revs) => {
      if (revs && revs.length > 0) {
        setLiveReviews(revs);
      }
    });
  }, [property?.id]);

  const [propertyAvailability, setPropertyAvailability] = useState<AvailabilityDayDocument[]>([]);
  useEffect(() => {
    if (!property?.id) return;
    void getPropertyAvailability(property.id)
      .then(setPropertyAvailability)
      .catch(() => setPropertyAvailability([]));
  }, [property?.id]);

  const datesBlocked = useMemo(() => {
    if (!checkIn || !checkOut || !propertyAvailability.length) return false;
    const unitCount =
      property?.units?.reduce((total, u) => total + Math.max(1, u.quantity || 1), 0) ?? 1;
    return hasUnavailableNight(propertyAvailability, checkIn, checkOut, unitCount);
  }, [checkIn, checkOut, propertyAvailability, property]);

  const [searchRevision, setSearchRevision] = useState(0);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const guestPickerRef = useRef<HTMLDivElement>(null);
  const recommendationsRef = useRef<HTMLDivElement>(null);

  const guests = adults + children;
  const draftGuests = draftAdults + draftChildren;

  const propertySearch = (() => {
    const params = new URLSearchParams({
      checkIn,
      checkOut,
      guests: String(guests),
      adults: String(adults),
      children: String(children),
      infants: String(infants),
    });
    const query = params.toString();
    return query ? `?${query}` : "";
  })();

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const earliestCheckIn = today;
  const earliestCheckOut = checkIn || today;

  useEffect(() => {
    setCheckIn(selectedCheckIn);
    setCheckOut(selectedCheckOut);
    setAdults(selectedAdults);
    setChildren(selectedChildren);
    setInfants(selectedInfants);
    setDraftCheckIn(selectedCheckIn);
    setDraftCheckOut(selectedCheckOut);
    setDraftAdults(selectedAdults);
    setDraftChildren(selectedChildren);
    setDraftInfants(selectedInfants);
  }, [selectedAdults, selectedCheckIn, selectedCheckOut, selectedChildren, selectedInfants]);

  useEffect(() => {
    const closeGuestPicker = (event: MouseEvent) => {
      if (!guestPickerRef.current?.contains(event.target as Node)) {
        setGuestPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", closeGuestPicker);
    return () => document.removeEventListener("mousedown", closeGuestPicker);
  }, []);

  const openDatesModal = () => {
    setDraftCheckIn(checkIn || today);
    setDraftCheckOut(checkOut || addIndiaDays(checkIn || today, 1));
    setDraftAdults(adults);
    setDraftChildren(children);
    setDraftInfants(infants);
    setDatesModalOpen(true);
  };

  const applyDatesModal = () => {
    if (!draftCheckIn || !draftCheckOut) {
      toast.error("Please select both check-in and check-out dates");
      return;
    }
    if (draftCheckOut <= draftCheckIn) {
      toast.error("Check-out date must be after check-in date");
      return;
    }
    setCheckIn(draftCheckIn);
    setCheckOut(draftCheckOut);
    setAdults(draftAdults);
    setChildren(draftChildren);
    setInfants(draftInfants);

    const nextGuests = draftAdults + draftChildren;
    const params = new URLSearchParams(searchParams);
    params.set("checkIn", draftCheckIn);
    params.set("checkOut", draftCheckOut);
    params.set("adults", String(draftAdults));
    params.set("children", String(draftChildren));
    params.set("infants", String(draftInfants));
    params.set("guests", String(nextGuests));
    setSearchParams(params, { replace: true });

    setDatesModalOpen(false);
    toast.success("Stay dates and guests updated");

    if (!isNativePlatform()) {
      setTimeout(() => {
        const target =
          document.getElementById("availability") || document.getElementById("stay-search");
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    }
  };

  const isCompleteIsoDate = (value: string) =>
    /^(20\d{2}|21\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value);

  const handleDateChange = (newCheckIn: string, newCheckOut: string) => {
    const checkInReady = newCheckIn === "" || isCompleteIsoDate(newCheckIn);
    const checkOutReady = newCheckOut === "" || isCompleteIsoDate(newCheckOut);

    if (!checkInReady || !checkOutReady) {
      setCheckIn(newCheckIn);
      setCheckOut(newCheckOut);
      return;
    }

    let finalCheckOut = newCheckOut;
    if (newCheckIn && (!newCheckOut || newCheckOut <= newCheckIn)) {
      try {
        finalCheckOut = addIndiaDays(newCheckIn, 1);
      } catch {
        finalCheckOut = newCheckIn;
      }
    }
    setCheckIn(newCheckIn);
    setCheckOut(finalCheckOut);
    setDraftCheckIn(newCheckIn);
    setDraftCheckOut(finalCheckOut);

    const params = new URLSearchParams(searchParams);
    if (newCheckIn) params.set("checkIn", newCheckIn);
    else params.delete("checkIn");
    if (finalCheckOut) params.set("checkOut", finalCheckOut);
    else params.delete("checkOut");
    setSearchParams(params, { replace: true });
  };

  if (isLoading) return <PropertyDetailSkeleton />;

  if (!property) {
    return (
      <section className="px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-lg shadow-slate-900/5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
            <Home className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">This stay is not available</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            The property may be unpublished, fully booked, or the web link may be incorrect.
          </p>
          <Link
            to="/search"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#1b2e4b] px-5 py-2.5 text-sm font-semibold text-white shadow-xs outline-none transition hover:bg-[#243d64] focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            <span>Browse stays</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    );
  }

  if (checkoutMode)
    return (
      <Suspense fallback={<PropertyDetailSkeleton />}>
        <CheckoutPage propertyIdOverride={property.id} initialProperty={property} />
      </Suspense>
    );

  const hasUnits = Boolean(
    property.individualUnitBookingEnabled ||
    property.inventoryVersion === 2 ||
    property.units?.length,
  );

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
            allowSameDayBooking: true,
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
        serviceFeePercent: 0,
        taxPercent: resolveGstSlabPercent(property.pricePerNight),
      });
    } catch {
      estimate = null;
    }
  }

  const galleryImages = property.images.filter(Boolean);
  const exactCoordinates = propertyCoordinates(property);

  const addOnsQuote = calculateSelectedAddOns(property.addOns, selectedAddOns, {
    nights: Math.max(1, estimate?.nights ?? 1),
    guests,
  });
  const addOnsQueryParam = selectedAddOns.length
    ? `&addOns=${encodeURIComponent(JSON.stringify(selectedAddOns))}`
    : "";
  const checkoutUrlPath = `/checkout/${property.id}?checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}&guests=${guests}&adults=${adults}&children=${children}&infants=${infants}&propertyTitle=${encodeURIComponent(property.title)}&bookingMode=${property.instantBook ? "instant" : "request"}${addOnsQueryParam}`;

  const stayDetails = (
    <section id="host" className="scroll-mt-24 border-t border-slate-200 pt-6">
      <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">Meet your host</h2>
      <div className="mt-4 flex flex-col items-start gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:p-5 sm:flex-row">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1b2e4b] text-lg font-bold text-white shadow-xs">
          {property.host.name ? property.host.name.charAt(0).toUpperCase() : "H"}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-slate-900 sm:text-lg">{property.host.name}</h3>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              {property.host.role || "Verified Host"}
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
            {property.host.note}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-medium text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Identity verified</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-4 w-4 text-blue-600" />
              <span>Responsive communication</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );

  return (
    <>
      {/* Change Dates & Guests Modal */}
      {datesModalOpen && (
        <Modal
          title="Change dates & guests"
          description={
            isNativePlatform()
              ? undefined
              : `Update your stay dates or party size for ${property.title}`
          }
          onClose={() => setDatesModalOpen(false)}
          wide
          compact={isNativePlatform()}
        >
          <div className={isNativePlatform() ? "space-y-3" : "space-y-4 p-1"}>
            {/* Destination / Property overview (Desktop Web only to keep mobile modal scroll-free) */}
            {!isNativePlatform() && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Destination & Property
                      </span>
                      <p className="text-sm font-bold text-slate-900">{property.title}</p>
                      <p className="text-xs text-slate-500">
                        {property.publicLocation || property.location}
                      </p>
                    </div>
                  </div>
                  <Link
                    to={`/search?destination=${encodeURIComponent(property.location || property.region || "")}&checkIn=${encodeURIComponent(draftCheckIn || checkIn)}&checkOut=${encodeURIComponent(draftCheckOut || checkOut)}&adults=${draftAdults}&children=${draftChildren}&infants=${draftInfants}&guests=${draftAdults + draftChildren}`}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#1b2e4b] shadow-2xs hover:bg-slate-50 hover:border-slate-300"
                  >
                    <span>Search other destinations</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}

            {/* Dates Selection */}
            <div
              className={
                isNativePlatform()
                  ? "rounded-xl border border-slate-200 bg-white p-3"
                  : "rounded-xl border border-slate-200 bg-white p-4"
              }
            >
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2.5 flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#1b2e4b]" />
                <span>Select Dates</span>
              </h3>
              {isNativePlatform() ? (
                <div className="mb-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftCheckIn(today);
                      setDraftCheckOut(addIndiaDays(today, 1));
                    }}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 active:bg-slate-200"
                  >
                    Tonight (1N)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const [y, m, d] = today.split("-").map(Number);
                      const base = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
                      const friOffset = (5 - base.getUTCDay() + 7) % 7;
                      const start = addIndiaDays(today, friOffset);
                      setDraftCheckIn(start);
                      setDraftCheckOut(addIndiaDays(start, 2));
                    }}
                    className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 active:bg-amber-100"
                  >
                    This Weekend
                  </button>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 sm:p-3 focus-within:border-[#1b2e4b] focus-within:bg-white transition">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Check-in
                  </label>
                  <input
                    aria-label="Check-in date"
                    type="date"
                    min={earliestCheckIn}
                    value={draftCheckIn}
                    onChange={(e) => {
                      const next = e.target.value;
                      setDraftCheckIn(next);
                      if (next && (!draftCheckOut || draftCheckOut <= next)) {
                        try {
                          setDraftCheckOut(addIndiaDays(next, 1));
                        } catch {
                          setDraftCheckOut(next);
                        }
                      }
                    }}
                    className="mt-0.5 w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 outline-none cursor-pointer"
                  />
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 sm:p-3 focus-within:border-[#1b2e4b] focus-within:bg-white transition">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Check-out
                  </label>
                  <input
                    aria-label="Check-out date"
                    type="date"
                    min={draftCheckIn || earliestCheckIn}
                    value={draftCheckOut}
                    onChange={(e) => setDraftCheckOut(e.target.value)}
                    className="mt-0.5 w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 outline-none cursor-pointer"
                  />
                </div>
              </div>

              {/* Night count or error */}
              <div className="mt-2.5 flex items-center justify-between text-xs">
                {draftCheckIn && draftCheckOut && draftCheckOut > draftCheckIn ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    <span>
                      {stayNights(draftCheckIn, draftCheckOut)}{" "}
                      {stayNights(draftCheckIn, draftCheckOut) === 1 ? "night stay" : "nights stay"}
                    </span>
                  </span>
                ) : (
                  <span className="text-slate-400">
                    Please choose valid check-in and check-out dates
                  </span>
                )}
                {property.minimumStay && property.minimumStay > 1 && (
                  <span className="text-slate-500">Min. stay: {property.minimumStay} nights</span>
                )}
              </div>
            </div>

            {/* Guests Steppers */}
            <div
              className={
                isNativePlatform()
                  ? "rounded-xl border border-slate-200 bg-white p-3"
                  : "rounded-xl border border-slate-200 bg-white p-4"
              }
            >
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2 flex items-center gap-1.5">
                <Users className="h-4 w-4 text-[#1b2e4b]" />
                <span>Guests & Occupancy</span>
              </h3>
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
                canIncrease={draftAdults + draftChildren < maxPropertyGuests}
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
                canIncrease={draftAdults + draftChildren < maxPropertyGuests}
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
              <p className="mt-2.5 text-[11px] text-slate-400">
                This stay accommodates up to {maxPropertyGuests} guests, excluding infants.
              </p>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setDatesModalOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:border-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applyDatesModal}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-[#1b2e4b] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#243d64]"
              >
                <span>{isNativePlatform() ? "Apply dates" : "Apply & check availability"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* All Amenities Modal */}
      {amenitiesModalOpen && (
        <Modal
          title="What this place offers"
          description={`All amenities and facilities available at ${property.title}`}
          onClose={() => setAmenitiesModalOpen(false)}
          wide
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 p-1">
            {property.amenities.map((amenity) => (
              <div
                key={amenity}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs sm:text-sm font-medium text-slate-800"
              >
                <AmenityIcon name={amenity} />
                <span>{amenity}</span>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {/* Map Interactive FullScreen Modal */}
      {mapOpen && (
        <Modal title="Explore the area" fullScreen onClose={() => setMapOpen(false)}>
          <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(200px,1fr)] gap-4 overflow-y-auto md:grid-cols-[320px_minmax(0,1fr)] md:grid-rows-1">
            <aside className="min-w-0 space-y-4 md:overflow-y-auto pr-1">
              <div className="flex gap-3 md:block">
                {property.images[0] && (
                  <img
                    src={property.images[0]}
                    alt={property.title}
                    className="h-24 w-28 rounded-xl object-cover md:mb-3 md:h-44 md:w-full"
                  />
                )}
                <div>
                  <h3 className="text-base font-bold text-slate-900 md:text-lg">
                    {property.title}
                  </h3>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>{property.publicLocation || property.location}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-200 py-3">
                <div>
                  <span className="text-[11px] font-medium text-slate-400 block">From</span>
                  <span className="text-lg font-bold text-slate-900">
                    {formatINR(withCommission(property.pricePerNight, property.serviceFeePercent))}
                  </span>
                  <span className="text-xs text-slate-500"> / night</span>
                </div>
                <a
                  href={hasUnits ? "#availability" : "#stay-search"}
                  onClick={() => setMapOpen(false)}
                  className="rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs outline-none transition hover:bg-[#243d64] focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                >
                  See availability
                </a>
              </div>

              {property.transportDetails && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                  <p className="font-semibold text-slate-900 mb-1 flex items-center gap-1.5">
                    <Navigation className="h-3.5 w-3.5 text-slate-500" />
                    <span>Transport details</span>
                  </p>
                  <p className="whitespace-pre-line">{property.transportDetails}</p>
                </div>
              )}
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Approximate location shown. Exact address and directions are shared after booking
                confirmation.
              </p>
            </aside>

            <div className="relative min-h-[260px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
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
                <div className="flex h-full items-center justify-center p-5 text-sm text-slate-500">
                  Exact map coordinates are not available yet.
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* FullScreen Photo Gallery Lightbox */}
      {photoIndex !== null && galleryMode !== null && galleryImages.length > 0 && (
        <Modal
          title={`${property.title} gallery`}
          fullScreen
          hideHeader
          disableBodyScroll
          compact
          onClose={() => setPhotoIndex(null)}
          topBar={
            <div className="flex w-full min-w-0 items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <button
                type="button"
                onClick={() =>
                  galleryMode === "single" ? setGalleryMode("grid") : setPhotoIndex(null)
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 outline-none transition hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>{galleryMode === "single" ? "All Photos" : "Back"}</span>
              </button>

              <div className="flex min-w-0 items-center gap-2">
                <h2
                  id="modal-title"
                  className="hidden truncate text-sm font-bold text-slate-900 sm:block max-w-xs md:max-w-md"
                >
                  {property.title}
                </h2>
                <a
                  href={hasUnits ? "#availability" : "#stay-search"}
                  onClick={() => {
                    setPhotoIndex(null);
                    setGalleryMode(null);
                  }}
                  className="shrink-0 whitespace-nowrap rounded-xl bg-[#1b2e4b] px-3 py-1.5 text-xs font-semibold text-white shadow-xs outline-none transition hover:bg-[#243d64] focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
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
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 outline-none transition hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-slate-400"
              >
                <span>Close</span>
                <X className="h-4 w-4" />
              </button>
            </div>
          }
        >
          {galleryMode === "grid" ? (
            <div className="min-h-0 w-full min-w-0 flex-1 overflow-y-auto overflow-x-hidden">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {galleryImages.map((src, index) => (
                  <button
                    key={`${src}:${index}`}
                    type="button"
                    aria-label={`Open photo ${index + 1} of ${galleryImages.length}`}
                    onClick={() => {
                      setPhotoIndex(index);
                      setGalleryMode("single");
                    }}
                    className="group relative aspect-[4/3] max-h-40 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 outline-none transition hover:border-slate-300 focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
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
          ) : (
            <div className="flex min-h-0 w-full max-w-full min-w-0 flex-1 flex-col items-center justify-between overflow-hidden rounded-2xl bg-slate-900/95 p-2.5 sm:p-5">
              <div className="relative flex min-h-0 w-full max-w-full min-w-0 flex-1 items-center justify-center overflow-hidden">
                <GalleryImage
                  key={galleryImages[photoIndex]}
                  src={galleryImages[photoIndex]}
                  alt={`${property.title}, photo ${photoIndex + 1}`}
                  className="max-h-[calc(100dvh_-_14rem)] sm:max-h-[calc(100dvh_-_15rem)] max-w-full rounded-xl object-contain shadow-2xl"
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
                      className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-lg backdrop-blur-xs outline-none transition hover:bg-white focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next photo"
                      onClick={() => setPhotoIndex((photoIndex + 1) % galleryImages.length)}
                      className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-lg backdrop-blur-xs outline-none transition hover:bg-white focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>

              <div className="mt-2 flex shrink-0 w-full max-w-lg min-w-0 items-center justify-between gap-2 px-1 sm:px-2">
                <span className="text-xs font-semibold text-slate-200">
                  Photo {photoIndex + 1} of {galleryImages.length}
                </span>
                <button
                  type="button"
                  onClick={() => setGalleryMode("grid")}
                  className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-amber-400 hover:text-amber-300 outline-none"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>View all photos</span>
                </button>
              </div>

              {/* Thumbnails strip */}
              <div
                className="mt-1.5 flex shrink-0 w-full max-w-full min-w-0 gap-2 overflow-x-auto pb-1"
                aria-label="Photo thumbnails"
              >
                {galleryImages.map((src, index) => (
                  <button
                    key={`${src}:${index}`}
                    type="button"
                    aria-label={`Show photo ${index + 1}`}
                    aria-pressed={photoIndex === index}
                    onClick={() => setPhotoIndex(index)}
                    className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition outline-none ${
                      photoIndex === index
                        ? "border-amber-400 shadow-sm opacity-100"
                        : "border-transparent opacity-50 hover:opacity-100"
                    }`}
                  >
                    <GalleryImage src={src} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </Modal>
      )}

      {isNativePlatform() ? (
        <Suspense fallback={<PropertyDetailSkeleton />}>
          <MobilePropertyDetail
            property={property}
            galleryImages={galleryImages}
            exactCoordinates={exactCoordinates}
            hasUnits={hasUnits}
            maxPropertyGuests={maxPropertyGuests}
            checkIn={checkIn}
            checkOut={checkOut}
            guests={guests}
            adults={adults}
            children={children}
            infants={infants}
            propertySearch={propertySearch}
            estimate={estimate}
            dateError={dateError}
            datesBlocked={datesBlocked}
            liveReviews={liveReviews}
            recommended={recommended}
            today={today}
            selectedAddOns={selectedAddOns}
            onChangeAddOns={setSelectedAddOns}
            onOpenDatesModal={openDatesModal}
            onQuickDates={(nextIn, nextOut) => {
              handleDateChange(nextIn, nextOut);
              toast.success("Dates applied — ready to reserve!");
            }}
            onOpenMap={() => setMapOpen(true)}
            onOpenPhotos={(index, mode) => {
              setPhotoIndex(index);
              setGalleryMode(mode);
            }}
            onOpenAmenities={() => setAmenitiesModalOpen(true)}
            onShare={async () => {
              const url = `${getPublicSiteOrigin()}/properties/${encodeURIComponent(property.slug)}`;
              try {
                const outcome = await shareLinkOrCopy({ title: property.title, url });
                if (outcome === "copied") {
                  setShareMessage("Link copied to clipboard!");
                  toast.success("Property link copied to clipboard!");
                  setTimeout(() => setShareMessage(""), 3000);
                }
              } catch {
                setShareMessage("Could not share. Please copy URL.");
              }
            }}
            onReserve={() => navigate(checkoutUrlPath)}
          />
        </Suspense>
      ) : (
        <>
          {/* Main Page Container */}
          <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 sm:py-5">
            {/* Breadcrumb Navigation */}
            <nav aria-label="Breadcrumb" className="mb-2 text-xs font-medium text-slate-500">
              <ol className="flex flex-wrap items-center gap-1.5">
                <li>
                  <Link
                    to="/"
                    className="inline-flex items-center gap-1 outline-none transition hover:text-[#1b2e4b] focus-visible:ring-1 focus-visible:ring-[#1b2e4b]"
                  >
                    <Home className="h-3 w-3" />
                    <span>Home</span>
                  </Link>
                </li>
                <li>
                  <ChevronRight className="h-3 w-3 text-slate-300" />
                </li>
                <li>
                  <Link
                    to="/search"
                    className="outline-none transition hover:text-[#1b2e4b] focus-visible:ring-1 focus-visible:ring-[#1b2e4b]"
                  >
                    Stays
                  </Link>
                </li>
                <li>
                  <ChevronRight className="h-3 w-3 text-slate-300" />
                </li>
                <li>
                  <Link
                    to={`/search?type=${encodeURIComponent(property.type)}`}
                    className="outline-none transition hover:text-[#1b2e4b] focus-visible:ring-1 focus-visible:ring-[#1b2e4b]"
                  >
                    {property.type}
                  </Link>
                </li>
                <li>
                  <ChevronRight className="h-3 w-3 text-slate-300" />
                </li>
                <li className="font-semibold text-slate-900 truncate max-w-xs sm:max-w-md">
                  {property.title}
                </li>
              </ol>
            </nav>

            {/* Title Header with Badges & Action Buttons */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between pb-2">
              <div className="min-w-0">
                {/* Badges Row */}
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-[#1b2e4b]">
                    {property.type}
                  </span>
                  {property.verified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      <Check className="h-3 w-3 text-emerald-600" />
                      <span>Verified</span>
                    </span>
                  )}
                  {property.instantBook && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                      <Zap className="h-3 w-3 fill-amber-500 text-amber-500" />
                      <span>Instant Book</span>
                    </span>
                  )}
                  {(property.reviewScore || property.starRating) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-800">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      <span>
                        {property.reviewScore
                          ? property.reviewScore.toFixed(1)
                          : `${property.starRating}.0`}
                      </span>
                    </span>
                  )}
                </div>

                <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  {property.title}
                </h1>

                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-600">
                  <span className="inline-flex items-center gap-1 text-slate-700">
                    <MapPin className="h-4 w-4 shrink-0 text-amber-600" />
                    <span className="font-medium">{property.location}</span>
                  </span>
                  <span className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={() => setMapOpen(true)}
                    className="font-semibold text-[#1b2e4b] underline underline-offset-2 outline-none hover:text-[#243d64] focus-visible:ring-1 focus-visible:ring-[#1b2e4b]"
                  >
                    Show on map
                  </button>
                </div>
              </div>

              {/* Share & Wishlist Controls */}
              <div className="flex items-center gap-2 self-start sm:self-auto shrink-0 pt-0.5">
                <button
                  type="button"
                  aria-label="Share property"
                  onClick={async () => {
                    const url = `${getPublicSiteOrigin()}/properties/${encodeURIComponent(property.slug)}`;
                    try {
                      const outcome = await shareLinkOrCopy({ title: property.title, url });
                      if (outcome === "copied") {
                        setShareMessage("Link copied to clipboard!");
                        toast.success("Property link copied to clipboard!");
                        setTimeout(() => setShareMessage(""), 3000);
                      }
                    } catch {
                      setShareMessage("Could not share. Please copy URL.");
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs outline-none transition hover:border-slate-300 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                >
                  <Share2 className="h-3.5 w-3.5 text-slate-500" />
                  <span>Share</span>
                </button>

                <WishlistButton propertyId={property.id} propertySlug={property.slug} />
              </div>
            </div>

            {/* Compact Photo Gallery Hero (~320-350px height) */}
            <div className="mt-2.5">
              {galleryImages.length > 0 ? (
                <div className="relative">
                  {/* Desktop Responsive Bento Layout - Avoid empty gaps for 1-4 photos */}
                  <div className="hidden h-[230px] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-xl md:grid lg:h-[270px]">
                    {/* Main Hero Photo */}
                    <button
                      type="button"
                      aria-label="View main photo"
                      onClick={() => {
                        setPhotoIndex(0);
                        setGalleryMode("single");
                      }}
                      className={`group relative overflow-hidden bg-slate-100 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] ${
                        galleryImages.length === 1
                          ? "col-span-4 row-span-2"
                          : "col-span-2 row-span-2"
                      }`}
                    >
                      <GalleryImage
                        src={galleryImages[0]}
                        alt={`${property.title}, primary photo`}
                        priority
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    </button>

                    {/* Secondary Photos adapted to count so no blank grid cells render */}
                    {galleryImages.slice(1, 5).map((src, idx, list) => {
                      let spanClass = "col-span-1 row-span-1";
                      if (list.length === 1) spanClass = "col-span-2 row-span-2";
                      else if (list.length === 2) spanClass = "col-span-2 row-span-1";
                      else if (list.length === 3 && idx === 2) spanClass = "col-span-2 row-span-1";
                      return (
                        <button
                          key={idx}
                          type="button"
                          aria-label={`View photo ${idx + 2}`}
                          onClick={() => {
                            setPhotoIndex(idx + 1);
                            setGalleryMode("single");
                          }}
                          className={`group relative overflow-hidden bg-slate-100 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] ${spanClass}`}
                        >
                          <GalleryImage
                            src={src}
                            alt={`${property.title}, photo ${idx + 2}`}
                            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                          />
                        </button>
                      );
                    })}
                  </div>

                  {/* Mobile Single Photo Showcase (< 768px) - Compact Sizing */}
                  <div className="relative h-44 w-full overflow-hidden rounded-xl bg-slate-100 sm:h-52 md:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoIndex(0);
                        setGalleryMode("grid");
                      }}
                      className="block h-full w-full outline-none"
                    >
                      <GalleryImage
                        src={galleryImages[0]}
                        alt={property.title}
                        priority
                        className="h-full w-full object-cover"
                      />
                    </button>
                  </div>

                  {/* Floating "Show all photos" Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoIndex(0);
                      setGalleryMode("grid");
                    }}
                    className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-bold text-slate-800 shadow-md backdrop-blur-xs transition hover:bg-white focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>
                      {galleryImages.length === 1
                        ? "View photo"
                        : `Show all ${galleryImages.length} photos`}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="flex h-48 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-400">
                  Photos coming soon
                </div>
              )}
            </div>

            {/* Interactive Search & Date Modification Bar */}
            <div
              id="stay-search-bar"
              className="mt-3 rounded-2xl border border-slate-200/90 bg-white p-3 sm:p-4 shadow-sm"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                {/* Destination Pill */}
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200/60">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Destination
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs sm:text-sm font-bold text-slate-900">
                        {property.publicLocation || property.location}
                      </span>
                      <Link
                        to={`/search?checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}&adults=${adults}&children=${children}&infants=${infants}&guests=${guests}`}
                        className="shrink-0 text-xs font-semibold text-[#1b2e4b] underline hover:text-[#243d64]"
                        title="Change destination"
                      >
                        Change
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Quick Dates & Guests Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 lg:max-w-2xl">
                  {/* Check-in */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1.5 focus-within:border-[#1b2e4b] focus-within:bg-white transition">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Check-in
                    </label>
                    <input
                      aria-label="Check-in date"
                      type="date"
                      min={earliestCheckIn}
                      value={checkIn}
                      onChange={(e) => handleDateChange(e.target.value, checkOut)}
                      className="w-full bg-transparent text-xs font-semibold text-slate-900 outline-none cursor-pointer"
                    />
                  </div>

                  {/* Check-out */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1.5 focus-within:border-[#1b2e4b] focus-within:bg-white transition">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Check-out
                    </label>
                    <input
                      aria-label="Check-out date"
                      type="date"
                      min={earliestCheckOut}
                      value={checkOut}
                      onChange={(e) => handleDateChange(checkIn, e.target.value)}
                      className="w-full bg-transparent text-xs font-semibold text-slate-900 outline-none cursor-pointer"
                    />
                  </div>

                  {/* Guests trigger button */}
                  <button
                    type="button"
                    onClick={openDatesModal}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1.5 text-left outline-none transition hover:bg-slate-100/70 focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                  >
                    <div className="min-w-0">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Guests
                      </span>
                      <span className="block truncate text-xs font-semibold text-slate-900">
                        {guestSummary(adults, children, infants)}
                      </span>
                    </div>
                    <ChevronDown className="h-4 w-4 text-slate-400 shrink-0 ml-1" />
                  </button>
                </div>
              </div>
            </div>

            {/* Section Navigation Tabs (In-page) */}
            <div className="mt-4 border-b border-slate-200">
              <nav
                aria-label="Property sections"
                className="flex items-center gap-1.5 overflow-x-auto pb-2.5 text-xs sm:text-sm font-semibold text-slate-600 no-scrollbar"
              >
                {[
                  {
                    id: hasUnits ? "availability" : "stay-search",
                    label: hasUnits ? "Units & Prices" : "Reserve",
                    icon: Bed,
                  },
                  ...(property.addOns && property.addOns.length > 0
                    ? [{ id: "add-ons", label: "Add-ons", icon: Sparkles }]
                    : []),
                  { id: "overview", label: "Overview", icon: Home },
                  { id: "facilities", label: "Facilities", icon: Sparkles },
                  { id: "location", label: "Location", icon: MapPin },
                  { id: "house-rules", label: "House Rules", icon: Check },
                  { id: "host", label: "Host", icon: ShieldCheck },
                  { id: "reviews", label: "Reviews", icon: Star },
                ].map(({ id, label, icon: TabIcon }) => (
                  <a
                    key={id}
                    href={`#${id}`}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                  >
                    <TabIcon className="h-3.5 w-3.5 text-slate-400" />
                    <span>{label}</span>
                  </a>
                ))}
              </nav>
            </div>

            {/* Main Details and Booking Layout */}
            <div
              id="overview"
              className={`mt-4 grid gap-6 ${
                hasUnits ? "grid-cols-1" : "lg:grid-cols-[minmax(0,1fr)_360px]"
              }`}
            >
              {/* Main Content Flow */}
              <div className="min-w-0 space-y-6">
                {/* FIRST PRIORITY FOR MULTI-UNIT: Choose Your Unit (IndividualUnitPicker) */}
                {hasUnits && (
                  <section id="availability" className="scroll-mt-24 pt-1">
                    <div className="mb-4 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2.5">
                      <div>
                        <div className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 mb-1.5">
                          <Bed className="h-3.5 w-3.5" />
                          <span>Available Inventory & Rates</span>
                        </div>
                        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                          Choose your unit
                        </h2>
                        <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
                          Select one or more available rooms or suites to accommodate your stay.
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1 text-xs font-medium text-emerald-800 self-start sm:self-auto">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        <span>Instant booking available</span>
                      </div>
                    </div>
                    <IndividualUnitPicker
                      adults={adults}
                      children={children}
                      infants={infants}
                      onResetSearch={openDatesModal}
                      onChangeDates={openDatesModal}
                      propertyId={property.id}
                      propertyTitle={property.title}
                      fallbackImage={property.images[0]}
                      stayCheckIn={property.checkIn}
                      stayCheckOut={
                        checkIn && checkOut && checkIn === checkOut ? "23:59" : property.checkOut
                      }
                      cancellationPolicy={property.cancellationPolicy}
                      checkIn={checkIn}
                      checkOut={checkOut}
                      guests={guests}
                      previewUnits={property.units}
                      weekendPremium={property.weekendPremium}
                      serviceFeePercent={property.serviceFeePercent}
                      taxPercent={property.taxPercent}
                      bookingEnabled={
                        property.individualUnitBookingEnabled === true ||
                        property.inventoryVersion === 2
                      }
                      dateError={dateError}
                      occupancyLabel={guestSummary(adults, children, infants)}
                      addOnsQueryParam={addOnsQueryParam}
                    />
                  </section>
                )}

                {/* Quick Specs Overview & About Stay */}
                <div className={`space-y-4 ${hasUnits ? "border-t border-slate-200 pt-6" : ""}`}>
                  {/* Quick Specs Pills */}
                  <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm text-slate-700">
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-1.5 font-medium border border-slate-200">
                      <Users className="h-4 w-4 text-slate-500" />
                      <span>{maxPropertyGuests} guests max</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-1.5 font-medium border border-slate-200">
                      <Bed className="h-4 w-4 text-slate-500" />
                      <span>
                        {property.bedrooms} bedrooms · {property.beds} beds
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-1.5 font-medium border border-slate-200">
                      <Bath className="h-4 w-4 text-slate-500" />
                      <span>{property.bathrooms} bathrooms</span>
                    </span>
                    {property.checkIn && (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-1.5 font-medium border border-slate-200">
                        <Clock className="h-4 w-4 text-slate-500" />
                        <span>Check-in: {property.checkIn}</span>
                      </span>
                    )}
                    {property.checkOut && (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-1.5 font-medium border border-slate-200">
                        <Clock className="h-4 w-4 text-slate-500" />
                        <span>Check-out: {property.checkOut}</span>
                      </span>
                    )}
                  </div>

                  {/* Description & Summary */}
                  <div className="space-y-2">
                    <h2 className="text-xl font-bold text-slate-900">About this stay</h2>
                    <p
                      className={`text-sm leading-relaxed text-slate-600 sm:text-base ${
                        descriptionExpanded ? "" : "line-clamp-3 md:line-clamp-none"
                      }`}
                    >
                      {property.summary || property.description}
                    </p>
                    <button
                      type="button"
                      aria-expanded={descriptionExpanded}
                      onClick={() => setDescriptionExpanded((val) => !val)}
                      className="text-xs font-bold text-[#1b2e4b] underline underline-offset-2 outline-none hover:text-[#243d64] md:hidden"
                    >
                      {descriptionExpanded ? "Show less" : "Show more"}
                    </button>
                  </div>
                </div>

                {/* Facilities / Amenities Section */}
                <section id="facilities" className="scroll-mt-24 border-t border-slate-200 pt-6">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
                      What this place offers
                    </h2>
                    {property.amenities.length > 8 && (
                      <button
                        type="button"
                        onClick={() => setAmenitiesModalOpen(true)}
                        className="text-xs font-bold text-[#1b2e4b] underline underline-offset-2 hover:text-[#243d64]"
                      >
                        View all {property.amenities.length}
                      </button>
                    )}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {property.amenities.slice(0, 8).map((amenity) => (
                      <div
                        key={amenity}
                        className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs font-medium text-slate-800"
                      >
                        <AmenityIcon name={amenity} />
                        <span className="truncate">{amenity}</span>
                      </div>
                    ))}
                  </div>
                  {property.amenities.length > 8 && (
                    <button
                      type="button"
                      onClick={() => setAmenitiesModalOpen(true)}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs hover:bg-slate-50 hover:border-slate-300"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                      <span>Show all {property.amenities.length} amenities</span>
                    </button>
                  )}
                </section>

                {/* Optional Stay Add-ons Section (Web Property Page) */}
                {property.addOns && property.addOns.length > 0 ? (
                  <section id="add-ons" className="scroll-mt-24 border-t border-slate-200 pt-6">
                    <GuestAddOnsSelector
                      addOns={property.addOns}
                      selected={selectedAddOns}
                      nights={Math.max(1, estimate?.nights ?? 1)}
                      guests={guests}
                      onChange={setSelectedAddOns}
                    />
                  </section>
                ) : null}

                {/* Location & Map Section */}
                <section id="location" className="scroll-mt-24 border-t border-slate-200 pt-6">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
                        Where you will stay
                      </h2>
                      <div className="mt-1 flex items-center gap-1.5 text-xs sm:text-sm text-slate-600">
                        <MapPin className="h-4 w-4 shrink-0 text-amber-600" />
                        <span>{property.publicLocation || property.location}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMapOpen(true)}
                      className="self-start sm:self-auto inline-flex items-center gap-1.5 text-xs font-bold text-[#1b2e4b] underline hover:text-[#243d64]"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      <span>Open interactive map</span>
                    </button>
                  </div>

                  <div className="relative h-[220px] sm:h-[260px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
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
                      <div className="flex h-full items-center justify-center text-sm text-slate-500">
                        Map coordinates not available
                      </div>
                    )}
                    <div className="absolute left-3 top-3 rounded-lg bg-white/95 px-2.5 py-1 text-xs font-semibold text-[#1b2e4b] shadow-xs backdrop-blur-xs">
                      Approximate area
                    </div>
                    <button
                      type="button"
                      onClick={() => setMapOpen(true)}
                      className="absolute bottom-3 right-3 rounded-xl bg-[#1b2e4b] px-3.5 py-1.5 text-xs font-semibold text-white shadow-md transition hover:bg-[#243d64] focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                    >
                      Open map
                    </button>
                  </div>

                  {property.transportDetails && (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <Navigation className="h-3.5 w-3.5 text-slate-500" />
                        <span>Getting there</span>
                      </h3>
                      <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600 whitespace-pre-line">
                        {property.transportDetails}
                      </p>
                    </div>
                  )}
                </section>

                {/* House Rules & Cancellation Policy - Side by Side on Desktop */}
                <section id="house-rules" className="scroll-mt-24 border-t border-slate-200 pt-6">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Left Card: House Rules */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 sm:p-5">
                      <PropertyHouseRules
                        property={property}
                        availabilityAnchor={hasUnits ? "availability" : "stay-search"}
                      />
                    </div>

                    {/* Right Card: Cancellation Policy */}
                    <div
                      id="cancellation-policy"
                      className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 sm:p-5 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-3">
                          <ShieldCheck className="h-5 w-5 text-emerald-600" />
                          <h2 className="text-lg font-bold text-slate-900">Cancellation policy</h2>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                          <h3 className="text-sm font-bold capitalize text-slate-900">
                            {property.cancellationPolicy
                              ? /cancellation/i.test(property.cancellationPolicy)
                                ? property.cancellationPolicy
                                : `${property.cancellationPolicy} Cancellation`
                              : "Flexible Cancellation"}
                          </h3>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                            {/strict/i.test(property.cancellationPolicy || "")
                              ? "Strict cancellation terms apply. Please confirm your travel dates and house rules carefully before booking."
                              : /moderate/i.test(property.cancellationPolicy || "")
                                ? "Moderate cancellation terms apply. Partial or timed refunds depend on how far in advance you cancel before check-in."
                                : "Cancel up to 48 hours prior to check-in for a full refund minus processing fees. Review house rules and dates prior to confirmation."}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 flex items-center gap-2 text-xs font-medium text-slate-500">
                        <Check className="h-4 w-4 text-emerald-600" />
                        <span>Verified policy protected by StayCo guarantees</span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Meet Your Host Section */}
                {stayDetails}

                {/* Guest Reviews Section */}
                <div id="reviews" className="scroll-mt-24 border-t border-slate-200 pt-6">
                  <GuestReviews
                    reviews={liveReviews}
                    availabilityAnchor={hasUnits ? "availability" : "stay-search"}
                  />
                </div>
              </div>

              {/* Right Column: Sticky Booking Widget (Only when single-unit property) */}
              {!hasUnits && (
                <aside id="stay-search" className="min-w-0 scroll-mt-24">
                  <div className="sticky top-24 rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xl shadow-slate-900/5">
                    {/* Price Display */}
                    <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
                      <div>
                        <span className="text-[11px] font-medium text-slate-400 block">From</span>
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-bold text-slate-900 sm:text-3xl">
                            {formatINR(
                              withCommission(property.pricePerNight, property.serviceFeePercent),
                            )}
                          </span>
                          <span className="text-xs text-slate-500">/ night</span>
                        </div>
                      </div>
                    </div>

                    {/* Availability Notice */}
                    {property.availability && (
                      <div className="mt-4 rounded-xl bg-amber-50/70 border border-amber-200/60 p-3">
                        <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                          <span>{property.availability.label}</span>
                        </p>
                        <p className="mt-1 text-xs text-amber-800/80 leading-relaxed">
                          {property.availability.detail}
                        </p>
                      </div>
                    )}

                    {/* Check-in / Check-out and Guests Box */}
                    <div className="mt-4 rounded-xl border border-slate-200 divide-y divide-slate-200 overflow-hidden bg-white">
                      <div className="grid grid-cols-2 divide-x divide-slate-200">
                        <label className="p-2.5 block cursor-pointer transition hover:bg-slate-50 focus-within:bg-slate-50">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            Check-in
                          </span>
                          <input
                            aria-label="Check-in date"
                            type="date"
                            min={earliestCheckIn}
                            value={checkIn}
                            onChange={(event) => handleDateChange(event.target.value, checkOut)}
                            className="w-full bg-transparent text-xs font-semibold text-slate-900 outline-none mt-0.5 cursor-pointer"
                          />
                        </label>
                        <label className="p-2.5 block cursor-pointer transition hover:bg-slate-50 focus-within:bg-slate-50">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            Check-out
                          </span>
                          <input
                            aria-label="Check-out date"
                            type="date"
                            min={earliestCheckOut}
                            value={checkOut}
                            onChange={(event) => handleDateChange(checkIn, event.target.value)}
                            className="w-full bg-transparent text-xs font-semibold text-slate-900 outline-none mt-0.5 cursor-pointer"
                          />
                        </label>
                      </div>

                      <div ref={guestPickerRef} className="relative p-2.5">
                        <button
                          type="button"
                          onClick={() => setGuestPickerOpen((open) => !open)}
                          aria-expanded={guestPickerOpen}
                          aria-haspopup="dialog"
                          className="flex w-full items-center justify-between text-left outline-none"
                        >
                          <div>
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              Guests
                            </span>
                            <span className="block text-xs font-semibold text-slate-900 mt-0.5">
                              {guestSummary(draftAdults, draftChildren, draftInfants)}
                            </span>
                          </div>
                          <ChevronDown
                            className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
                              guestPickerOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {/* Guest Picker Popover */}
                        {guestPickerOpen && (
                          <div
                            role="dialog"
                            aria-label="Choose guests"
                            onKeyDown={(event) => {
                              if (event.key === "Escape") setGuestPickerOpen(false);
                            }}
                            className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-50 max-h-[70vh] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-4 shadow-xl"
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
                            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                              This stay accommodates up to {maxPropertyGuests} guests, excluding
                              infants.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setAdults(draftAdults);
                                setChildren(draftChildren);
                                setInfants(draftInfants);
                                const params = new URLSearchParams(searchParams);
                                params.set("adults", String(draftAdults));
                                params.set("children", String(draftChildren));
                                params.set("infants", String(draftInfants));
                                params.set("guests", String(draftAdults + draftChildren));
                                setSearchParams(params, { replace: true });
                                setGuestPickerOpen(false);
                              }}
                              className="mt-3.5 w-full rounded-xl bg-[#1b2e4b] py-2 text-xs font-semibold text-white shadow-xs outline-none transition hover:bg-[#243d64] focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                            >
                              Done
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Date Error or Blocked Message */}
                    {dateError ? (
                      <div
                        role="alert"
                        className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-800"
                      >
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                        <span>{dateError}</span>
                      </div>
                    ) : datesBlocked ? (
                      <div
                        role="alert"
                        className="mt-3 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-800"
                      >
                        <div className="flex items-start gap-2">
                          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                          <div>
                            <p className="font-bold">Dates Not Available / Blocked</p>
                            <p className="mt-0.5 leading-relaxed text-rose-700">
                              This stay is already booked or blocked by the host for your selected
                              dates ({checkIn} to {checkOut}). Please choose different dates.
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {/* Price Quote Breakdown */}
                    {estimate && !dateError && !datesBlocked ? (
                      <dl className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                        <div className="flex justify-between">
                          <dt>
                            Accommodation ({estimate.nights}{" "}
                            {estimate.nights === 1 ? "night" : "nights"})
                          </dt>
                          <dd className="font-semibold text-slate-800">
                            {formatINR(estimate.accommodation)}
                          </dd>
                        </div>
                        {estimate.cleaningFee > 0 && (
                          <div className="flex justify-between">
                            <dt>Cleaning fee</dt>
                            <dd className="font-semibold text-slate-800">
                              {formatINR(estimate.cleaningFee)}
                            </dd>
                          </div>
                        )}
                        {estimate.taxes > 0 && (
                          <div className="flex justify-between">
                            <dt>Taxes</dt>
                            <dd className="font-semibold text-slate-800">
                              {formatINR(estimate.taxes)}
                            </dd>
                          </div>
                        )}
                        {addOnsQuote.addOnsTotal > 0 && (
                          <div className="flex justify-between text-emerald-700 font-medium">
                            <dt>Add-ons ({addOnsQuote.lines.length})</dt>
                            <dd className="font-bold">+{formatINR(addOnsQuote.addOnsTotal)}</dd>
                          </div>
                        )}
                        <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                          <dt>Total</dt>
                          <dd>{formatINR(estimate.total + addOnsQuote.addOnsTotal)}</dd>
                        </div>
                      </dl>
                    ) : (
                      <p className="mt-4 text-center text-xs text-slate-400">
                        {datesBlocked
                          ? "Dates unavailable for booking."
                          : "Select check-in and check-out dates to calculate total."}
                      </p>
                    )}

                    {/* Primary CTA Link to Checkout */}
                    {datesBlocked ? (
                      <button
                        type="button"
                        onClick={openDatesModal}
                        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-200 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-300 active:scale-[0.99]"
                      >
                        <Calendar className="h-4 w-4 text-slate-500" />
                        <span>Change dates</span>
                      </button>
                    ) : estimate && !dateError ? (
                      hasUnits ? (
                        <button
                          type="button"
                          onClick={() => {
                            const target =
                              document.getElementById("availability") ||
                              document.getElementById("stay-units");
                            if (target) {
                              target.scrollIntoView({ behavior: "smooth", block: "start" });
                            }
                          }}
                          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] py-3 text-sm font-semibold text-white shadow-xs outline-none transition duration-150 hover:bg-[#243d64] hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#1b2e4b] active:scale-[0.99]"
                        >
                          <span>Select a unit to reserve</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      ) : (
                        <Link
                          to={checkoutUrlPath}
                          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] py-3 text-sm font-semibold text-white shadow-xs outline-none transition duration-150 hover:bg-[#243d64] hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#1b2e4b] active:scale-[0.99]"
                        >
                          <span>Continue to checkout</span>
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={openDatesModal}
                        className="mt-4 flex w-full items-center justify-center rounded-xl bg-[#1b2e4b] py-3 text-sm font-semibold text-white shadow-xs outline-none transition hover:bg-[#243d64]"
                      >
                        Select dates to reserve
                      </button>
                    )}

                    <p className="mt-3 text-center text-[11px] text-slate-400">
                      You won't be charged yet. Cancellation options on next step.
                    </p>
                  </div>
                </aside>
              )}
            </div>

            {/* More Stays to Consider Carousel */}
            <section className="mt-10 border-t border-slate-200 pt-8">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-700">
                    Explore More
                  </p>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    More stays to consider
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous properties"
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
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-2xs outline-none transition hover:border-slate-300 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next properties"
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
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-2xs outline-none transition hover:border-slate-300 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div
                ref={recommendationsRef}
                role="region"
                aria-label="More stays to consider"
                aria-roledescription="carousel"
                tabIndex={0}
                className="mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              >
                {recommended.map((item) => (
                  <div
                    key={item.id}
                    className="min-w-0 w-full shrink-0 snap-start sm:w-[calc((100%_-_1rem)/2)] lg:w-[calc((100%_-_2rem)/3)] xl:w-[calc((100%_-_3rem)/4)]"
                  >
                    <PropertyCard property={item} search={propertySearch} />
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Mobile Sticky Booking Action Bar (When not unit-based) */}
          {!hasUnits && (
            <div className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-4 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] shadow-[0_-8px_24px_rgba(15,23,42,0.1)] backdrop-blur-md sm:hidden">
              <div className="min-w-0">
                <p className="text-base font-extrabold text-slate-900">
                  {formatINR(withCommission(property.pricePerNight, property.serviceFeePercent))}
                  <span className="text-xs font-normal text-slate-500"> / night</span>
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {checkIn && checkOut ? `${checkIn} to ${checkOut}` : "Select dates"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (
                    isNativePlatform() &&
                    checkIn &&
                    checkOut &&
                    estimate &&
                    !dateError &&
                    !datesBlocked
                  ) {
                    navigate(
                      `/checkout/${property.id}?checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}&guests=${guests}&adults=${adults}&children=${children}&infants=${infants}&propertyTitle=${encodeURIComponent(property.title)}&bookingMode=${property.instantBook ? "instant" : "request"}`,
                    );
                    return;
                  }
                  document
                    .getElementById("stay-search")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1b2e4b] px-5 text-sm font-bold text-white shadow-xs outline-none transition hover:bg-[#243d64] focus-visible:ring-2 focus-visible:ring-[#1b2e4b] active:scale-95"
              >
                <span>
                  {checkIn && checkOut ? (estimate ? "I'll Reserve" : "Reserve") : "Check dates"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}
    </>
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
      className={`flex items-center justify-between py-2.5 ${
        last ? "" : "border-b border-slate-100"
      }`}
    >
      <div>
        <p className="text-xs sm:text-sm font-semibold text-slate-900">{label}</p>
        <p className="text-[11px] text-slate-500">{detail}</p>
      </div>
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          onClick={onDecrease}
          disabled={!canDecrease}
          title={!canDecrease ? `Minimum ${label.toLowerCase()} reached` : undefined}
          className="flex h-8 w-8 sm:h-8 sm:w-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 outline-none transition hover:border-slate-300 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-slate-50 active:scale-95"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="w-5 text-center text-xs sm:text-sm font-bold text-slate-900">{value}</span>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          onClick={onIncrease}
          disabled={!canIncrease}
          title={!canIncrease ? `Maximum ${label.toLowerCase()} reached` : undefined}
          className="flex h-8 w-8 sm:h-8 sm:w-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 outline-none transition hover:border-slate-300 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-slate-50 active:scale-95"
        >
          <Plus className="h-3.5 w-3.5" />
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

function GalleryImage({
  src,
  alt,
  className,
  priority = false,
}: {
  src?: string;
  alt: string;
  className: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(!src);
  if (failed) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-slate-100 p-4 text-center text-xs font-medium text-slate-400`}
      >
        <span>Photo unavailable</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding={priority ? "sync" : "async"}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function positiveNumber(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function nonNegativeNumber(value: string | null) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
}

export default PropertyPage;
