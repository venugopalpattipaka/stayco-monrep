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
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  MapPin,
  Plus,
  Power,
  XCircle,
} from "lucide-react";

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
    const key = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    if (!key || name.length < 2) return setError("Enter a valid city name.");
    setBusy("add");
    try {
      setCities(await addServiceCity(key, name));
      setNewName("");
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not add the city.");
    } finally {
      setBusy(null);
    }
  }

  async function showProperties(city: ServiceCity) {
    if (expanded === city.key) {
      setExpanded(null);
      return;
    }
    setExpanded(city.key);
    if (properties[city.key]) return;
    try {
      const rows = await getCityProperties(city.key);
      setProperties((current) => ({ ...current, [city.key]: rows }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load properties.");
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-800 border border-amber-200/80">
            Market Expansion
          </span>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs font-medium text-slate-500">Service Coverage</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Service Cities
        </h1>
        <p className="mt-1 text-xs text-slate-500 max-w-2xl">
          Enable cities one at a time as StayCo expands. Disabled cities are hidden from homepage
          destination cards and search autocomplete.
        </p>
      </div>

      {/* Add City Form */}
      <form onSubmit={addCity} className="flex max-w-xl gap-2.5">
        <input
          aria-label="New city name"
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          placeholder="Add a new city, e.g. Hyderabad, Goa, Ooty"
          className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
        />
        <button
          type="submit"
          disabled={busy === "add"}
          className="inline-flex min-h-[40px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-60 active:scale-98"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{busy === "add" ? "Adding..." : "Add city"}</span>
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Cities List Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          <span>City / Slug</span>
          <span>Availability Status</span>
        </div>

        {loading ? (
          <p className="p-8 text-center text-xs text-slate-500">Loading service cities...</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {cities.map((city) => (
              <div key={city.key} className="transition-colors hover:bg-slate-50/50">
                <div className="flex items-center justify-between gap-4 px-5 py-4">
                  <button
                    type="button"
                    onClick={() => void showProperties(city)}
                    className="flex-1 text-left group"
                  >
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-[#1b2e4b]" />
                      <span className="text-sm font-bold text-slate-900 group-hover:text-[#1b2e4b]">
                        {city.name}
                      </span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                          expanded === city.key ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                    <p className="mt-1 text-[11px] font-mono text-slate-400">
                      /{city.key} ·{" "}
                      <span className="font-sans font-semibold text-slate-600">
                        {properties[city.key]
                          ? `${properties[city.key].length} properties`
                          : "Click to inspect properties"}
                      </span>
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggle(city)}
                    disabled={busy === city.key}
                    aria-pressed={city.enabled}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                      city.enabled
                        ? "border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                        : "border border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <Power className="h-3 w-3" />
                    <span>
                      {busy === city.key ? "Saving..." : city.enabled ? "Active" : "Disabled"}
                    </span>
                  </button>
                </div>

                {expanded === city.key && (
                  <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 text-xs">
                    {!properties[city.key] ? (
                      <p className="text-slate-500">Loading city properties...</p>
                    ) : properties[city.key].length ? (
                      <div className="space-y-1.5">
                        {properties[city.key].map((property) => (
                          <div
                            key={property.id}
                            className="flex items-center justify-between rounded-lg bg-white p-2.5 border border-slate-100"
                          >
                            <span className="font-semibold text-slate-800">{property.name}</span>
                            <span className="text-[11px] text-slate-500">
                              {property.city} ·{" "}
                              <span
                                className={`font-semibold ${
                                  property.published ? "text-emerald-700" : "text-amber-700"
                                }`}
                              >
                                {property.published ? "Published" : "Draft"}
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-500">No properties found in this city.</p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default AdminServiceCitiesPage;
