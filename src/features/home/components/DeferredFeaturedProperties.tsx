import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { PropertyCardSkeleton } from "@/components/ui/PropertyCardSkeleton";

const FeaturedPropertiesWithData = lazy(() => import("./FeaturedPropertiesWithData"));

function FeaturedPropertiesFallback() {
  return (
    <section className="min-h-[420px] space-y-6" aria-label="Featured stays" aria-busy="true">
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
        {Array.from({ length: 4 }).map((_, index) => (
          <PropertyCardSkeleton key={`featured-skeleton-${index}`} />
        ))}
      </div>
    </section>
  );
}

export default function DeferredFeaturedProperties() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    const target = sectionRef.current;
    if (!target || typeof IntersectionObserver === "undefined") {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setShouldLoad(true);
        observer.disconnect();
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={sectionRef}>
      {shouldLoad ? (
        <Suspense fallback={<FeaturedPropertiesFallback />}>
          <FeaturedPropertiesWithData />
        </Suspense>
      ) : (
        <FeaturedPropertiesFallback />
      )}
    </div>
  );
}
