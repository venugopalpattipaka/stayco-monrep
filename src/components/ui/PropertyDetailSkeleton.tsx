import { Skeleton } from "./Skeleton";

export function PropertyDetailSkeleton() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      {/* Title & Location Skeleton */}
      <div className="space-y-3">
        <Skeleton className="h-4 w-48 rounded" />
        <Skeleton className="h-9 w-3/4 max-w-xl rounded-lg" />
        <div className="flex items-center gap-4">
          <Skeleton className="h-4 w-40 rounded" />
          <Skeleton className="h-4 w-28 rounded" />
        </div>
      </div>

      {/* 5-image Bento Gallery Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 h-[340px] md:h-[440px] rounded-3xl overflow-hidden">
        <div className="md:col-span-2 h-full">
          <Skeleton className="h-full w-full rounded-2xl" />
        </div>
        <div className="hidden md:grid col-span-2 grid-cols-2 gap-2.5 h-full">
          <Skeleton className="h-full w-full rounded-2xl" />
          <Skeleton className="h-full w-full rounded-2xl" />
          <Skeleton className="h-full w-full rounded-2xl" />
          <Skeleton className="h-full w-full rounded-2xl" />
        </div>
      </div>

      {/* Main Content & Sidebar Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-10 pt-4">
        {/* Left Column */}
        <div className="space-y-8">
          <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-6">
            <div className="space-y-2">
              <Skeleton className="h-6 w-56 rounded" />
              <Skeleton className="h-4 w-72 rounded" />
            </div>
            <Skeleton className="size-14 rounded-full" />
          </div>

          <div className="space-y-3">
            <Skeleton className="h-4 w-full rounded" />
            <Skeleton className="h-4 w-11/12 rounded" />
            <Skeleton className="h-4 w-4/5 rounded" />
          </div>

          <div className="space-y-4 pt-4 border-t border-[var(--color-border)]">
            <Skeleton className="h-6 w-36 rounded" />
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={`amenity-${i}`} className="h-10 rounded-xl" />
              ))}
            </div>
          </div>
        </div>

        {/* Right Sticky Card */}
        <div className="hidden lg:block">
          <div className="rounded-3xl border border-[var(--color-border)] p-6 space-y-5 bg-white shadow-sm">
            <div className="flex justify-between items-center">
              <Skeleton className="h-7 w-28 rounded" />
              <Skeleton className="h-4 w-16 rounded" />
            </div>
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-12 w-full rounded-full" />
            <Skeleton className="h-4 w-40 mx-auto rounded" />
          </div>
        </div>
      </div>
    </section>
  );
}

export default PropertyDetailSkeleton;

