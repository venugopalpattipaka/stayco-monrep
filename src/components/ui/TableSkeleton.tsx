import { Skeleton } from "./Skeleton";
import { cn } from "@/lib/utils";

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
  className?: string;
}

export function TableSkeleton({ rows = 5, columns = 4, className }: TableSkeletonProps) {
  return (
    <div className={cn("w-full overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white p-4", className)}>
      <div className="space-y-4">
        {/* Table header */}
        <div className="flex items-center gap-4 border-b border-[var(--color-border)] pb-3">
          {Array.from({ length: columns }).map((_, index) => (
            <Skeleton key={`head-${index}`} className="h-4 flex-1 rounded" />
          ))}
        </div>

        {/* Table body rows */}
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <div key={`row-${rowIndex}`} className="flex items-center gap-4 py-2 border-b border-[var(--color-border)]/50 last:border-0">
            {Array.from({ length: columns }).map((_, colIndex) => (
              <Skeleton
                key={`cell-${rowIndex}-${colIndex}`}
                className={cn("h-4 flex-1 rounded", colIndex === 0 && "w-1/3 flex-none")}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default TableSkeleton;

