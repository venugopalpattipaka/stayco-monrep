export function AdminUnavailablePage({ title, detail }: { title: string; detail: string }) {
  return (
    <section className="mx-auto max-w-5xl px-4 py-6 lg:px-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
        StayCo control
      </p>
      <h1 className="mt-3 font-display text-4xl text-[var(--color-navy)]">{title}</h1>
      <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-5">
        <h2 className="text-lg font-semibold text-[var(--color-navy)]">
          Secured workflow not configured yet
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">{detail}</p>
      </div>
    </section>
  );
}
