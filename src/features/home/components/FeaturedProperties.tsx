import { PropertyCard } from "@/components/PropertyCard";
import { PropertyCardSkeleton } from "@/components/ui/PropertyCardSkeleton";
import type { Property } from "@/types/property";

export function FeaturedProperties({
  properties,
  loading = false,
}: {
  properties: Property[];
  loading?: boolean;
}) {
  return (
    <section className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-amber)]">
          Hand-picked stays
        </p>
        <h2 className="mt-3 font-display text-3xl text-[var(--color-navy)] sm:text-4xl">
          Exceptional stays, curated for you
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-7 text-[var(--color-muted-text)]">
          Explore private spaces with the practical details needed to plan a considered getaway.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, index) => (
              <PropertyCardSkeleton key={`skeleton-${index}`} />
            ))
          : properties.map((property) => (
              <PropertyCard key={property.id} property={property} />
            ))}
      </div>
    </section>
  );
}

export default FeaturedProperties;
