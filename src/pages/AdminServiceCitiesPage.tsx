import { useEffect, useState, type FormEvent } from "react";
import {
  addServiceCity,
  fallbackServiceCities,
  getCityProperties,
  getServiceCities,
  setServiceCityEnabled,
  type ServiceCity,
  type ServiceCityProperty,
} from "@/services/serviceCityService";

export function AdminServiceCitiesPage() {
  const [cities, setCities] = useState<ServiceCity[]>(fallbackServiceCities);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [properties, setProperties] = useState<Record<string, ServiceCityProperty[]>>({});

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

  async function addCity(event: FormEvent) {
    event.preventDefault();
    const name = newName.trim();
    const key = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!key || name.length < 2) return setError("Enter a valid city name.");
    setBusy("add");
    try {
      setCities(await addServiceCity(key, name));
      setNewName("");
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not add the city.");
    } finally { setBusy(null); }
  }

  async function showProperties(city: ServiceCity) {
    setExpanded(city.key);
    if (properties[city.key]) return;
    try {
      const rows = await getCityProperties(city.key);
      setProperties((current) => ({ ...current, [city.key]: rows }));
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load properties."); }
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
      <form onSubmit={addCity} className="mt-6 flex max-w-xl gap-3">
        <input aria-label="New city name" value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Add a city, e.g. Hyderabad" className="min-h-11 flex-1 rounded-full border border-[var(--color-border)] px-4" />
        <button type="submit" disabled={busy === "add"} className="rounded-full bg-[var(--color-navy)] px-5 py-2 font-semibold text-white disabled:opacity-60">{busy === "add" ? "Adding…" : "Add city"}</button>
      </form>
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
            <div key={city.key}>
              <div className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-[var(--color-border)] px-5 py-4 last:border-b-0">
                <button type="button" onClick={() => showProperties(city)} className="text-left">
                  <p className="font-semibold text-[var(--color-navy)]">{city.name}</p>
                  <p className="mt-1 text-xs text-[var(--color-muted-text)]">/{city.key} · {properties[city.key]?.length ?? "View"} properties</p>
                </button>
                <button type="button" onClick={() => toggle(city)} disabled={busy === city.key} aria-pressed={city.enabled} className={`rounded-full px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${city.enabled ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}>
                  {busy === city.key ? "Saving…" : city.enabled ? "Enabled" : "Disabled"}
                </button>
              </div>
              {expanded === city.key ? <div className="border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-4 text-sm">
              {!properties[city.key] ? "Loading properties…" : properties[city.key].length ? properties[city.key].map((property) => <p key={property.id} className="py-1 text-[var(--color-navy)]">{property.name} <span className="text-[var(--color-muted-text)]">— {property.city}{property.published ? " · Published" : " · Not published"}</span></p>) : "No properties found in this city."}
              </div> : null}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
