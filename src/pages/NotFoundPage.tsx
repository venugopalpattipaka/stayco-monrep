import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <section className="px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl rounded-[36px] border border-[var(--color-border)] bg-white p-6 text-center shadow-[0_20px_60px_rgba(27,46,75,0.08)]">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-amber)]">
          404
        </p>
        <h1 className="mt-4 font-display text-5xl text-[var(--color-navy)]">Page not found</h1>
        <p className="mt-4 text-sm leading-7 text-[var(--color-muted-text)]">
          The page you requested could not be found.
        </p>
        <Link
          to="/"
          className="focus-ring mt-6 inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--color-navy-light)]"
        >
          Return home
        </Link>
      </div>
    </section>
  );
}
