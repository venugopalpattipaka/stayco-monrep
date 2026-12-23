import { Link } from "react-router-dom";

type EmptyStateProps = {
  title: string;
  description: string;
  ctaLabel?: string;
  ctaTo?: string;
};

export function EmptyState({
  title,
  description,
  ctaLabel = "Reset search",
  ctaTo = "/search",
}: EmptyStateProps) {
  return (
    <div className="rounded-[24px] border border-dashed border-[var(--color-border-strong)] bg-white/85 p-6 text-center shadow-[0_20px_60px_rgba(27,46,75,0.08)]">
      <h2 className="font-display text-3xl text-[var(--color-navy)]">{title}</h2>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-[var(--color-muted-text)]">
        {description}
      </p>
      <Link
        to={ctaTo}
        className="focus-ring mt-6 inline-flex rounded-full border border-[var(--color-navy)] px-5 py-3 text-sm font-medium text-[var(--color-navy)] transition hover:bg-[var(--color-navy)] hover:text-white"
      >
        {ctaLabel}
      </Link>
    </div>
  );
}
