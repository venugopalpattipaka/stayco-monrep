import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/features/auth/AuthProvider";
import { individualCommand, type AvailableUnit } from "@/services/individualBookingService";
import { formatINR } from "@/utils/format";
import type { PropertyUnitPreview } from "@/types/property";
import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "@/lib/firebase";
import { projectUnitDetails, type UnitDetails } from "../../functions/src/domain/unitDetails";
import UnitDetailsModal from "./UnitDetailsModal";
import { unitsForGuests } from "@/utils/unitCapacity";
import { indiaDateRange, isWeekendIndia, stayNights } from "@/utils/indiaDate";
import { ReusablePagination } from "@/components/common/table";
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
  bookingEnabled: boolean;
  dateError?: string | null;
  occupancyLabel?: string;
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

const globalAvailabilityCache = new Map<string, { units: AvailableUnit[]; timestamp: number }>();

export function clearAvailabilityCacheForTesting() {
  globalAvailabilityCache.clear();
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
  serviceFeePercent = 8,
  bookingEnabled,
  dateError,
  occupancyLabel,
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

  useEffect(() => {
    let active = true;
    const loadCatalogue = () => {
      if (!firebaseFunctions) {
        setCatalogueLoading(false);
        return;
      }
      setCatalogueLoading(true);
      void httpsCallable<
        { action: string; propertyId: string },
        {
          units: (UnitDetails & {
            id: string;
            maxGuests: number;
            pricePerNight: number;
            quantity?: number;
          })[];
        }
      >(
        firebaseFunctions,
        "unitDetails",
      )({ action: "list", propertyId })
        .then((result) => {
          if (active) {
            setCatalogue(result.data.units);
            setDetailsUnavailable(false);
          }
        })
        .catch(() => {
          if (active) setDetailsUnavailable(true);
        })
        .finally(() => {
          if (active) setCatalogueLoading(false);
        });
    };
    setCatalogue([]);
    setDetailsUnavailable(false);
    setCatalogueLoading(true);
    loadCatalogue();
    const refresh = () => {
      if (document.visibilityState === "visible") loadCatalogue();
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
  const availabilityCacheRef = useRef<
    Map<string, { units: AvailableUnit[]; timestamp: number }>
  >(new Map());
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
    const prefersIncoming =
      (unit.images?.length ?? 0) > 0 && (existing.images?.length ?? 0) === 0;
    if (
      prefersIncoming ||
      availableQuantity(unit.quantity) > availableQuantity(existing.quantity)
    )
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
  const weekendSelected = Boolean(
    validDates && indiaDateRange(checkIn, checkOut).some(isWeekendIndia),
  );
  const weekendMultiplier = weekendSelected ? 1 + Math.max(0, weekendPremium) / 100 : 1;
  const displayPrice = (price: number) =>
    Math.round(price * weekendMultiplier * (1 + Math.max(0, serviceFeePercent) / 100));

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

            return {
              id: firstUnit.unitId,
              availableUnitIds,
              selectionKey: `${firstUnit.unitId}:${index}`,
              name: firstUnit.unitName,
              images: guestItem?.images ?? [],
              price: displayPrice(guestItem?.pricePerNight ?? firstUnit.totalAmount),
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
        return {
          id: unit.name,
          availableUnitIds: [] as string[],
          selectionKey: `${unit.name}:${index}`,
          name: unit.name,
          images:
            unit.images?.length || catalogueLoading
              ? unit.images ?? []
              : fallbackImage
                ? [fallbackImage]
                : [],
          price: displayPrice(unit.pricePerNight),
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
    (total, unit) => total + unit.price * (selectedQuantities[unit.selectionKey] ?? 0) * previewNights,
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
    return `/properties/${propertyId}?${new URLSearchParams(queryParams)}`;
  }

  function priceForAvailableUnit(unit: AvailableUnit) {
    const preview = guestVisibleUnits.find((candidate) => candidate.name === unit.unitName);
    return displayPrice(preview?.pricePerNight ?? unit.totalAmount);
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
          (candidate.unitId && candidate.unitId === unit.id) ||
          candidate.unitName === unit.name,
      );
      const matchedCatalogue = catalogue.find((candidate) => candidate.name === unit.name);
      const effectiveUnitId =
        isValid(liveUnit?.unitId)
          ? liveUnit.unitId
          : isValid(matchedCatalogue?.id)
            ? matchedCatalogue.id
            : isValid((matchedCatalogue as { unitId?: string })?.unitId)
              ? (matchedCatalogue as { unitId?: string })?.unitId
              : isValid(unit.id) && unit.id !== unit.name
                ? unit.id
                : undefined;
      const effectiveUnitTypeId =
        isValid(liveUnit?.unitTypeId)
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
    return `/properties/${propertyId}?${new URLSearchParams(queryParams)}`;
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
        (document.getElementById("stay-search-bar") || document.getElementById("stay-search"))?.scrollIntoView({ behavior: "smooth" });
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
            <span className="sr-only">Dismiss</span>
            ✕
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
              <span>{formatStayDate(checkIn)} - {formatStayDate(checkOut)}</span>
              <span className="font-normal text-emerald-700">
                ({stayNights(checkIn, checkOut)} {stayNights(checkIn, checkOut) === 1 ? "night" : "nights"})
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
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Left Column: Units Comparison Table */}
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Unit Comparison ({rows.reduce((sum, r) => sum + r.quantity, 0)}{" "}
              {rows.reduce((sum, r) => sum + r.quantity, 0) === 1 ? "unit" : "units"} available)
            </h3>
            <span className="text-xs text-slate-400">
              Compare rates, capacity & terms
            </span>
          </div>

          <div className="overflow-hidden rounded-2xl border-0 bg-transparent md:border md:border-slate-200 md:bg-white md:shadow-2xs">
            <table className="block w-full border-collapse text-left text-sm md:table">
              <caption className="sr-only">Compare unit details, prices and booking terms</caption>
              <colgroup className="hidden md:table-column-group">
                <col className="w-[38%]" />
                <col className="w-[20%]" />
                <col className="w-[26%]" />
                <col className="w-[16%]" />
              </colgroup>
              <thead className="hidden border-b border-slate-200 bg-slate-50/90 text-xs font-bold uppercase tracking-wider text-slate-700 md:table-header-group">
                <tr>
                  {["Unit type", "Nightly price", "Booking terms", "Select unit"].map((label, idx) => (
                    <th
                      key={label}
                      scope="col"
                      className={`p-3.5 align-middle ${idx === 3 ? "text-center" : "text-left"
                        }`}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="block divide-y-0 p-0 md:table-row-group md:divide-y md:divide-slate-200">
                {busy && units === null && liveRows && rows.length === 0 ? (
                  [1, 2].map((idx) => (
                    <tr
                      key={`skeleton-${idx}`}
                      className="block mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 md:mb-0 md:table-row md:rounded-none md:border-0 animate-pulse"
                    >
                      <th
                        scope="row"
                        className="block p-3.5 sm:p-4 align-top font-normal md:table-cell md:border-r md:border-slate-100"
                      >
                        <div className="flex flex-col sm:flex-row gap-3 sm:gap-3.5">
                          <div className="aspect-[16/9] w-full sm:aspect-auto sm:h-24 sm:w-32 rounded-xl bg-slate-200 shrink-0" />
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="h-5 w-40 rounded bg-slate-200" />
                            <div className="h-3 w-28 rounded bg-slate-100" />
                            <div className="h-3 w-20 rounded bg-slate-100" />
                          </div>
                        </div>
                      </th>
                      <td className="block border-t border-slate-100 p-3.5 sm:p-4 align-top md:table-cell md:border-t-0 md:border-r md:border-slate-100">
                        <div className="space-y-1.5">
                          <div className="h-6 w-24 rounded bg-slate-200" />
                          <div className="h-3 w-16 rounded bg-slate-100" />
                        </div>
                      </td>
                      <td className="block border-t border-slate-100 p-3.5 sm:p-4 align-top md:table-cell md:border-t-0 md:border-r md:border-slate-100">
                        <div className="space-y-2">
                          <div className="h-3.5 w-32 rounded bg-slate-200" />
                          <div className="h-3.5 w-24 rounded bg-slate-100" />
                        </div>
                      </td>
                      <td className="block border-t border-slate-100 bg-slate-50/50 p-3.5 sm:p-4 align-top md:table-cell md:border-t-0 md:bg-transparent">
                        <div className="h-10 w-20 rounded-xl bg-slate-200 mx-auto" />
                      </td>
                    </tr>
                  ))
                ) : (
                  paginatedRows.map((unit) => {
                  const qty = selectedQuantities[unit.selectionKey] ?? 0;
                  const isSelected = qty > 0;
                  const openUnitModal = () => {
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
                  };

                  return (
                    <tr
                      key={unit.selectionKey}
                      className={`block mb-4 overflow-hidden rounded-2xl border transition-colors duration-150 md:mb-0 md:table-row md:rounded-none md:border-0 ${isSelected
                          ? "border-[#1b2e4b] bg-blue-50/40 md:bg-blue-50/30 shadow-xs"
                          : "border-slate-200 bg-white hover:bg-slate-50/60 shadow-2xs md:shadow-none"
                        }`}
                    >
                      {/* Unit Type Column */}
                      <th
                        scope="row"
                        className="block p-3.5 sm:p-4 align-top font-normal md:table-cell md:border-r md:border-slate-100"
                      >
                        <div className="flex flex-col sm:flex-row gap-3 sm:gap-3.5">
                          {/* Unit Image / Photo Preview */}
                          <button
                            type="button"
                            aria-label={`View details for ${unit.name}`}
                            className="group/img relative aspect-[16/9] w-full sm:aspect-auto sm:h-24 sm:w-32 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 outline-none transition focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                            onClick={openUnitModal}
                          >
                            {unit.images[0] ? (
                              <img
                                src={unit.images[0]}
                                alt={`${unit.name} thumbnail`}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover/img:scale-105"
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center p-2 text-center text-xs font-semibold text-slate-400">
                                Unit photo
                              </span>
                            )}
                            <div className="absolute bottom-2 right-2 sm:bottom-1 sm:right-1 flex items-center gap-1 rounded bg-black/60 px-2 py-0.5 sm:px-1.5 sm:py-0.5 text-[10px] sm:text-[9px] font-medium text-white backdrop-blur-xs">
                              <Eye className="h-3 w-3" />
                              <span>Photos</span>
                            </div>
                          </button>

                          {/* Unit Info & Specifications */}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <h3>
                                <button
                                  type="button"
                                  className="text-left text-base sm:text-lg font-bold text-slate-900 transition hover:text-[#1b2e4b] outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] rounded"
                                  onClick={openUnitModal}
                                >
                                  {unit.name}
                                </button>
                              </h3>
                              {unit.available && (
                                <div className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 border border-emerald-200/60">
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  <span>Fits {occupancyLabel || `${guests} guests`}</span>
                                </div>
                              )}
                              {unit.quantity > 0 && unit.quantity <= 2 && (
                                <div className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 border border-rose-200">
                                  <span className="h-1.5 w-1.5 rounded-full bg-rose-600 animate-pulse" />
                                  <span>Only {unit.quantity} left at this rate!</span>
                                </div>
                              )}
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600">
                              {unit.bedrooms !== undefined && (
                                <span className="inline-flex items-center gap-1">
                                  <Bed className="h-3.5 w-3.5 text-slate-400" />
                                  <span><strong>Bedrooms:</strong> {unit.bedrooms}</span>
                                </span>
                              )}
                              {unit.bathrooms !== undefined && (
                                <span className="inline-flex items-center gap-1">
                                  <Bath className="h-3.5 w-3.5 text-slate-400" />
                                  <span><strong>Bathrooms:</strong> {unit.bathrooms}</span>
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1">
                                <Users className="h-3.5 w-3.5 text-slate-400" />
                                <span>Sleeps up to {unit.capacity} guests</span>
                              </span>
                            </div>

                            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 sm:border-0 sm:pt-0">
                              <button
                                type="button"
                                onClick={openUnitModal}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] hover:underline"
                              >
                                <span>View room details</span>
                                <span aria-hidden="true">&rarr;</span>
                              </button>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                                Individually bookable
                              </span>
                            </div>
                          </div>
                        </div>
                      </th>

                      {/* Price Column */}
                      <td className="block border-t border-slate-100 p-3.5 sm:p-4 align-top md:table-cell md:border-t-0 md:border-r md:border-slate-100">
                        <div className="flex flex-col">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                              {formatINR(unit.price)}
                            </span>
                            <span className="text-xs font-semibold text-slate-500">
                              / night
                            </span>
                          </div>
                          <span className="mt-1 text-[11px] text-slate-400 leading-tight">
                            Per night; final fees shown with availability
                          </span>
                        </div>
                      </td>

                      {/* Terms Column */}
                      <td className="block border-t border-slate-100 p-3.5 sm:p-4 align-top md:table-cell md:border-t-0 md:border-r md:border-slate-100">
                        <div className="space-y-2 text-xs leading-relaxed text-slate-600">
                          <div className="flex items-start gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
                            <p>
                              <strong className="text-slate-900">Stay timings:</strong> Check-in {stayCheckIn} / Check-out {stayCheckOut}
                            </p>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
                            <p>
                              <strong className="text-slate-900">Cancellation:</strong> {cancellationPolicy || unit.terms}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50/80 px-2 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200/70">
                            <ShieldCheck className="h-3 w-3 text-emerald-600" />
                            <span>Risk-free reservation: Free cancellation available</span>
                          </span>
                          <p className="text-[11px] text-slate-400">
                            <strong className="text-slate-700">Reservation terms:</strong>{" "}
                            {unit.available
                              ? "Review the full terms before payment."
                              : bookingEnabled && !user
                                ? "Sign in to check live availability."
                                : bookingEnabled
                                  ? "Review the full terms before payment."
                                  : "Reservations are not open yet."}
                          </p>
                        </div>
                      </td>

                      {/* Select Unit Column */}
                      <td className="block border-t border-slate-100 bg-slate-50/70 p-3.5 sm:p-4 align-top md:table-cell md:border-t-0 md:bg-transparent">
                        <div className="flex flex-row md:flex-col items-center justify-between md:justify-center gap-3">
                          <span className="text-xs font-bold text-slate-800 md:hidden">Quantity:</span>

                          <div className="flex flex-col items-end md:items-center">
                            <label className="flex items-center gap-2 text-xs font-semibold md:justify-center">
                              <span className="sr-only">Select quantity of {unit.name}</span>
                              <select
                                aria-label={`Quantity of ${unit.name}`}
                                value={selectedQuantities[unit.selectionKey] ?? 0}
                                disabled={busy && !showLiveRows}
                                onChange={(event) => {
                                  const quantity = Number(event.target.value);
                                  setSelectedQuantities((current) => {
                                    if (showLiveRows) {
                                      return quantity > 0 ? { [unit.selectionKey]: quantity } : {};
                                    }
                                    const next = { ...current };
                                    if (quantity > 0) next[unit.selectionKey] = quantity;
                                    else delete next[unit.selectionKey];
                                    return next;
                                  });
                                }}
                                className={`min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800 shadow-2xs outline-none transition hover:border-slate-400 focus:border-[#1b2e4b] focus-visible:ring-2 focus-visible:ring-[#1b2e4b] ${
                                  busy && !showLiveRows
                                    ? "cursor-not-allowed opacity-50 bg-slate-100 text-slate-400"
                                    : "cursor-pointer"
                                }`}
                              >
                                <option value={0}>0</option>
                                {Array.from({ length: Math.max(0, unit.quantity) }, (_, index) => {
                                  const count = index + 1;
                                  const priceText = unit.price ? ` (${formatINR(unit.price * count)})` : "";
                                  return (
                                    <option key={count} value={count}>
                                      {count}{priceText}
                                    </option>
                                  );
                                })}
                              </select>
                              <span className="text-slate-500 whitespace-nowrap text-xs">
                                {busy && !showLiveRows ? (
                                  <span className="inline-flex items-center gap-1 font-medium text-blue-600">
                                    <span className="h-2 w-2 rounded-full border border-blue-600 border-t-transparent animate-spin" />
                                    <span>verifying...</span>
                                  </span>
                                ) : (
                                  `of ${unit.quantity}`
                                )}
                              </span>
                            </label>

                            {isSelected && (
                              <span className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                                <Check className="h-3 w-3" />
                                <span>{qty} selected</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
              </tbody>
            </table>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="border-t border-slate-200 bg-slate-50/70">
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
        </div>

        {/* Right Column: Sticky Reservation Summary */}
        <aside
          aria-label="Reservation summary"
          className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xl shadow-slate-900/5 lg:sticky lg:top-24"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">Your selection</h3>
              {selectedPreviewRows.length > 0 && (
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                  {selectedPreviewCount} {selectedPreviewCount === 1 ? "unit" : "units"}
                </span>
              )}
            </div>

            {selectedLiveUnit && selectedPreviewRows.length <= 1 ? (
              <>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-900">{selectedLiveUnit.unitName}</p>
                  <p className="text-2xl font-bold tracking-tight text-slate-900">
                    {formatINR(selectedLiveUnit.totalAmount)}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">Total price</p>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs text-slate-600 divide-y divide-slate-200/60">
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-500">Check-in:</span>
                    <span className="font-semibold text-slate-800">{formatStayDate(checkIn)}</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-500">Check-out:</span>
                    <span className="font-semibold text-slate-800">{formatStayDate(checkOut)}</span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3 text-xs leading-relaxed text-slate-600">
                  <p className="font-semibold text-slate-900">Let&apos;s go to the next step</p>
                  <p className="mt-0.5 text-slate-500">You won&apos;t be charged yet.</p>
                  <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-500 space-y-0.5">
                    <p><strong className="text-slate-700">Your package:</strong></p>
                    <p>Guests: {guests}</p>
                    <p>Review availability and reservation terms before payment.</p>
                  </div>
                </div>

                <button
                  type="button"
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-6 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition hover:bg-[#243d64] outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none disabled:text-slate-500 active:scale-98"
                  onClick={() => void requestReservation()}
                  disabled={!canReserve || (busy && !showLiveRows) || reserveChecking}
                  title={!canReserve ? reserveDisabledReason : undefined}
                  aria-label="Reserve this unit"
                >
                  {reserveChecking || (busy && !showLiveRows) ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>{busy && !showLiveRows ? "Checking availability..." : "Processing..."}</span>
                    </>
                  ) : (
                    <>
                      <span>I&apos;ll Reserve</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
                {!canReserve && reserveDisabledReason && (
                  <p className="mt-1.5 text-center text-[11px] font-medium text-amber-700">
                    {reserveDisabledReason}
                  </p>
                )}
              </>
            ) : selectedPreviewRows.length ? (
              <>
                <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs sm:text-sm">
                  {selectedPreviewRows.map((unit) => (
                    <div key={unit.selectionKey} className="flex justify-between gap-3">
                      <span className="font-medium text-slate-800">
                        {unit.name} × {selectedQuantities[unit.selectionKey]}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatINR(
                          unit.price * (selectedQuantities[unit.selectionKey] ?? 0) * previewNights,
                        )}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-0.5">
                  <p className="text-xs text-slate-500">
                    {selectedPreviewCount} {selectedPreviewCount === 1 ? "Cottage" : "Cottages"} for
                  </p>
                  <p className="text-2xl font-bold tracking-tight text-slate-900">
                    {formatINR(selectedPreviewTotal)}
                  </p>
                  <p className="text-xs font-semibold text-slate-500">Total price</p>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs text-slate-600 divide-y divide-slate-200/60">
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-500">Check-in:</span>
                    <span className="font-semibold text-slate-800">{formatStayDate(checkIn)}</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-500">Check-out:</span>
                    <span className="font-semibold text-slate-800">{formatStayDate(checkOut)}</span>
                  </div>
                </div>

                <p className="text-xs font-medium text-slate-700">
                  Capacity {selectedPreviewCapacity} of {guests} guests · {selectedPreviewCount}{" "}
                  {selectedPreviewCount === 1 ? "cottage" : "cottages"}
                </p>

                <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-3 text-xs leading-relaxed text-slate-600">
                  <p className="font-semibold text-slate-900">Let&apos;s go to the next step</p>
                  <p className="mt-0.5 text-slate-500">You won&apos;t be charged yet.</p>
                  <div className="mt-2.5 border-t border-slate-200/60 pt-2 text-[11px] text-slate-500 space-y-0.5">
                    <p><strong className="text-slate-700">Your package:</strong></p>
                    <p>Guests: {guests}</p>
                    <p>Capacity: {selectedPreviewCapacity} guests</p>
                    <p>Review availability and reservation terms before payment.</p>
                  </div>
                </div>

                {!selectedPreviewCanAccommodate && selectedPreviewRows.length > 0 && (
                  <p className="rounded-lg bg-amber-50 p-2 text-xs font-medium text-amber-800 border border-amber-200/60">
                    Select capacity for {guests - selectedPreviewCapacity} more {guests - selectedPreviewCapacity === 1 ? "guest" : "guests"}.
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => void requestReservation()}
                  disabled={!canReserve || (busy && !showLiveRows) || reserveChecking}
                  title={!canReserve ? reserveDisabledReason : undefined}
                  aria-label="Reserve this unit"
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-6 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition hover:bg-[#243d64] outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none disabled:text-slate-500 active:scale-98"
                >
                  {reserveChecking || (busy && !showLiveRows) ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>{busy && !showLiveRows ? "Checking availability..." : "Processing..."}</span>
                    </>
                  ) : (
                    <>
                      <span>I&apos;ll Reserve</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
                {!canReserve && reserveDisabledReason && (
                  <p className="mt-1.5 text-center text-[11px] font-medium text-amber-700">
                    {reserveDisabledReason}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  {selectedPreviewRows.length
                    ? `${selectedPreviewCount} unit${selectedPreviewCount === 1 ? "" : "s"} selected. ${bookingEnabled ? "Review availability and reservation terms before payment." : "Reservations are not open yet."}`
                    : "Select one or more unit types to continue."}
                </p>
                <button
                  type="button"
                  disabled={!canReserve || busy || reserveChecking}
                  onClick={() => void requestReservation()}
                  title={!canReserve ? reserveDisabledReason : undefined}
                  aria-label="Reserve this unit"
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-6 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition hover:bg-[#243d64] outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none disabled:text-slate-500 active:scale-98"
                >
                  <span>
                    {busy || reserveChecking ? "Checking availability..." : "Reserve this unit"}
                  </span>
                </button>
                {!canReserve && reserveDisabledReason && (
                  <p className="mt-1.5 text-center text-[11px] font-medium text-amber-700">
                    {reserveDisabledReason}
                  </p>
                )}
              </>
            )}
          </div>
        </aside>
      </div>

      {(units?.length === 0 || (!bookingEnabled && matching.length === 0)) && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
          No units match this selection. Try different dates or fewer guests.
        </div>
      )}
    </section>
  );
}
