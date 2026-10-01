import { PropertyCard } from "@/components/PropertyCard";
import type { Property } from "@/types/property";

export function FeaturedProperties({ properties }: { properties: Property[] }) {
  return (
    <section className="space-y-6">
      <div>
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
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {properties.map((property) => (
          <PropertyCard key={property.id} property={property} />
        ))}
      </div>
    </section>
  );
}
