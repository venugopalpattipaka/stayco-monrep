import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { PropertyCard } from "@/components/PropertyCard";
import { PropertyCardSkeleton } from "@/components/ui/PropertyCardSkeleton";
import type { Property, ViewMode } from "@/types/property";

type PropertyGridProps = {
  properties: Property[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  view: ViewMode;
  propertySearch?: string;
};

export function PropertyGrid({
  properties,
  isLoading,
  error,
  onRetry,
  view,
  propertySearch,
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
  if (!properties.length)
    return (
      <EmptyState
        title="No stays match that search"
        description="Try a broader destination or remove a filter to explore more stays."
      />
    );
  return (
    <div className={view === "list" ? "grid gap-6" : "grid gap-6 md:grid-cols-2 xl:grid-cols-3"}>
      {properties.map((property) => (
        <PropertyCard key={property.id} property={property} mode={view} search={propertySearch} />
      ))}
    </div>
  );
}
