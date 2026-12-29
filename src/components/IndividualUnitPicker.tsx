import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/features/auth/AuthProvider";
import { individualCommand, type AvailableUnit } from "@/services/individualBookingService";
import { formatINR } from "@/utils/format";
import type { PropertyUnitPreview } from "@/types/property";
import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "@/lib/firebase";
import { projectUnitDetails, type UnitDetails } from "../../functions/src/domain/unitDetails";
import { calculateSlabGstForUnits, resolveGstSlabPercent } from "../../functions/src/domain/gst";
import UnitDetailsModal from "./UnitDetailsModal";
import { unitsForGuests } from "@/utils/unitCapacity";
import { indiaDateRange, isWeekendIndia, stayNights } from "@/utils/indiaDate";
import { ReusablePagination } from "@/components/common/table";
import { isNativePlatform } from "@/platform";
import {
  AlertCircle,
  ArrowRight,
  Bath,
  Bed,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Info,
  Minus,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";

type Props = {
  propertyId: string;
  propertyTitle: string;
  checkIn: string;
  checkOut: string;
  stayCheckIn?: string;
  stayCheckOut?: string;
  cancellationPolicy?: string;
  guests: number;
  fallbackImage?: string;
  previewUnits?: PropertyUnitPreview[];
  weekendPremium?: number;
  serviceFeePercent?: number;
  taxPercent?: number;
  bookingEnabled: boolean;
  dateError?: string | null;
  occupancyLabel?: string;
  addOnsQueryParam?: string;
  onChangeDates?: () => void;
  onResetSearch?: () => void;
  adults?: number;
  children?: number;
  infants?: number;
};

function availableQuantity(value: unknown) {
  const quantity = Number(value);
  return Number.isInteger(quantity) && quantity > 0 ? Math.min(quantity, 1000) : 1;
}

function formatStayDate(value: string) {
  if (!value) return "Not selected";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

function formatUnitPolicy(cancellationPolicy?: string, fallbackTerms?: string) {
  const cleanedProp =
    cancellationPolicy && !/^not specified$/i.test(cancellationPolicy.trim())
      ? cancellationPolicy.trim()
      : "";
  const raw = (cleanedProp || fallbackTerms || "").trim();
  if (!raw || /check availability for/i.test(raw)) {
    return { label: "Terms shown at availability check", tone: "neutral" as const };
  }
  const capitalized = raw.charAt(0).toUpperCase() + raw.slice(1);
  const label = /cancellation/i.test(capitalized) ? capitalized : `${capitalized} cancellation`;
  const isFlexible = /flex|free/i.test(raw);
  return { label, tone: isFlexible ? ("emerald" as const) : ("neutral" as const) };
}

const globalAvailabilityCache = new Map<string, { units: AvailableUnit[]; timestamp: number }>();

export function clearAvailabilityCacheForTesting() {
  globalAvailabilityCache.clear();
}

function UnitThumbnail({
  src,
  alt,
  priority = false,
  placeholderText = "Unit photo",
}: {
  src?: string;
  alt: string;
  priority?: boolean;
  placeholderText?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span className="flex h-full w-full items-center justify-center p-2 text-center text-xs font-semibold text-slate-400">
        {placeholderText}
      </span>
    );
  }

  return (
    <>
      {!loaded && (
        <span aria-hidden="true" className="absolute inset-0 animate-pulse bg-slate-200/80" />
      )}
      <img
        src={src}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setLoaded(true);
          setFailed(true);
        }}
        ref={(node) => {
          if (node?.complete && node.naturalWidth > 0 && !loaded) {
            setLoaded(true);
          }
        }}
        className={`h-full w-full object-cover transition-all duration-300 group-hover/img:scale-105 ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
      />
    </>
  );
}

export default function IndividualUnitPicker({
  propertyId,
  propertyTitle,
  checkIn,
  checkOut,
  stayCheckIn = "Not specified",
  stayCheckOut = "Not specified",
  cancellationPolicy = "Not specified",
  guests,
  fallbackImage,
  previewUnits = [],
  weekendPremium = 0,
  serviceFeePercent = 0,
  taxPercent = 0,
  bookingEnabled,
  dateError,
  occupancyLabel,
  addOnsQueryParam = "",
  onChangeDates,
  onResetSearch,
  adults = guests,
  children = 0,
  infants = 0,
}: Props) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const resumeUnit = searchParams.get("reserveUnit");
  const [catalogue, setCatalogue] = useState<
    (UnitDetails & { id: string; maxGuests: number; pricePerNight: number; quantity?: number })[]
  >([]);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [detail, setDetail] = useState<UnitDetails | null>(null);
  const [detailsUnavailable, setDetailsUnavailable] = useState(false);

  type UnitDetailsCatalogueItem = UnitDetails & {
    id: string;
    maxGuests: number;
    pricePerNight: number;
    quantity?: number;
  };

  const UNIT_DETAILS_CACHE_TTL_MS = 45_000;
  const unitDetailsCache = new Map<
    string,
    { expiresAt: number; units: UnitDetailsCatalogueItem[] }
  >();
  const unitDetailsInflight = new Map<string, Promise<UnitDetailsCatalogueItem[]>>();

  function loadUnitDetailsList(propertyId: string): Promise<UnitDetailsCatalogueItem[]> {
    const cached = unitDetailsCache.get(propertyId);
    if (cached && cached.expiresAt > Date.now()) {
      return Promise.resolve(cached.units);
    }
    const inflight = unitDetailsInflight.get(propertyId);
    if (inflight) return inflight;

    const promise = httpsCallable<
      { action: string; propertyId: string },
      { units: UnitDetailsCatalogueItem[] }
    >(
      firebaseFunctions!,
      "unitDetails",
    )({ action: "list", propertyId })
      .then((result) => {
        unitDetailsCache.set(propertyId, {
          units: result.data.units,
          expiresAt: Date.now() + UNIT_DETAILS_CACHE_TTL_MS,
        });
        return result.data.units;
      })
      .finally(() => {
        unitDetailsInflight.delete(propertyId);
      });

    unitDetailsInflight.set(propertyId, promise);
    return promise;
  }

  useEffect(() => {
    let active = true;
    const loadCatalogue = (background = false) => {
      if (!firebaseFunctions) {
        setCatalogueLoading(false);
        return;
      }
      const hasCached = Boolean(
        unitDetailsCache.get(propertyId) &&
        unitDetailsCache.get(propertyId)!.expiresAt > Date.now(),
      );
      if (!background && !hasCached) setCatalogueLoading(true);
      void loadUnitDetailsList(propertyId)
        .then((units) => {
          if (active) {
            setCatalogue(units);
            setDetailsUnavailable(false);
          }
        })
        .catch(() => {
          if (active && !background) setDetailsUnavailable(true);
        })
        .finally(() => {
          if (active) setCatalogueLoading(false);
        });
    };
    const initialCached = unitDetailsCache.get(propertyId);
    setCatalogue(initialCached && initialCached.expiresAt > Date.now() ? initialCached.units : []);
    setDetailsUnavailable(false);
    loadCatalogue(false);
    const refresh = () => {
      if (document.visibilityState === "visible") loadCatalogue(true);
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [propertyId]);

  const [reserveMessage, setReserveMessage] = useState("");
  const { user } = useAuth();
  const [units, setUnits] = useState<AvailableUnit[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [selectedQuantities, setSelectedQuantities] = useState<Record<string, number>>({});
  const [reserveChecking, setReserveChecking] = useState(false);
  const requestVersion = useRef(0);
  const lastPropertyId = useRef(propertyId);
  const availabilityCacheRef = useRef<Map<string, { units: AvailableUnit[]; timestamp: number }>>(
    new Map(),
  );
  const activeRequestPromiseRef = useRef<Promise<unknown> | null>(null);
  const validDates = Boolean(checkIn && checkOut && checkOut >= checkIn && !dateError);

  useEffect(() => {
    let active = true;
    if (lastPropertyId.current !== propertyId) {
      setUnits(null);
      availabilityCacheRef.current.clear();
      lastPropertyId.current = propertyId;
    }
    setError("");
    setReserveMessage("");
    setBusy(false);
    setSelectedQuantities({});
    if (!bookingEnabled || !user || !validDates) {
      setUnits(null);
      return;
    }

    const cacheKey = `${propertyId}:${checkIn}:${checkOut}:${guests}`;
    if (revision === 0) {
      const cached =
        globalAvailabilityCache.get(cacheKey) || availabilityCacheRef.current.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < 120_000) {
        setUnits(cached.units);
        setBusy(false);
        if (resumeUnit) {
          const unit = cached.units.find((item) => item.unitId === resumeUnit);
          if (unit) {
            navigate(checkoutUrl(unit), { replace: true });
            return;
          }
          setReserveMessage(
            "Your selected unit is no longer available. Please choose another unit or change your dates.",
          );
          const next = new URLSearchParams(searchParams);
          next.delete("reserveUnit");
          setSearchParams(next, { replace: true });
        }
        return;
      }
    }

    // Do not keep showing a previous date/guest result while the new search
    // is being validated. Results are rendered only after the fresh response.
    setUnits(null);
    const currentRequest = ++requestVersion.current;
    setBusy(true);
    // Debounce date/guest changes so a calendar interaction does not create a
    // request for every intermediate value.
    const debounce = window.setTimeout(() => {
      const startedAt = performance.now();
      const request = individualCommand<{ units: AvailableUnit[] }>("list", {
        propertyId,
        checkIn,
        checkOut,
        guests,
      });
      activeRequestPromiseRef.current = request;
      let timeoutId = 0;
      const timeout = new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(
          () => reject(new Error("Availability is taking longer than expected.")),
          25000,
        );
      });
      void Promise.race([request, timeout])
        .then((result) => {
          if (!active || currentRequest !== requestVersion.current) return;
          const available = (result?.units ?? [])
            .map((unit) => {
              const matchedCatalogue = catalogue.find((item) => item.name === unit.unitName);
              const resolvedUnitId =
                unit.unitId && unit.unitId !== "undefined" && unit.unitId !== "null"
                  ? unit.unitId
                  : matchedCatalogue?.id
                    ? matchedCatalogue.id
                    : (matchedCatalogue as { unitId?: string })?.unitId || "";
              const resolvedUnitTypeId =
                unit.unitTypeId && unit.unitTypeId !== "undefined" && unit.unitTypeId !== "null"
                  ? unit.unitTypeId
                  : (matchedCatalogue as { unitTypeId?: string })?.unitTypeId || resolvedUnitId;
              return {
                ...unit,
                unitId: resolvedUnitId,
                unitTypeId: resolvedUnitTypeId,
              };
            })
            .filter((unit) => unit.available);
          console.info("[availability.performance]", {
            durationMs: Math.round(performance.now() - startedAt),
            candidateUnits: result.units.length,
            availableUnits: available.length,
          });
          globalAvailabilityCache.set(cacheKey, { units: available, timestamp: Date.now() });
          availabilityCacheRef.current.set(cacheKey, { units: available, timestamp: Date.now() });
          setUnits(available);
          if (resumeUnit) {
            const unit = available.find((item) => item.unitId === resumeUnit);
            if (unit) {
              navigate(checkoutUrl(unit), { replace: true });
              return;
            }
            setReserveMessage(
              "Your selected unit is no longer available. Please choose another unit or change your dates.",
            );
            const next = new URLSearchParams(searchParams);
            next.delete("reserveUnit");
            setSearchParams(next, { replace: true });
          }
        })
        .catch((reason) => {
          if (active && currentRequest === requestVersion.current)
            setError(
              reason instanceof Error && reason.message.includes("longer")
                ? "Availability is taking longer than expected."
                : "We could not check availability.",
            );
        })
        .finally(() => {
          window.clearTimeout(timeoutId);
          if (active && currentRequest === requestVersion.current) setBusy(false);
        });
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(debounce);
      requestVersion.current += 1;
    };
  }, [propertyId, checkIn, checkOut, guests, bookingEnabled, user?.uid, validDates, revision]);

  useEffect(() => {
    if (!catalogue.length) return;
    setUnits((current) => {
      if (!current || !current.length) return current;
      return current.map((unit) => {
        const matched = catalogue.find((c) => c.name === unit.unitName);
        if (!matched) return unit;
        const matchedId = matched.id || (matched as { unitId?: string })?.unitId;
        const matchedTypeId = (matched as { unitTypeId?: string })?.unitTypeId || matchedId;
        return {
          ...unit,
          unitId: matchedId && !matchedId.startsWith("unit_") ? matchedId : unit.unitId,
          unitTypeId:
            matchedTypeId && !matchedTypeId.startsWith("unit_") ? matchedTypeId : unit.unitTypeId,
        };
      });
    });
  }, [catalogue]);

  // Submitted previews may include paused units; never use them as guest inventory.
  // Before dates are selected, use the approved property form as the immediate source of unit quantities.
  // The live catalogue is only needed once a dated availability check is being performed.
  const sourceUnits = user
    ? [...previewUnits, ...catalogue]
    : catalogue.length
      ? catalogue
      : previewUnits;
  const guestUnitMap = new Map<string, (typeof sourceUnits)[number]>();
  for (const unit of sourceUnits) {
    const existing = guestUnitMap.get(unit.name);
    if (!existing) {
      guestUnitMap.set(unit.name, unit);
      continue;
    }
    const prefersIncoming = (unit.images?.length ?? 0) > 0 && (existing.images?.length ?? 0) === 0;
    if (prefersIncoming || availableQuantity(unit.quantity) > availableQuantity(existing.quantity))
      guestUnitMap.set(unit.name, {
        ...existing,
        ...unit,
        images: unit.images?.length ? unit.images : existing.images,
      });
  }

  const guestVisibleUnits = [...guestUnitMap.values()].sort(
    (left, right) =>
      Number(right.bedrooms ?? 0) - Number(left.bedrooms ?? 0) ||
      left.name.localeCompare(right.name),
  );
  const matching = unitsForGuests(guestVisibleUnits, guests);
  const stayDates = validDates ? indiaDateRange(checkIn, checkOut) : [];
  const normalizedWeekendPremium = Math.max(0, Math.min(100, Number(weekendPremium) || 0));
  const weekendNightsCount = validDates
    ? stayDates.filter((date) => isWeekendIndia(date)).length
    : 0;
  const weekdayNightsCount = validDates
    ? Math.max(0, stayDates.length - weekendNightsCount)
    : 0;
  const hasWeekendRateApplied = normalizedWeekendPremium > 0 && weekendNightsCount > 0;
  const isMixedWeekdayWeekend =
    hasWeekendRateApplied && weekdayNightsCount > 0 && weekendNightsCount > 0;
  const unitStayAccommodation = (basePrice: number) => {
    if (!validDates || stayDates.length === 0) return Math.round(basePrice);
    const weekendRatio = 1 + normalizedWeekendPremium / 100;
    return stayDates.reduce(
      (sum, date) =>
        sum + (isWeekendIndia(date) ? Math.round(basePrice * weekendRatio) : Math.round(basePrice)),
      0,
    );
  };

  const liveRows = bookingEnabled && user && validDates;
  const liveUnitNames = new Set((units ?? []).map((unit) => unit.unitName));
  const combinedSelection = Boolean(
    liveRows && matching.some((unit) => !liveUnitNames.has(unit.name)),
  );
  const hasPreviewSelection = Object.values(selectedQuantities).some((quantity) => quantity > 0);
  // Once inventory-v2 availability has loaded, keep the page on the live unit flow.
  // Falling back to the preview rows here sends checkout through legacy createBooking.
  const showLiveRows = Boolean(liveRows && units !== null);

  const rows = showLiveRows
    ? (() => {
        type LiveUnitGroup = {
          firstUnit: AvailableUnit;
          availableUnitIds: string[];
          count: number;
        };
        const liveUnitGroups: LiveUnitGroup[] = [];
        const groupByName = new Map<string, LiveUnitGroup>();

        for (const unit of units ?? []) {
          if (!unit.available) continue;
          const existing = groupByName.get(unit.unitName);
          if (!existing) {
            const group: LiveUnitGroup = {
              firstUnit: unit,
              availableUnitIds: [unit.unitId],
              count: 1,
            };
            groupByName.set(unit.unitName, group);
            liveUnitGroups.push(group);
          } else {
            existing.availableUnitIds.push(unit.unitId);
            existing.count += 1;
          }
        }

        return liveUnitGroups
          .filter(({ firstUnit }) => {
            const candidate = guestVisibleUnits.find((c) => c.name === firstUnit.unitName);
            return (candidate?.maxGuests ?? guests) >= guests;
          })
          .map(({ firstUnit, availableUnitIds, count }, index) => {
            const guestItem = guestVisibleUnits.find((c) => c.name === firstUnit.unitName);
            const catalogueItem = catalogue.find((c) => c.name === firstUnit.unitName);
            const catalogueQty = availableQuantity(catalogueItem?.quantity);
            const guestQty = availableQuantity(guestItem?.quantity);
            const dynamicQty = Math.max(1, count, catalogueQty, guestQty);
            const baseUnitRate = guestItem?.pricePerNight ?? firstUnit.totalAmount;
            const stayTotal = validDates
              ? Number(firstUnit.quote?.accommodation ?? unitStayAccommodation(baseUnitRate))
              : Math.round(baseUnitRate);
            const avgNightlyPrice = validDates
              ? Math.round(stayTotal / Math.max(1, stayDates.length))
              : Math.round(baseUnitRate);
            const weekendNightlyPrice = Math.round(
              baseUnitRate * (1 + normalizedWeekendPremium / 100),
            );

            return {
              id: firstUnit.unitId,
              availableUnitIds,
              selectionKey: `${firstUnit.unitId}:${index}`,
              name: firstUnit.unitName,
              images: guestItem?.images?.length
                ? guestItem.images
                : !catalogueLoading && fallbackImage
                  ? [fallbackImage]
                  : (guestItem?.images ?? (fallbackImage ? [fallbackImage] : [])),
              basePrice: Math.round(baseUnitRate),
              weekendPrice: weekendNightlyPrice,
              price: avgNightlyPrice,
              stayTotal,
              capacity: guestItem?.maxGuests ?? guests,
              terms: `${firstUnit.cancellationPolicy.name} cancellation`,
              available: true,
              quantity: dynamicQty,
              bedrooms: guestItem?.bedrooms,
              bathrooms: guestItem?.bathrooms,
            };
          })
          .sort(
            (left, right) =>
              Number(guestVisibleUnits.find((unit) => unit.name === right.name)?.bedrooms ?? 0) -
                Number(guestVisibleUnits.find((unit) => unit.name === left.name)?.bedrooms ?? 0) ||
              left.name.localeCompare(right.name),
          );
      })()
    : matching.map((unit, index) => {
        const catalogueQuantity = availableQuantity(
          catalogue.find((item) => item.name === unit.name)?.quantity,
        );
        const submittedQuantity = availableQuantity("quantity" in unit ? unit.quantity : undefined);
        const stayTotal = validDates
          ? unitStayAccommodation(unit.pricePerNight)
          : Math.round(unit.pricePerNight);
        const avgNightlyPrice = validDates
          ? Math.round(stayTotal / Math.max(1, stayDates.length))
          : Math.round(unit.pricePerNight);
        const weekendNightlyPrice = Math.round(
          unit.pricePerNight * (1 + normalizedWeekendPremium / 100),
        );
        return {
          id: unit.name,
          availableUnitIds: [] as string[],
          selectionKey: `${unit.name}:${index}`,
          name: unit.name,
          images: unit.images?.length ? unit.images : fallbackImage ? [fallbackImage] : [],
          basePrice: Math.round(unit.pricePerNight),
          weekendPrice: weekendNightlyPrice,
          price: avgNightlyPrice,
          stayTotal,
          capacity: unit.maxGuests,
          bedrooms: unit.bedrooms,
          bathrooms: unit.bathrooms,
          terms: "Check availability for cancellation terms",
          available: false,
          quantity: Math.max(1, catalogueQuantity, submittedQuantity),
        };
      });

  const [page, setPage] = useState(1);
  const pageSize = 5;

  useEffect(() => {
    setPage(1);
  }, [propertyId, checkIn, checkOut, guests]);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const paginatedRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const selectedPreviewRows = rows.filter(
    (unit) => (selectedQuantities[unit.selectionKey] ?? 0) > 0,
  );
  const selectedPreviewCount = selectedPreviewRows.reduce(
    (total, unit) => total + (selectedQuantities[unit.selectionKey] ?? 0),
    0,
  );
  const selectedLiveUnit =
    selectedPreviewRows.length === 1 && selectedPreviewCount === 1 && showLiveRows
      ? units?.find((unit) => unit.unitId === selectedPreviewRows[0].id)
      : undefined;
  const selectedPreviewCapacity = selectedPreviewRows.reduce(
    (total, unit) => total + unit.capacity * (selectedQuantities[unit.selectionKey] ?? 0),
    0,
  );
  const previewNights = validDates ? stayNights(checkIn, checkOut) : 1;
  const selectedPreviewTotal = selectedPreviewRows.reduce(
    (total, unit) =>
      total +
      (validDates ? unit.stayTotal : unit.price) * (selectedQuantities[unit.selectionKey] ?? 0),
    0,
  );
  const selectedPreviewCanAccommodate = selectedPreviewCapacity >= guests;
  const canReserve = Boolean(
    validDates &&
    guests > 0 &&
    selectedPreviewRows.length > 0 &&
    selectedPreviewCanAccommodate &&
    !(busy && !showLiveRows),
  );
  const reserveDisabledReason =
    busy && !showLiveRows
      ? "Confirming live availability for your stay dates..."
      : !validDates
        ? "Select valid check-in and check-out dates to continue"
        : guests <= 0
          ? "Select at least 1 guest to continue"
          : selectedPreviewRows.length === 0
            ? "Select at least one unit/cottage to continue"
            : !selectedPreviewCanAccommodate
              ? `Select capacity for ${guests - selectedPreviewCapacity} more ${guests - selectedPreviewCapacity === 1 ? "guest" : "guests"}`
              : "";

  function checkoutUrl(unit: AvailableUnit, pricePerNight = priceForAvailableUnit(unit)) {
    const matchedCatalogue = catalogue.find((item) => item.name === unit.unitName);
    const effectiveUnitId =
      unit.unitId && unit.unitId !== "undefined" && unit.unitId !== "null"
        ? unit.unitId
        : matchedCatalogue?.id
          ? matchedCatalogue.id
          : (matchedCatalogue as { unitId?: string })?.unitId || "";
    const effectiveUnitTypeId =
      unit.unitTypeId && unit.unitTypeId !== "undefined" && unit.unitTypeId !== "null"
        ? unit.unitTypeId
        : (matchedCatalogue as { unitTypeId?: string })?.unitTypeId || effectiveUnitId;
    const selection = [
      {
        name: unit.unitName,
        quantity: 1,
        ...(effectiveUnitId ? { unitId: effectiveUnitId } : {}),
        ...(effectiveUnitTypeId ? { unitTypeId: effectiveUnitTypeId } : {}),
        pricePerNight,
        maxGuests:
          guestVisibleUnits.find((candidate) => candidate.name === unit.unitName)?.maxGuests ??
          guests,
      },
    ];
    const queryParams: Record<string, string> = {
      checkout: "1",
      checkIn,
      checkOut,
      guests: String(guests),
      adults: String(adults),
      children: String(children),
      infants: String(infants),
      propertyTitle,
      unitName: unit.unitName,
      unitPrice: String(pricePerNight),
      bookingMode: "instant",
      unitSelections: JSON.stringify(selection),
      selectedUnits: JSON.stringify(selection),
    };
    if (effectiveUnitId && effectiveUnitId !== "undefined") {
      queryParams.unitId = effectiveUnitId;
    }
    if (effectiveUnitTypeId && effectiveUnitTypeId !== "undefined") {
      queryParams.unitTypeId = effectiveUnitTypeId;
    }
    return `/properties/${propertyId}?${new URLSearchParams(queryParams)}${addOnsQueryParam}`;
  }

  function priceForAvailableUnit(unit: AvailableUnit) {
    if (unit.quote?.accommodation !== undefined && validDates) {
      return Math.round(unit.quote.accommodation / Math.max(1, previewNights));
    }
    const preview = guestVisibleUnits.find((candidate) => candidate.name === unit.unitName);
    const base = preview?.pricePerNight ?? unit.totalAmount;
    return validDates
      ? Math.round(unitStayAccommodation(base) / Math.max(1, previewNights))
      : Math.round(base);
  }

  const returnTo = `/properties/${propertyId}?${new URLSearchParams({
    checkIn,
    checkOut,
    guests: String(guests),
    adults: String(adults),
    children: String(children),
    infants: String(infants),
    ...(selectedLiveUnit ? { reserveUnit: selectedLiveUnit.unitId } : {}),
  })}#availability`;

  const combinedCheckoutUrl = () => {
    const isValid = (id: unknown): id is string =>
      typeof id === "string" &&
      id !== "undefined" &&
      id !== "null" &&
      id.trim().length > 0 &&
      !id.includes(" ");

    const selection = selectedPreviewRows.flatMap((unit) => {
      const quantity = selectedQuantities[unit.selectionKey] ?? 0;
      const liveUnit = units?.find(
        (candidate) =>
          (candidate.unitId && candidate.unitId === unit.id) || candidate.unitName === unit.name,
      );
      const matchedCatalogue = catalogue.find((candidate) => candidate.name === unit.name);
      const effectiveUnitId = isValid(liveUnit?.unitId)
        ? liveUnit.unitId
        : isValid(matchedCatalogue?.id)
          ? matchedCatalogue.id
          : isValid((matchedCatalogue as { unitId?: string })?.unitId)
            ? (matchedCatalogue as { unitId?: string })?.unitId
            : isValid(unit.id) && unit.id !== unit.name
              ? unit.id
              : undefined;
      const effectiveUnitTypeId = isValid(liveUnit?.unitTypeId)
        ? liveUnit.unitTypeId
        : isValid((matchedCatalogue as { unitTypeId?: string })?.unitTypeId)
          ? (matchedCatalogue as { unitTypeId?: string })?.unitTypeId
          : effectiveUnitId;
      return Array.from({ length: quantity }, (_, qIndex) => {
        const specificUnitId = unit.availableUnitIds?.[qIndex] || effectiveUnitId;
        return {
          name: unit.name,
          quantity: 1,
          ...(specificUnitId ? { unitId: specificUnitId } : {}),
          ...(effectiveUnitTypeId ? { unitTypeId: effectiveUnitTypeId } : {}),
          pricePerNight: unit.price,
          maxGuests: unit.capacity,
        };
      });
    });
    const firstWithId = selection.find((s) => s.unitId);
    const queryParams: Record<string, string> = {
      checkout: "1",
      checkIn,
      checkOut,
      guests: String(guests),
      adults: String(adults),
      children: String(children),
      infants: String(infants),
      propertyTitle,
      bookingMode: "instant",
      unitSelections: JSON.stringify(selection),
      selectedUnits: JSON.stringify(selection),
    };
    if (firstWithId?.unitId) {
      queryParams.unitId = firstWithId.unitId;
      if (firstWithId.unitTypeId) queryParams.unitTypeId = firstWithId.unitTypeId;
    }
    return `/properties/${propertyId}?${new URLSearchParams(queryParams)}${addOnsQueryParam}`;
  };

  useEffect(() => {
    if (!reserveMessage) return;

    const dismissReserveMessage = () => setReserveMessage("");
    document.addEventListener("pointerdown", dismissReserveMessage, true);
    return () => document.removeEventListener("pointerdown", dismissReserveMessage, true);
  }, [reserveMessage]);

  async function requestReservation() {
    if (!validDates) {
      setReserveMessage("please select check-in and check-out dates to see the availability");
      if (onChangeDates) {
        onChangeDates();
      } else {
        (
          document.getElementById("stay-search-bar") || document.getElementById("stay-search")
        )?.scrollIntoView({ behavior: "smooth" });
      }
      return;
    }
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(returnTo)}`);
      return;
    }
    if (reserveChecking) return;
    if (busy) {
      setReserveChecking(true);
      setReserveMessage("Checking live availability for your stay...");
      try {
        await activeRequestPromiseRef.current;
      } catch {
        // Handled in effect
      } finally {
        setReserveChecking(false);
      }
    }
    if (!bookingEnabled) {
      setReserveMessage("Reservations are not open for this property yet.");
      return;
    }
    setReserveChecking(true);
    setReserveMessage("");
    try {
      if (selectedLiveUnit) {
        navigate(checkoutUrl(selectedLiveUnit));
        return;
      }
      if (selectedPreviewRows.length && selectedPreviewCanAccommodate) {
        navigate(combinedCheckoutUrl());
        return;
      }
      setReserveMessage(error || "Select an available unit from the search results to continue.");
    } finally {
      setReserveChecking(false);
    }
  }

  type DisplayUnitRow = (typeof rows)[number];

  function openUnitModal(unit: DisplayUnitRow) {
    const matches = catalogue.filter((item) => item.name === unit.name);
    const saved =
      catalogue.find((item) => item.id === unit.id) ??
      (!unit.available && matches.length === 1 ? matches[0] : undefined);
    setDetail(
      saved ??
        projectUnitDetails({
          name: unit.name,
          bedrooms: unit.bedrooms,
          bathrooms: unit.bathrooms,
        }),
    );
  }

  function updateUnitQty(unit: DisplayUnitRow, nextQty: number) {
    const clamped = Math.max(0, Math.min(unit.quantity, nextQty));
    setSelectedQuantities((current) => {
      if (showLiveRows) {
        return clamped > 0 ? { [unit.selectionKey]: clamped } : {};
      }
      const next = { ...current };
      if (clamped > 0) next[unit.selectionKey] = clamped;
      else delete next[unit.selectionKey];
      return next;
    });
  }

  const totalUnitsAvailable = rows.reduce((sum, r) => sum + r.quantity, 0);
  const hasSelectedUnits = Boolean(
    (selectedLiveUnit && selectedPreviewRows.length <= 1) || selectedPreviewRows.length > 0,
  );

  return (
    <section id="availability" aria-label="Available units" className="scroll-mt-24 bg-white">
      {reserveMessage && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed left-1/2 top-24 z-50 flex w-[min(90vw,32rem)] -translate-x-1/2 items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800 shadow-2xl backdrop-blur-xs"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />
          <span className="flex-1">{reserveMessage}</span>
          <button
            type="button"
            onClick={() => setReserveMessage("")}
            className="rounded-lg p-1 text-red-600 transition hover:bg-red-100 outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          >
            <span className="sr-only">Dismiss</span>✕
          </button>
        </div>
      )}

      {detail && <UnitDetailsModal details={detail} onClose={() => setDetail(null)} />}

      {detailsUnavailable && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-800">
          <Info className="h-4 w-4 shrink-0 text-amber-600" />
          <p>Full unit photos and details are temporarily unavailable.</p>
        </div>
      )}

      {/* Control bar / date confirmation */}
      {isNativePlatform() ? (
        (!validDates || (bookingEnabled && !user)) && (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-slate-700">
            <Info className="h-4 w-4 shrink-0 text-amber-600" />
            <p className="leading-snug">
              {!validDates &&
                (dateError || "Pick dates above to check live unit prices & availability").replace(
                  /[.,]\s*$/,
                  "",
                )}
              {!validDates && (bookingEnabled && !user ? " · " : "")}
              {bookingEnabled && !user && (
                <Link
                  className="font-bold text-[#1b2e4b] underline"
                  to={`/login?redirect=${encodeURIComponent(returnTo)}`}
                >
                  Sign in for live rates
                </Link>
              )}
            </p>
          </div>
        )
      ) : (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3 sm:p-3.5 text-xs">
          {!validDates || (bookingEnabled && !user) ? (
            <div className="flex items-center gap-2 text-slate-700">
              <Info className="h-4 w-4 shrink-0 text-slate-500" />
              <p className="leading-5">
                {!validDates &&
                  (dateError || "Choose dates to check availability and the total price").replace(
                    /[.,]\s*$/,
                    "",
                  )}
                {!validDates && (bookingEnabled && !user ? ", " : ".")}
                {bookingEnabled && !user && (
                  <Link
                    className="font-bold text-[#1b2e4b] underline underline-offset-2 hover:text-[#243d64]"
                    to={`/login?redirect=${encodeURIComponent(returnTo)}`}
                  >
                    Sign in to check live availability
                  </Link>
                )}
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 font-medium text-slate-700">
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100/70 border border-emerald-300/60 px-2.5 py-1 text-xs font-bold text-emerald-900">
                <Check className="h-3.5 w-3.5 text-emerald-700" />
                <span>
                  {formatStayDate(checkIn)} - {formatStayDate(checkOut)}
                </span>
                <span className="font-normal text-emerald-700">
                  ({stayNights(checkIn, checkOut)}{" "}
                  {stayNights(checkIn, checkOut) === 1 ? "night" : "nights"})
                </span>
              </div>
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 px-2.5 py-1 text-xs font-semibold text-slate-800">
                <Users className="h-3.5 w-3.5 text-slate-600" />
                <span>{occupancyLabel || `${guests} guests`}</span>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (onChangeDates) {
                onChangeDates();
              } else {
                setSelectedQuantities({});
                setReserveMessage("");
                onResetSearch?.();
              }
            }}
            className="w-full sm:w-auto sm:ml-auto justify-center inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            <Calendar className="h-3.5 w-3.5 text-slate-500" />
            <span>Change dates & guests</span>
          </button>
        </div>
      )}

      {!bookingEnabled && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          <Info className="h-4 w-4 shrink-0 text-slate-400" />
          <p>
            Online reservations for these units are not open yet. Date availability has not been
            confirmed.
          </p>
        </div>
      )}

      {busy && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-800"
        >
          <span className="h-3.5 w-3.5 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
          <span>
            {selectedPreviewRows.length
              ? "Live availability is checking in the background..."
              : "Checking units for your stay..."}
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            className="font-bold underline hover:text-red-900 outline-none focus-visible:ring-2 focus-visible:ring-red-600 rounded"
            onClick={() => setRevision((value) => value + 1)}
          >
            Try again
          </button>
        </div>
      )}

      {showLiveRows && !busy && !error && units?.length === 0 && (
        <div
          role="status"
          className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500"
        >
          No units are available for these dates and guests.
        </div>
      )}

      <h2 className="sr-only">
        {showLiveRows ? "Available units for your stay" : "Explore units"}
      </h2>

      {/* Main Units Table & Sticky Summary Layout */}
      {isNativePlatform() ? (
        <div className="space-y-3">
          {busy && units === null && liveRows && rows.length === 0
            ? [1, 2].map((idx) => (
                <div
                  key={`native-skel-${idx}`}
                  className="animate-pulse rounded-2xl border border-slate-200 bg-white p-3"
                >
                  <div className="flex gap-3">
                    <div className="h-20 w-20 shrink-0 rounded-xl bg-slate-200" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-36 rounded bg-slate-200" />
                      <div className="h-3 w-24 rounded bg-slate-100" />
                    </div>
                  </div>
                </div>
              ))
            : paginatedRows.map((unit, idx) => {
                const qty = selectedQuantities[unit.selectionKey] ?? 0;
                const isSelected = qty > 0;
                const unitPolicy = formatUnitPolicy(cancellationPolicy, unit.terms);

                return (
                  <article
                    key={unit.selectionKey}
                    className={`overflow-hidden rounded-2xl border transition ${
                      isSelected
                        ? "border-[#1b2e4b] bg-blue-50/30 shadow-xs"
                        : "border-slate-200/90 bg-white"
                    }`}
                  >
                    <div className="flex gap-3 p-3">
                      <button
                        type="button"
                        aria-label={`View details for ${unit.name}`}
                        onClick={() => openUnitModal(unit)}
                        className="group/img relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100"
                      >
                        <UnitThumbnail
                          src={unit.images[0]}
                          alt={`${unit.name} thumbnail`}
                          priority={idx < 2}
                          placeholderText="Photo"
                        />
                        <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                          Info
                        </span>
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openUnitModal(unit)}
                            className="line-clamp-1 text-left text-sm font-extrabold text-slate-900"
                          >
                            {unit.name}
                          </button>
                          {unit.quantity > 0 && unit.quantity <= 2 ? (
                            <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              {unit.quantity} left
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-medium text-slate-500">
                          {unit.bedrooms !== undefined ? <span>{unit.bedrooms} bed</span> : null}
                          {unit.bathrooms !== undefined ? (
                            <span>· {unit.bathrooms} bath</span>
                          ) : null}
                          <span>· Sleeps {unit.capacity}</span>
                        </div>

                        <div className="mt-1.5 flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                              unitPolicy.tone === "emerald" ? "text-emerald-700" : "text-slate-600"
                            }`}
                          >
                            <ShieldCheck className="h-3 w-3 shrink-0" />
                            {unitPolicy.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => openUnitModal(unit)}
                            className="ml-auto text-[11px] font-bold text-[#1b2e4b] underline"
                          >
                            Details
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Sleek Compact Price + One-Tap Stepper Row */}
                    <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-3 py-2.5">
                      <div>
                        <div className="flex flex-wrap items-baseline gap-1">
                          <span className="text-base font-extrabold text-[var(--color-navy)]">
                            {formatINR(unit.price)}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {isMixedWeekdayWeekend ? "avg / night" : "/ night"}
                          </span>
                          {hasWeekendRateApplied ? (
                            <span className="rounded-full bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">
                              Weekend +{normalizedWeekendPremium}%
                            </span>
                          ) : null}
                        </div>
                        <p className="text-[10px] text-slate-500">
                          {validDates
                            ? `${formatINR(unit.stayTotal)} for ${previewNights} ${previewNights === 1 ? "night" : "nights"} · Excl. GST`
                            : normalizedWeekendPremium > 0
                              ? `Weekday rate · Sat–Sun +${normalizedWeekendPremium}%`
                              : `${unit.quantity} ${unit.quantity === 1 ? "unit" : "units"} available`}
                        </p>
                      </div>

                      {qty === 0 ? (
                        <button
                          type="button"
                          disabled={(busy && !showLiveRows) || unit.quantity < 1}
                          onClick={() => updateUnitQty(unit, 1)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#1b2e4b] px-4 text-xs font-bold text-white shadow-xs transition active:scale-95 disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Select</span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-2 rounded-xl border border-[#1b2e4b]/20 bg-white px-1.5 py-1 shadow-2xs">
                          <button
                            type="button"
                            aria-label={`Decrease ${unit.name}`}
                            onClick={() => updateUnitQty(unit, qty - 1)}
                            className="grid h-7 w-7 place-items-center rounded-lg bg-slate-100 text-slate-800 active:bg-slate-200"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[20px] text-center text-xs font-extrabold text-[#1b2e4b]">
                            {qty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase ${unit.name}`}
                            disabled={qty >= unit.quantity}
                            onClick={() => updateUnitQty(unit, qty + 1)}
                            className="grid h-7 w-7 place-items-center rounded-lg bg-[#1b2e4b] text-white active:opacity-90 disabled:opacity-35"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}

          {totalPages > 1 && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <ReusablePagination
                currentPage={currentPage}
                pageSize={pageSize}
                totalRecords={rows.length}
                onPageChange={(p) => setPage(p)}
                showPageSizeSelector={false}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* Left Column: Clean Aligned Unit Comparison Cards */}
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-4 py-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Unit Comparison ({totalUnitsAvailable}{" "}
                {totalUnitsAvailable === 1 ? "unit" : "units"} available)
              </h3>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                {stayCheckIn !== "Not specified" || stayCheckOut !== "Not specified" ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      Check-in {stayCheckIn} · Check-out {stayCheckOut}
                    </span>
                  </span>
                ) : (
                  <span>Compare specs, policy & nightly rates</span>
                )}
              </div>
            </div>

            <div className="space-y-4">
              {busy && units === null && liveRows && rows.length === 0
                ? [1, 2].map((idx) => (
                    <div
                      key={`skeleton-${idx}`}
                      className="animate-pulse rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
                    >
                      <div className="flex flex-col md:flex-row gap-4 sm:gap-5">
                        <div className="flex flex-1 flex-col sm:flex-row gap-4">
                          <div className="h-40 sm:h-32 w-full sm:w-44 shrink-0 rounded-xl bg-slate-200" />
                          <div className="flex-1 space-y-3 py-1">
                            <div className="h-5 w-44 rounded bg-slate-200" />
                            <div className="flex gap-2">
                              <div className="h-6 w-24 rounded-lg bg-slate-100" />
                              <div className="h-6 w-24 rounded-lg bg-slate-100" />
                              <div className="h-6 w-28 rounded-lg bg-slate-100" />
                            </div>
                            <div className="h-4 w-48 rounded bg-slate-100" />
                          </div>
                        </div>
                        <div className="w-full md:w-[205px] shrink-0 space-y-3 md:border-l md:border-slate-100 md:pl-5">
                          <div className="h-7 w-28 rounded bg-slate-200 md:ml-auto" />
                          <div className="h-10 w-32 rounded-xl bg-slate-200 md:ml-auto" />
                        </div>
                      </div>
                    </div>
                  ))
                : paginatedRows.map((unit, idx) => {
                    const qty = selectedQuantities[unit.selectionKey] ?? 0;
                    const isSelected = qty > 0;
                    const unitPolicy = formatUnitPolicy(cancellationPolicy, unit.terms);

                    return (
                      <article
                        key={unit.selectionKey}
                        className={`rounded-2xl border p-4 sm:p-5 transition-all duration-150 ${
                          isSelected
                            ? "border-[#1b2e4b] bg-[#1b2e4b]/[0.025] ring-1 ring-[#1b2e4b] shadow-sm"
                            : "border-slate-200/90 bg-white hover:border-slate-300 shadow-2xs"
                        }`}
                      >
                        <div className="flex flex-col md:flex-row md:items-stretch gap-4 sm:gap-5">
                          {/* Left Media + Details Zone */}
                          <div className="flex flex-1 min-w-0 flex-col sm:flex-row gap-4">
                            <button
                              type="button"
                              aria-label={`View details for ${unit.name}`}
                              onClick={() => openUnitModal(unit)}
                              className="group/img relative h-44 sm:h-32 w-full sm:w-44 shrink-0 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100 outline-none transition focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                            >
                              <UnitThumbnail
                                src={unit.images[0]}
                                alt={`${unit.name} thumbnail`}
                                priority={idx < 2}
                                placeholderText="Unit photo"
                              />
                              <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                                <Eye className="h-3 w-3" />
                                <span>Photos</span>
                              </span>
                            </button>

                            <div className="min-w-0 flex-1 flex flex-col justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => openUnitModal(unit)}
                                      className="text-left text-lg font-bold tracking-tight text-slate-900 transition hover:text-[#1b2e4b] outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded"
                                    >
                                      {unit.name}
                                    </button>
                                  </h3>
                                  {unit.quantity > 0 && unit.quantity <= 2 && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200/80 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                                      <span className="h-1.5 w-1.5 rounded-full bg-rose-600 animate-pulse" />
                                      <span>Only {unit.quantity} left</span>
                                    </span>
                                  )}
                                </div>

                                {/* Clean Single-Row Spec Pills */}
                                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                  {unit.bedrooms !== undefined && (
                                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                                      <Bed className="h-3.5 w-3.5 text-slate-500" />
                                      <span>
                                        {unit.bedrooms}{" "}
                                        {unit.bedrooms === 1 ? "Bedroom" : "Bedrooms"}
                                      </span>
                                    </span>
                                  )}
                                  {unit.bathrooms !== undefined && (
                                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                                      <Bath className="h-3.5 w-3.5 text-slate-500" />
                                      <span>
                                        {unit.bathrooms}{" "}
                                        {unit.bathrooms === 1 ? "Bathroom" : "Bathrooms"}
                                      </span>
                                    </span>
                                  )}
                                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                                    <Users className="h-3.5 w-3.5 text-slate-500" />
                                    <span>
                                      Sleeps up to {unit.capacity}{" "}
                                      {unit.capacity === 1 ? "guest" : "guests"}
                                    </span>
                                  </span>
                                </div>
                              </div>

                              {/* Honest Policy + Non-Wrapping Details Link */}
                              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-slate-100 pt-2.5">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${
                                    unitPolicy.tone === "emerald"
                                      ? "border-emerald-200/70 bg-emerald-50/90 text-emerald-800"
                                      : "border-slate-200/80 bg-slate-50 text-slate-700"
                                  }`}
                                >
                                  <ShieldCheck
                                    className={`h-3.5 w-3.5 shrink-0 ${
                                      unitPolicy.tone === "emerald"
                                        ? "text-emerald-600"
                                        : "text-slate-500"
                                    }`}
                                  />
                                  <span>{unitPolicy.label}</span>
                                </span>

                                <button
                                  type="button"
                                  onClick={() => openUnitModal(unit)}
                                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-bold text-[#1b2e4b] hover:underline shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded"
                                >
                                  <span>View room details</span>
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Right Price & Quantity Action Panel */}
                          <div className="flex w-full md:w-[205px] shrink-0 flex-row md:flex-col items-center md:items-end justify-between gap-3 border-t border-slate-100 pt-3.5 md:border-t-0 md:border-l md:border-slate-100 md:pt-0 md:pl-5">
                            <div className="text-left md:text-right">
                              <div className="flex items-baseline md:justify-end gap-1">
                                <span className="text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                                  {formatINR(unit.price)}
                                </span>
                                <span className="text-xs font-medium text-slate-500">
                                  {isMixedWeekdayWeekend ? "avg / night" : "/ night"}
                                </span>
                              </div>
                              {hasWeekendRateApplied ? (
                                <div className="mt-1 flex flex-col md:items-end gap-0.5">
                                  <span className="inline-flex w-fit items-center rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                    {isMixedWeekdayWeekend
                                      ? `Incl. ${weekendNightsCount} weekend ${weekendNightsCount === 1 ? "night" : "nights"} (+${normalizedWeekendPremium}%)`
                                      : `Weekend rate (+${normalizedWeekendPremium}% Sat–Sun)`}
                                  </span>
                                  <span className="text-[10px] text-slate-500 tabular-nums">
                                    {isMixedWeekdayWeekend
                                      ? `${weekdayNightsCount} weekday × ${formatINR(unit.basePrice)} + ${weekendNightsCount} weekend × ${formatINR(unit.weekendPrice)}`
                                      : `Weekday rate ${formatINR(unit.basePrice)}/night`}
                                  </span>
                                </div>
                              ) : !validDates && normalizedWeekendPremium > 0 ? (
                                <p className="mt-0.5 text-[10px] font-medium text-amber-700">
                                  Weekday rate · Sat–Sun +{normalizedWeekendPremium}%
                                </p>
                              ) : null}
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {validDates
                                  ? `${formatINR(unit.stayTotal)} for ${previewNights} ${previewNights === 1 ? "night" : "nights"} · Excl. GST`
                                  : "GST & taxes calculated at checkout"}
                              </p>
                            </div>

                            <div className="flex flex-col items-end gap-1.5">
                              <div
                                className={`inline-flex items-center gap-1 rounded-xl border p-1 transition ${
                                  isSelected
                                    ? "border-[#1b2e4b] bg-[#1b2e4b]/5"
                                    : "border-slate-200 bg-slate-50/80"
                                }`}
                              >
                                <button
                                  type="button"
                                  aria-label={`Decrease ${unit.name}`}
                                  disabled={qty <= 0 || (busy && !showLiveRows)}
                                  onClick={() => updateUnitQty(unit, qty - 1)}
                                  className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200/80 bg-white text-slate-700 shadow-2xs transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>

                                <select
                                  aria-label={`Quantity of ${unit.name}`}
                                  value={qty}
                                  disabled={busy && !showLiveRows}
                                  onChange={(event) =>
                                    updateUnitQty(unit, Number(event.target.value))
                                  }
                                  className={`h-8 min-w-[3.25rem] bg-transparent px-1.5 text-center text-sm font-bold text-slate-900 outline-none ${
                                    busy && !showLiveRows
                                      ? "cursor-not-allowed opacity-50"
                                      : "cursor-pointer"
                                  }`}
                                >
                                  <option value={0}>0</option>
                                  {Array.from(
                                    { length: Math.max(0, unit.quantity) },
                                    (_, index) => {
                                      const count = index + 1;
                                      const perSelectionPrice = validDates
                                        ? unit.stayTotal
                                        : unit.price;
                                      const priceText = perSelectionPrice
                                        ? ` (${formatINR(perSelectionPrice * count)})`
                                        : "";
                                      return (
                                        <option key={count} value={count}>
                                          {count}
                                          {priceText}
                                        </option>
                                      );
                                    },
                                  )}
                                </select>

                                <button
                                  type="button"
                                  aria-label={`Increase ${unit.name}`}
                                  disabled={qty >= unit.quantity || (busy && !showLiveRows)}
                                  onClick={() => updateUnitQty(unit, qty + 1)}
                                  className="grid h-8 w-8 place-items-center rounded-lg bg-[#1b2e4b] text-white shadow-2xs transition hover:bg-[#243d64] disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              <div className="flex items-center gap-2 text-[11px]">
                                {busy && !showLiveRows ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-blue-600">
                                    <span className="h-2 w-2 rounded-full border border-blue-600 border-t-transparent animate-spin" />
                                    <span>verifying...</span>
                                  </span>
                                ) : (
                                  <>
                                    <span className="text-slate-500">of {unit.quantity}</span>
                                    {isSelected && (
                                      <span className="inline-flex items-center gap-0.5 rounded-md bg-[#1b2e4b] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                        <Check className="h-2.5 w-2.5" />
                                        <span>{qty} selected</span>
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <ReusablePagination
                  currentPage={currentPage}
                  pageSize={pageSize}
                  totalRecords={rows.length}
                  onPageChange={(p) => setPage(p)}
                  showPageSizeSelector={false}
                />
              </div>
            )}
          </div>

          {/* Right Column: Sticky Reservation Summary */}
          <aside
            aria-label="Reservation summary"
            className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-lg shadow-slate-900/5 lg:sticky lg:top-24"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-lg font-bold text-slate-900">Your selection</h3>
                {selectedPreviewRows.length > 0 && (
                  <span className="rounded-full bg-[#1b2e4b]/10 px-2.5 py-0.5 text-xs font-bold text-[#1b2e4b]">
                    {selectedPreviewCount} {selectedPreviewCount === 1 ? "unit" : "units"}
                  </span>
                )}
              </div>

              {validDates && (
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Check-in
                    </span>
                    <span className="mt-0.5 block font-semibold text-slate-800">
                      {formatStayDate(checkIn)}
                    </span>
                  </div>
                  <div className="border-l border-slate-200/70 pl-3">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Check-out
                    </span>
                    <span className="mt-0.5 block font-semibold text-slate-800">
                      {formatStayDate(checkOut)}
                    </span>
                  </div>
                  <div className="col-span-2 flex items-center justify-between border-t border-slate-200/70 pt-2 text-[11px] text-slate-600">
                    <span>
                      {previewNights} {previewNights === 1 ? "night" : "nights"}
                    </span>
                    <span className="font-semibold text-slate-800">
                      {occupancyLabel || `${guests} ${guests === 1 ? "guest" : "guests"}`}
                    </span>
                  </div>
                </div>
              )}

              {selectedLiveUnit && selectedPreviewRows.length <= 1 ? (
                <>
                  {(() => {
                    const q = selectedLiveUnit.quote;
                    const liveTaxes = Math.max(0, Number(q?.taxes ?? 0));
                    const liveCleaningFee = Math.max(0, Number(q?.cleaningFee ?? 0));
                    const liveExtraGuestFee = Math.max(0, Number(q?.extraGuestFee ?? 0));
                    const liveAccommodation =
                      q?.accommodation !== undefined
                        ? Math.max(0, Number(q.accommodation))
                        : Math.max(
                            0,
                            selectedLiveUnit.totalAmount -
                              liveTaxes -
                              liveCleaningFee -
                              liveExtraGuestFee,
                          );
                    const hasTaxes = liveTaxes > 0;
                    const liveSlab =
                      q?.taxPercent ??
                      resolveGstSlabPercent(
                        (liveAccommodation + liveExtraGuestFee) / Math.max(1, previewNights),
                      );
                    const gstLabel = `GST (${liveSlab}%)`;
                    return (
                      <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 space-y-2">
                        <p className="text-sm font-bold text-slate-900">
                          {selectedLiveUnit.unitName}
                        </p>
                        <div className="space-y-1 border-t border-slate-200/70 pt-2 text-xs text-slate-600">
                          <div className="flex items-center justify-between gap-2">
                            <span>
                              Stay ({previewNights} {previewNights === 1 ? "night" : "nights"})
                            </span>
                            <span className="font-semibold text-slate-800 tabular-nums">
                              {formatINR(liveAccommodation)}
                            </span>
                          </div>
                          {hasWeekendRateApplied && (
                            <p className="text-[11px] font-medium text-amber-700">
                              {isMixedWeekdayWeekend
                                ? `Includes ${weekdayNightsCount} weekday & ${weekendNightsCount} weekend (+${normalizedWeekendPremium}%)`
                                : `Weekend pricing applied (+${normalizedWeekendPremium}% Sat–Sun)`}
                            </p>
                          )}
                          {liveCleaningFee > 0 && (
                            <div className="flex items-center justify-between gap-2">
                              <span>Cleaning fee</span>
                              <span className="font-semibold text-slate-800 tabular-nums">
                                {formatINR(liveCleaningFee)}
                              </span>
                            </div>
                          )}
                          {liveExtraGuestFee > 0 && (
                            <div className="flex items-center justify-between gap-2">
                              <span>Extra guest charges</span>
                              <span className="font-semibold text-slate-800 tabular-nums">
                                {formatINR(liveExtraGuestFee)}
                              </span>
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-2">
                            <span>{gstLabel}</span>
                            <span className="font-semibold text-slate-800 tabular-nums">
                              {formatINR(liveTaxes)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-baseline justify-between gap-2 border-t border-slate-200/70 pt-2">
                          <span className="text-xs font-semibold text-slate-700">
                            {hasTaxes ? "Total (incl. GST)" : "Total price"}
                          </span>
                          <span className="text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                            {formatINR(selectedLiveUnit.totalAmount)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {hasTaxes
                            ? `Includes ${formatINR(liveTaxes)} GST · Review optional add-ons before payment.`
                            : "No GST added · Review optional add-ons before payment."}
                        </p>
                      </div>
                    );
                  })()}

                  <button
                    type="button"
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-6 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition hover:bg-[#243d64] outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:shadow-none disabled:text-slate-500 active:scale-98"
                    onClick={() => void requestReservation()}
                    disabled={!canReserve || (busy && !showLiveRows) || reserveChecking}
                    title={!canReserve ? reserveDisabledReason : undefined}
                    aria-label="Reserve this unit"
                  >
                    {reserveChecking || (busy && !showLiveRows) ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        <span>
                          {busy && !showLiveRows ? "Checking availability..." : "Processing..."}
                        </span>
                      </>
                    ) : (
                      <>
                        <span>I&apos;ll Reserve</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                  <p className="text-center text-[11px] text-slate-500">
                    You won&apos;t be charged yet.
                  </p>
                  {!canReserve && reserveDisabledReason && (
                    <p className="text-center text-[11px] font-medium text-amber-700">
                      {reserveDisabledReason}
                    </p>
                  )}
                </>
              ) : selectedPreviewRows.length ? (
                <>
                  {(() => {
                    const previewGstSummary = calculateSlabGstForUnits(
                      selectedPreviewRows.flatMap((unit) => {
                        const qty = selectedQuantities[unit.selectionKey] ?? 0;
                        if (qty <= 0) return [];
                        const unitTaxable = validDates ? unit.stayTotal : unit.price;
                        return Array.from({ length: qty }, () => ({
                          nightlyTariffPerUnit: unitTaxable / Math.max(1, previewNights),
                          taxableAmount: unitTaxable,
                        }));
                      }),
                    );
                    const previewGst = previewGstSummary.taxes;
                    const previewGrandTotal = selectedPreviewTotal + previewGst;
                    return (
                      <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs sm:text-sm">
                        {selectedPreviewRows.map((unit) => (
                          <div key={unit.selectionKey} className="flex justify-between gap-3">
                            <span className="font-medium text-slate-800">
                              {unit.name} × {selectedQuantities[unit.selectionKey]}
                            </span>
                            <span className="font-semibold text-slate-900 tabular-nums">
                              {formatINR(
                                (validDates ? unit.stayTotal : unit.price) *
                                  (selectedQuantities[unit.selectionKey] ?? 0),
                              )}
                            </span>
                          </div>
                        ))}
                        <div className="flex justify-between gap-3 border-t border-slate-200/70 pt-2 text-xs text-slate-600">
                          <span>Stay subtotal</span>
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {formatINR(selectedPreviewTotal)}
                          </span>
                        </div>
                        <div className="flex justify-between gap-3 text-xs text-slate-600">
                          <span>Estimated GST ({previewGstSummary.slabLabel})</span>
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {formatINR(previewGst)}
                          </span>
                        </div>
                        <div className="border-t border-slate-200/70 pt-2 flex items-baseline justify-between">
                          <span className="text-xs font-semibold text-slate-600">
                            Total (incl. est. GST) ({selectedPreviewCount}{" "}
                            {selectedPreviewCount === 1 ? "Cottage" : "Cottages"})
                          </span>
                          <span className="text-xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                            {formatINR(previewGrandTotal)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {`Includes estimated ${formatINR(previewGst)} GST (${previewGstSummary.slabLabel}) · Final amount shown at checkout.`}
                        </p>
                      </div>
                    );
                  })()}

                  <p className="text-xs font-medium text-slate-700">
                    Capacity {selectedPreviewCapacity} of {guests} guests · {selectedPreviewCount}{" "}
                    {selectedPreviewCount === 1 ? "cottage" : "cottages"}
                  </p>

                  {!selectedPreviewCanAccommodate && (
                    <p className="rounded-lg border border-amber-200/70 bg-amber-50 p-2.5 text-xs font-medium text-amber-800">
                      Select capacity for {guests - selectedPreviewCapacity} more{" "}
                      {guests - selectedPreviewCapacity === 1 ? "guest" : "guests"}.
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => void requestReservation()}
                    disabled={!canReserve || (busy && !showLiveRows) || reserveChecking}
                    title={!canReserve ? reserveDisabledReason : undefined}
                    aria-label="Reserve this unit"
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-6 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition hover:bg-[#243d64] outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:shadow-none disabled:text-slate-500 active:scale-98"
                  >
                    {reserveChecking || (busy && !showLiveRows) ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        <span>
                          {busy && !showLiveRows ? "Checking availability..." : "Processing..."}
                        </span>
                      </>
                    ) : (
                      <>
                        <span>I&apos;ll Reserve</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                  <p className="text-center text-[11px] text-slate-500">
                    You won&apos;t be charged yet.
                  </p>
                  {!canReserve && reserveDisabledReason && (
                    <p className="text-center text-[11px] font-medium text-amber-700">
                      {reserveDisabledReason}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-center">
                    <p className="text-xs font-medium leading-relaxed text-slate-600">
                      Choose 1 or more units from the comparison list to see your stay total and
                      continue.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!canReserve || busy || reserveChecking}
                    onClick={() => void requestReservation()}
                    title={!canReserve ? reserveDisabledReason : undefined}
                    aria-label="Reserve this unit"
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-6 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition hover:bg-[#243d64] outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:shadow-none disabled:text-slate-500 active:scale-98"
                  >
                    <span>
                      {busy || reserveChecking
                        ? "Checking availability..."
                        : "Select a unit to continue"}
                    </span>
                  </button>
                  {hasSelectedUnits && !canReserve && reserveDisabledReason && (
                    <p className="mt-1.5 text-center text-[11px] font-medium text-amber-700">
                      {reserveDisabledReason}
                    </p>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {(units?.length === 0 || (!bookingEnabled && matching.length === 0)) && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
          No units match this selection. Try different dates or fewer guests.
        </div>
      )}

      {/* Mobile Sticky "I'll Reserve" Bar when user selects unit(s) */}
      {(selectedLiveUnit || selectedPreviewRows.length > 0) &&
        (() => {
          const stickyPreviewGst = calculateSlabGstForUnits(
            selectedPreviewRows.flatMap((unit) => {
              const qty = selectedQuantities[unit.selectionKey] ?? 0;
              if (qty <= 0) return [];
              const unitTaxable = validDates ? unit.stayTotal : unit.price;
              return Array.from({ length: qty }, () => ({
                nightlyTariffPerUnit: unitTaxable / Math.max(1, previewNights),
                taxableAmount: unitTaxable,
              }));
            }),
          );
          return (
            <>
              <div className="h-24 lg:hidden" aria-hidden="true" />
              <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-slate-200/90 bg-white/95 px-4 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] shadow-[0_-10px_28px_rgba(15,23,42,0.12)] backdrop-blur-md lg:hidden">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-[var(--color-amber)]">
                    {selectedLiveUnit && selectedPreviewRows.length <= 1
                      ? selectedLiveUnit.unitName
                      : `${selectedPreviewCount} ${selectedPreviewCount === 1 ? "unit" : "units"} selected`}
                  </p>
                  <p className="text-lg font-extrabold leading-tight text-slate-900">
                    {formatINR(
                      selectedLiveUnit && selectedPreviewRows.length <= 1
                        ? selectedLiveUnit.totalAmount
                        : selectedPreviewTotal + stickyPreviewGst.taxes,
                    )}
                  </p>
                  {!canReserve && reserveDisabledReason ? (
                    <p className="truncate text-[11px] font-medium text-amber-700">
                      {reserveDisabledReason}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      {selectedLiveUnit && selectedPreviewRows.length <= 1
                        ? `Includes ${formatINR(selectedLiveUnit.quote?.taxes ?? 0)} GST`
                        : `Includes est. ${stickyPreviewGst.slabLabel} GST`}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void requestReservation()}
                  disabled={!canReserve || (busy && !showLiveRows) || reserveChecking}
                  aria-label="Reserve selected unit"
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-5 text-sm font-bold text-white shadow-md transition active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
                >
                  {reserveChecking || (busy && !showLiveRows) ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>Wait...</span>
                    </>
                  ) : (
                    <>
                      <span>I&apos;ll Reserve</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </>
          );
        })()}
    </section>
  );
}
