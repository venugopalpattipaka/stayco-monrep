import { Skeleton } from "./Skeleton";
import { cn } from "@/lib/utils";

export function PropertyCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xs",
        className,
      )}
    >
      {/* Image container */}
      <Skeleton className="aspect-[4/3] w-full rounded-xl" />

      {/* Content */}
      <div className="mt-3 flex flex-1 flex-col justify-between space-y-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-5 w-3/4 rounded" />
            <Skeleton className="h-4 w-10 rounded" />
          </div>
          <Skeleton className="h-3.5 w-1/2 rounded" />
        </div>

        <div className="flex items-center gap-3 pt-1">
          <Skeleton className="h-3 w-12 rounded" />
          <Skeleton className="h-3 w-12 rounded" />
          <Skeleton className="h-3 w-12 rounded" />
        </div>

        {/* Footer */}
        <div className="flex items-end justify-between border-t border-slate-100 pt-3">
          <div className="space-y-1">
            <Skeleton className="h-5 w-20 rounded" />
            <Skeleton className="h-3 w-14 rounded" />
          </div>
          <Skeleton className="h-8 w-20 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export default PropertyCardSkeleton;

