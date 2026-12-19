import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { PropertyCard } from "@/components/PropertyCard";
import { PropertyCardSkeleton } from "@/components/ui/PropertyCardSkeleton";
import { MobilePropertyCard } from "@/mobile/MobilePropertyCard";
import { isNativePlatform } from "@/platform";
import type { Property, ViewMode } from "@/types/property";
import { Calendar } from "lucide-react";

type PropertyGridProps = {
  properties: Property[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  view: ViewMode;
  propertySearch?: string;
  checkIn?: string;
  checkOut?: string;
  blockedCount?: number;
  blockedProperties?: { id: string; title: string; location: string }[];
  destination?: string;
  onClearDates?: () => void;
};

export function PropertyGrid({
  properties,
  isLoading,
  error,
  onRetry,
  view,
  propertySearch,
  checkIn,
  checkOut,
  blockedCount,
  blockedProperties,
  destination,
  onClearDates,
}: PropertyGridProps) {
  if (isLoading)
    return (
      <div className={view === "list" ? "grid gap-6" : "grid gap-6 md:grid-cols-2 xl:grid-cols-3"}>
        {Array.from({ length: 6 }).map((_, index) => (
          <PropertyCardSkeleton key={`prop-skeleton-${index}`} />
        ))}
      </div>
    );
  if (error)
    return (
      <ErrorState title="Search is temporarily unavailable" description={error} onRetry={onRetry} />
    );
  if (!properties.length) {
    if (checkIn && checkOut) {
      const specificBlockedStay = blockedProperties?.find((p) =>
        destination ? p.title.toLowerCase().includes(destination.toLowerCase()) || p.location.toLowerCase().includes(destination.toLowerCase()) : false,
      ) || blockedProperties?.[0];

      return (
        <div className="rounded-[24px] border border-dashed border-amber-300 bg-amber-50/50 p-8 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Calendar className="h-6 w-6" />
          </div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            {specificBlockedStay && destination
              ? `"${specificBlockedStay.title}" is not available`
              : "Dates not available or already blocked"}
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600">
            {specificBlockedStay && destination ? (
              <>
                <strong className="font-semibold text-slate-900">{specificBlockedStay.title}</strong> is
                already booked or blocked by the host for{" "}
                <strong className="font-semibold text-slate-900">{checkIn}</strong> to{" "}
                <strong className="font-semibold text-slate-900">{checkOut}</strong>.
              </>
            ) : (
              <>
                Private stays {destination ? `in ${destination}` : ""} are already booked or host-blocked for{" "}
                <strong className="font-semibold text-slate-900">{checkIn}</strong> to{" "}
                <strong className="font-semibold text-slate-900">{checkOut}</strong>.
              </>
            )}
          </p>

          {/* Real-time transparency explanation */}
          <div className="mx-auto mt-4 max-w-md rounded-xl border border-amber-200/80 bg-white/80 p-3 text-left text-xs text-slate-600">
            <p className="font-semibold text-slate-800 flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              <span>Why is this stay not appearing?</span>
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              To prevent double-bookings and guarantee accurate availability, StayCo automatically filters out stays that have confirmed guest reservations or host calendar blocks for your selected dates.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {onClearDates && (
              <button
                type="button"
                onClick={onClearDates}
                className="inline-flex items-center gap-2 rounded-full bg-[#1b2e4b] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#243d64] transition active:scale-98 cursor-pointer"
              >
                Clear dates & view all stays
              </button>
            )}
          </div>
        </div>
      );
    }
    return (
      <EmptyState
        title="No stays match that search"
        description="Try a broader destination or remove a filter to explore more stays."
      />
    );
  }
  if (isNativePlatform()) {
    return (
      <div className="grid gap-4">
        {properties.map((property) => (
          <MobilePropertyCard key={property.id} property={property} search={propertySearch} />
        ))}
      </div>
    );
  }

  return (
    <div className={view === "list" ? "grid gap-6" : "grid gap-6 md:grid-cols-2 xl:grid-cols-3"}>
      {properties.map((property, index) => (
        <PropertyCard
          key={property.id}
          property={property}
          mode={view}
          search={propertySearch}
          priority={index < 2}
        />
      ))}
    </div>
  );
}
