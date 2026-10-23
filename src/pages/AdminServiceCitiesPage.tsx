import { useEffect, useState } from "react";
import {
  fallbackServiceCities,
  getServiceCities,
  setServiceCityEnabled,
  type ServiceCity,
} from "@/services/serviceCityService";

export function AdminServiceCitiesPage() {
  const [cities, setCities] = useState<ServiceCity[]>(fallbackServiceCities);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getServiceCities()
      .then((items) => active && setCities(items))
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load cities.");
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  async function toggle(city: ServiceCity) {
    setBusy(city.key);
    setError(null);
    try {
      setCities(await setServiceCityEnabled(city.key, !city.enabled));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update the city.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-6 lg:px-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
        StayCo control
      </p>
      <h1 className="mt-3 font-display text-4xl text-[var(--color-navy)]">Service cities</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--color-muted-text)]">
        Enable cities one at a time as StayCo expands. Disabled cities are hidden from the homepage
        destination cards and public search results.
      </p>
      {error ? <p className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p> : null}
      <div className="mt-8 overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white">
        <div className="grid grid-cols-[1fr_auto] gap-4 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-4 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--color-muted-text)]">
          <span>City</span>
          <span>Status</span>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-[var(--color-muted-text)]">Loading service cities…</p>
        ) : (
          cities.map((city) => (
            <div
              key={city.key}
              className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-[var(--color-border)] px-5 py-4 last:border-b-0"
            >
              <div>
                <p className="font-semibold text-[var(--color-navy)]">{city.name}</p>
                <p className="mt-1 text-xs text-[var(--color-muted-text)]">/{city.key}</p>
              </div>
              <button
                type="button"
                onClick={() => toggle(city)}
                disabled={busy === city.key}
                aria-pressed={city.enabled}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${city.enabled ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}
              >
                {busy === city.key ? "Saving…" : city.enabled ? "Enabled" : "Disabled"}
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
