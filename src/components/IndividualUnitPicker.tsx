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
  onResetSearch?: () => void;
  adults?: number;
  children?: number;
  infants?: number;
};
function availableQuantity(value: unknown) {
  const quantity = Number(value);
  return Number.isInteger(quantity) && quantity > 0 ? Math.min(quantity, 1000) : 1;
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
  onResetSearch,
  adults = guests,
  children = 0,
  infants = 0,
}: Props) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const resumeUnit = searchParams.get("reserveUnit");
  function checkoutUrl(unit: AvailableUnit) {
    return `/checkout/${propertyId}?${new URLSearchParams({ checkIn, checkOut, guests: String(guests), adults: String(adults), children: String(children), infants: String(infants), propertyTitle, unitId: unit.unitId, unitTypeId: unit.unitTypeId, unitName: unit.unitName, bookingMode: "instant" })}`;
  }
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
  const [selectedId, setSelectedId] = useState("");
  const [selectedQuantity, setSelectedQuantity] = useState(0);
  const [selectedQuantities, setSelectedQuantities] = useState<Record<string, number>>({});
  const lastPropertyId = useRef(propertyId);
  const validDates = Boolean(checkIn && checkOut && checkOut > checkIn && !dateError);
  useEffect(() => {
    let active = true;
    if (lastPropertyId.current !== propertyId) {
      setUnits(null);
      lastPropertyId.current = propertyId;
    }
    setError("");
    setBusy(false);
    setSelectedId("");
    setSelectedQuantity(0);
    setSelectedQuantities({});
    if (!bookingEnabled || !user || !validDates) return;
    setBusy(true);
    void individualCommand<{ units: AvailableUnit[] }>("list", {
      propertyId,
      checkIn,
      checkOut,
      guests,
    })
      .then((result) => {
        if (!active) return;
        const available = result.units.filter((unit) => unit.available);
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
      .catch(() => {
        if (active) setError("We could not check availability. Please try again.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [propertyId, checkIn, checkOut, guests, bookingEnabled, user?.uid, validDates, revision]);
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
  const selected = units?.find((unit) => unit.unitId === selectedId);
  const liveRows = bookingEnabled && user && validDates;
  const liveUnitNames = new Set((units ?? []).map((unit) => unit.unitName));
  const combinedSelection = Boolean(
    liveRows && matching.some((unit) => !liveUnitNames.has(unit.name)),
  );
  const hasPreviewSelection = Object.values(selectedQuantities).some((quantity) => quantity > 0);
  const showLiveRows = Boolean(liveRows && !combinedSelection && !hasPreviewSelection);
  const rows = showLiveRows
    ? (units ?? [])
        .map((unit) => ({
          id: unit.unitId,
          name: unit.unitName,
          images: guestVisibleUnits.find((candidate) => candidate.name === unit.unitName)?.images ?? [],
          price: displayPrice(
            guestVisibleUnits.find((candidate) => candidate.name === unit.unitName)
              ?.pricePerNight ?? unit.totalAmount,
          ),
          capacity: guestVisibleUnits.find((candidate) => candidate.name === unit.unitName)?.maxGuests ?? guests,
          terms: `${unit.cancellationPolicy.name} cancellation`,
          available: true,
          quantity: availableQuantity(
            guestVisibleUnits.find((candidate) => candidate.name === unit.unitName)?.quantity,
          ),
          bedrooms: guestVisibleUnits.find((candidate) => candidate.name === unit.unitName)?.bedrooms,
          bathrooms: guestVisibleUnits.find((candidate) => candidate.name === unit.unitName)?.bathrooms,
        }))
        .sort(
          (left, right) =>
            Number(guestVisibleUnits.find((unit) => unit.name === right.name)?.bedrooms ?? 0) -
              Number(guestVisibleUnits.find((unit) => unit.name === left.name)?.bedrooms ?? 0) ||
            left.name.localeCompare(right.name),
        )
    : matching.map((unit) => {
        const catalogueQuantity = availableQuantity(
          catalogue.find((item) => item.name === unit.name)?.quantity,
        );
        const submittedQuantity = availableQuantity("quantity" in unit ? unit.quantity : undefined);
        return {
          // Use the unit name for preview rows so catalogue hydration cannot remount a row.
          id: unit.name,
          name: unit.name,
          images: unit.images?.length || catalogueLoading ? unit.images ?? [] : fallbackImage ? [fallbackImage] : [],
          price: displayPrice(unit.pricePerNight),
          capacity: unit.maxGuests,
          bedrooms: unit.bedrooms,
          bathrooms: unit.bathrooms,
          terms: "Check availability for cancellation terms",
          available: false,
          quantity: Math.max(catalogueQuantity, submittedQuantity),
        };
      });
  const selectedPreviewRows = rows.filter(
    (unit) => !showLiveRows && (selectedQuantities[unit.id] ?? 0) > 0,
  );
  const selectedPreviewCount = selectedPreviewRows.reduce(
    (total, unit) => total + (selectedQuantities[unit.id] ?? 0),
    0,
  );
  const selectedPreviewCapacity = selectedPreviewRows.reduce(
    (total, unit) => total + unit.capacity * (selectedQuantities[unit.id] ?? 0),
    0,
  );
  const previewNights = validDates ? stayNights(checkIn, checkOut) : 1;
  const selectedPreviewTotal = selectedPreviewRows.reduce(
    (total, unit) => total + unit.price * (selectedQuantities[unit.id] ?? 0) * previewNights,
    0,
  );
  const selectedPreviewCanAccommodate = selectedPreviewCapacity >= guests;
  const returnTo = `/properties/${propertyId}?${new URLSearchParams({ checkIn, checkOut, guests: String(guests), adults: String(adults), children: String(children), infants: String(infants), ...(selectedId ? { reserveUnit: selectedId } : {}) })}#availability`;
  const combinedCheckoutUrl = () => {
    const selection = selectedPreviewRows.map((unit) => ({
      name: unit.name,
      quantity: selectedQuantities[unit.id] ?? 0,
      pricePerNight: unit.price,
      maxGuests: unit.capacity,
    }));
    return `/checkout/${propertyId}?${new URLSearchParams({ checkIn, checkOut, guests: String(guests), adults: String(adults), children: String(children), infants: String(infants), propertyTitle, bookingMode: "instant", unitSelections: JSON.stringify(selection) })}`;
  };
  function requestReservation() {
    if (!validDates) {
      setReserveMessage("please select check-in and check-out dates to see the availability");
      document.getElementById("stay-search")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(returnTo)}`);
      return;
    }
    if (selectedPreviewRows.length && selectedPreviewCanAccommodate) {
      navigate(combinedCheckoutUrl());
      return;
    }
    if (busy) {
      setReserveMessage("Checking availability. Please wait.");
      return;
    }
    if (!bookingEnabled) {
      setReserveMessage("Reservations are not open for this property yet.");
      return;
    }
    if (selected) {
      navigate(checkoutUrl(selected));
      return;
    }
    setReserveMessage(
      busy
        ? "Checking availability. Please wait."
        : error || "Select an available unit from the search results to continue.",
    );
  }
  return (
    <section id="availability" aria-label="Available units" className="-mt-3 scroll-mt-24 bg-white">
      {reserveMessage && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed left-1/2 top-24 z-50 w-[min(90vw,32rem)] -translate-x-1/2 rounded-xl border border-red-200 bg-red-50 p-4 text-center text-sm font-semibold text-red-800 shadow-xl"
        >
          {reserveMessage}
        </div>
      )}
      {detail && <UnitDetailsModal details={detail} onClose={() => setDetail(null)} />}
      {detailsUnavailable && (
        <p className="px-5 pt-3 text-xs text-[var(--color-muted-text)]">
          Full unit photos and details are temporarily unavailable.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0 py-1 text-xs">
        {(!validDates || (bookingEnabled && !user)) && (
          <p className="text-xs leading-5">
            {!validDates &&
              (dateError || "Choose dates to check availability and the total price").replace(
                /[.,]\s*$/,
                "",
              )}
            {!validDates && (bookingEnabled && !user ? ", " : ".")}
            {bookingEnabled && !user && (
              <Link
                className="font-semibold underline"
                to={`/login?redirect=${encodeURIComponent(returnTo)}`}
              >
                Sign in to check live availability
              </Link>
            )}
          </p>
        )}
        <a
          href="#stay-search"
          onClick={() => {
            setSelectedId("");
            setReserveMessage("");
            onResetSearch?.();
          }}
          className="focus-ring ml-auto py-2 font-semibold underline"
        >
          Change dates & guests
        </a>
      </div>
      {!bookingEnabled && (
        <p className="py-1.5 text-xs text-[var(--color-muted-text)]">
          Online reservations for these units are not open yet. Date availability has not been
          confirmed.
        </p>
      )}
      {busy && (
        <p role="status" className="py-1.5 text-xs">
          {selectedPreviewRows.length
            ? "Live availability is checking in the background..."
            : "Checking units for your stay..."}
        </p>
      )}
      {error && (
        <div role="alert" className="py-1.5 text-xs text-red-700">
          {error}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => setRevision((value) => value + 1)}
          >
            Try again
          </button>
        </div>
      )}
      <h2 className="sr-only">
        {showLiveRows ? "Available units for your stay" : "Explore units"}
      </h2>
      <div className="grid border-t border-[var(--color-border)] lg:grid-cols-[minmax(0,1fr)_240px]">
        <div className="min-w-0 md:overflow-x-auto">
          <table className="block w-full border-collapse text-left text-sm md:table md:table-fixed md:min-w-[650px]">
            <caption className="sr-only">Compare unit details, prices and booking terms</caption>
            <colgroup>
              <col className="w-[30%]" />
              <col className="w-[23%]" />
              <col className="w-[31%]" />
              <col className="w-[16%]" />
            </colgroup>
            <thead className="hidden bg-[var(--color-navy)] text-white md:table-header-group">
              <tr>
                {["Unit type", "Nightly price", "Booking terms", "Select unit"].map((label) => (
                  <th
                    key={label}
                    scope="col"
                    className="border-r border-white/20 p-2 align-top font-semibold"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="block space-y-3 py-3 md:table-row-group md:space-y-0 md:py-0">
              {rows.map((unit) => (
                <tr
                  key={unit.id}
                  className={`block overflow-hidden rounded-xl border border-[var(--color-border)] md:table-row md:rounded-none md:border-x-0 md:border-b-2 ${(showLiveRows ? selectedId === unit.id : (selectedQuantities[unit.id] ?? 0) > 0) ? "bg-amber-50/50" : "bg-white"}`}
                >
                  <th
                    scope="row"
                    className="block p-2 align-top font-normal md:table-cell md:w-[38%] md:border-r md:border-[var(--color-border)]"
                  >
                    <div className="grid grid-cols-[8rem_minmax(0,1fr)] items-start gap-x-3 gap-y-1">
                      <button
                        type="button"
                        aria-label={`View details for ${unit.name}`}
                        className="focus-ring h-24 w-32 shrink-0 overflow-hidden rounded-lg bg-[var(--color-surface-muted)]"
                        onClick={() => {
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
                        }}
                      >
                        {unit.images[0] ? (
                          <img
                            src={unit.images[0]}
                            alt={`${unit.name} thumbnail`}
                            className="h-full w-full object-cover transition-transform hover:scale-105"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center px-2 text-center text-[10px] font-semibold text-[var(--color-muted-text)]">
                            Unit photo
                          </span>
                        )}
                      </button>
                      <div className="min-w-0">
                        <h3>
                          <button
                            type="button"
                            className="focus-ring text-left text-base font-semibold text-[var(--color-navy)] underline underline-offset-4"
                            onClick={() => {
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
                            }}
                          >
                            {unit.name}
                          </button>
                        </h3>
                        {unit.available && (
                          <p className="mt-2 rounded bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800">
                            Fits {occupancyLabel || `${guests} guests`}
                          </p>
                        )}
                        {unit.bedrooms !== undefined && (
                          <p className="mt-2 text-sm">
                            <strong>Bedrooms:</strong> {unit.bedrooms}
                          </p>
                        )}
                        {unit.bathrooms !== undefined && (
                          <p className="mt-1 text-sm">
                            <strong>Bathrooms:</strong> {unit.bathrooms}
                          </p>
                        )}
                      </div>
                      <p className="col-span-2 mt-1 whitespace-nowrap text-sm">
                        Sleeps up to {unit.capacity} guests
                      </p>
                    </div>
                    <p className="mt-2 border-t border-[var(--color-border)] pt-2 text-xs text-[var(--color-muted-text)]">
                      Individually bookable accommodation
                    </p>
                  </th>
                  <td className="block p-2 align-top md:table-cell md:border-r md:border-[var(--color-border)]">
                    <p className="text-lg font-bold text-[var(--color-navy)]">
                      {formatINR(unit.price)}
                    </p>
                    <p className="mt-2 text-xs text-[var(--color-muted-text)]">
                      Per night; final fees shown with availability
                    </p>
                  </td>
                  <td className="block p-2 align-top md:table-cell md:border-r md:border-[var(--color-border)]">
                    <div className="space-y-2 text-xs leading-5">
                      <p>
                        <strong>Stay timings:</strong> Check-in {stayCheckIn} / Check-out {stayCheckOut}
                      </p>
                      <p>
                        <strong>Cancellation:</strong> {cancellationPolicy || unit.terms}
                      </p>
                      <p className="text-[var(--color-muted-text)]">
                        <strong className="text-[var(--color-navy)]">Reservation terms:</strong>{" "}
                        {unit.available
                          ? "Review the full terms before payment."
                          : bookingEnabled
                            ? "Sign in to check live availability."
                            : "Reservations are not open yet."}
                      </p>
                    </div>
                  </td>
                  <td className="block p-2 align-top md:table-cell">
                    <label className="flex items-center gap-2 text-xs font-semibold md:justify-center">
                      <span className="sr-only">Select quantity of {unit.name}</span>
                      <select
                        aria-label={`Quantity of ${unit.name}`}
                        value={
                          showLiveRows
                            ? selectedId === unit.id
                              ? selectedQuantity
                              : 0
                            : (selectedQuantities[unit.id] ?? 0)
                        }
                        onChange={(event) => {
                          const quantity = Number(event.target.value);
                          if (showLiveRows) {
                            setSelectedId(quantity ? unit.id : "");
                            setSelectedQuantity(quantity);
                          } else
                            setSelectedQuantities((current) => ({
                              ...current,
                              [unit.id]: quantity,
                            }));
                        }}
                        className="focus-ring min-h-10 rounded-lg border border-[var(--color-navy)] bg-white px-3 text-sm"
                      >
                        <option value={0}>0</option>
                        {Array.from({ length: unit.quantity }, (_, index) => (
                          <option key={index + 1} value={index + 1}>
                            {index + 1}
                          </option>
                        ))}
                      </select>
                      <span className="text-[var(--color-muted-text)]">of {unit.quantity}</span>
                    </label>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <aside
          aria-label="Reservation summary"
          className="border-t border-[var(--color-border)] bg-white p-3 lg:border-l lg:border-t-0"
        >
          <div className="sticky top-24">
            <h3 className="font-display text-xl text-[var(--color-navy)]">Your selection</h3>
            {selected ? (
              <>
                <p className="mt-4 text-sm font-semibold">{selected.unitName}</p>
                <p className="mt-2 text-2xl font-semibold">{formatINR(selected.totalAmount)}</p>
                <p className="mt-1 text-xs">Total for your stay</p>
                <button
                  type="button"
                  className="focus-ring mt-5 block rounded-lg bg-[var(--color-navy)] px-4 py-3 text-center text-sm font-semibold !text-white"
                  onClick={requestReservation}
                >
                  Reserve this unit
                </button>
              </>
            ) : selectedPreviewRows.length ? (
              <>
                  <div className="mt-4 space-y-2 text-sm">
                  {selectedPreviewRows.map((unit) => (
                    <div key={unit.id} className="flex justify-between gap-3">
                      <span>
                        {unit.name} × {selectedQuantities[unit.id]}
                      </span>
                      <span>
                        {formatINR(
                          unit.price * (selectedQuantities[unit.id] ?? 0) * previewNights,
                        )}
                      </span>
                    </div>
                  ))}
                </div>
                  <p className="mt-3 text-sm text-[var(--color-muted-text)]">
                    {selectedPreviewCount} {selectedPreviewCount === 1 ? "room" : "rooms"} for
                  </p>
                  <p className="mt-1 text-2xl font-semibold">{formatINR(selectedPreviewTotal)}</p>
                  <p className="mt-1 text-xs text-[var(--color-muted-text)]">
                    Estimated total including commission
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-muted-text)]">
                    Applicable taxes and fees are confirmed at checkout.
                  </p>
                <p className="mt-2 text-xs">
                  Capacity {selectedPreviewCapacity} of {guests} guests · {selectedPreviewCount}{" "}
                  cottage{selectedPreviewCount === 1 ? "" : "s"}
                </p>
                  <div className="mt-4 border-t border-[var(--color-border)] pt-3 text-xs leading-5">
                    <p className="font-semibold text-[var(--color-navy)]">Let&apos;s go to the next step</p>
                    <p className="mt-1">You won&apos;t be charged yet.</p>
                    <p className="mt-3 font-semibold text-[var(--color-navy)]">Your package:</p>
                    <p className="mt-1">Guests: {guests}</p>
                    <p>Capacity: {selectedPreviewCapacity} guests</p>
                    <p>Review availability and reservation terms before payment.</p>
                  </div>
                <button
                  type="button"
                  disabled={!selectedPreviewCanAccommodate}
                  onClick={requestReservation}
                  className="mt-5 w-full rounded-lg bg-[var(--color-navy)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                    I&apos;ll reserve
                </button>
              </>
            ) : (
              <>
                <p className="mt-4 text-sm text-[var(--color-muted-text)]">
                  {selectedId
                    ? `${rows.find((unit) => unit.id === selectedId)?.name ?? "Unit"} selected. ${bookingEnabled ? "Choose valid dates and sign in to confirm availability." : "Reservations are not open yet."}`
                    : "Select one or more unit types to continue."}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={requestReservation}
                  className="mt-5 w-full rounded-lg bg-[var(--color-navy)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {busy ? "Checking availability..." : "Reserve this unit"}
                </button>
              </>
            )}
            <p className="mt-4 text-xs leading-5 text-[var(--color-muted-text)]">
              You will review your booking before paying. Each booking reserves one named unit.
            </p>
          </div>
        </aside>
      </div>
      {(units?.length === 0 || (!bookingEnabled && matching.length === 0)) && (
        <p className="py-1.5 text-xs">
          No units match this selection. Try different dates or fewer guests.
        </p>
      )}
    </section>
  );
}
