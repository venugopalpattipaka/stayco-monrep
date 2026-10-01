type LoadingSkeletonProps = {
  lines?: number;
  className?: string;
};

export function LoadingSkeleton({ lines = 3, className = "" }: LoadingSkeletonProps) {
  return (
    <div
      className={`animate-pulse rounded-[28px] border border-[var(--color-border)] bg-white p-5 ${className}`}
      aria-hidden="true"
    >
      <div className="mb-4 h-48 rounded-[20px] bg-[var(--color-surface)]" />
      <div className="space-y-3">
        {Array.from({ length: lines }).map((_, index) => (
          <div
            key={index}
            className="h-4 rounded-full bg-[var(--color-surface)]"
            style={{ width: `${100 - index * 12}%` }}
          />
        ))}
      </div>
    </div>
  );
}
