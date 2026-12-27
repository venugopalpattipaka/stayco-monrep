import { useEffect, useRef, useState } from "react";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getCurrentCoordinates, isNativePlatform } from "@/platform";
import {
  isValidWorldCoordinatePair,
  isWithinIndia,
  validateIndiaCoordinates,
} from "../../functions/src/domain/indiaLocation";

type Coordinates = { latitude: number | null; longitude: number | null };

export function validCoordinates(latitude: unknown, longitude: unknown): boolean {
  return isValidWorldCoordinatePair(latitude, longitude);
}

export function validIndiaCoordinates(latitude: unknown, longitude: unknown): boolean {
  return (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    isWithinIndia(latitude, longitude)
  );
}

const INDIA_MAP_BOUNDS: L.LatLngBoundsExpression = [
  [5.5, 66.5],
  [38.0, 99.0],
];

type NominatimSearchResult = {
  display_name?: string;
  lat?: string;
  lon?: string;
};

export default function HostLocationPicker({
  latitude,
  longitude,
  onChange,
}: Coordinates & { onChange: (value: Coordinates) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const change = useRef(onChange);
  const latestValidCoords = useRef<Coordinates>({ latitude, longitude });
  const locationRequest = useRef(0);
  const reverseRequest = useRef(0);
  const [error, setError] = useState("");
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<
    Array<{ label: string; latitude: number; longitude: number }>
  >([]);
  const [resolvedAddress, setResolvedAddress] = useState("");
  const [latInput, setLatInput] = useState("");
  const [lngInput, setLngInput] = useState("");

  useEffect(() => {
    change.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (validIndiaCoordinates(latitude, longitude)) {
      latestValidCoords.current = { latitude, longitude };
    }
  }, [latitude, longitude]);

  const reverseGeocodeIndia = (lat: number, lng: number) => {
    const req = ++reverseRequest.current;
    if (typeof fetch === "undefined") return;
    void fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
        lat,
      )}&lon=${encodeURIComponent(lng)}&zoom=14&addressdetails=1`,
      { headers: { Accept: "application/json" } },
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { display_name?: string } | null) => {
        if (req !== reverseRequest.current) return;
        setResolvedAddress(typeof data?.display_name === "string" ? data.display_name : "");
      })
      .catch(() => {
        if (req !== reverseRequest.current) return;
        setResolvedAddress("");
      });
  };

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, {
      scrollWheelZoom: false,
      minZoom: 4,
      maxBounds: INDIA_MAP_BOUNDS,
      maxBoundsViscosity: 0.7,
    }).setView([22.5, 79], 5);
    map.current = instance;
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(instance);
    tiles.on("tileerror", () =>
      setError("Map tiles could not load. You can still enter Indian coordinates below."),
    );
    instance.on("click", (event: L.LeafletMouseEvent) => {
      const point = event.latlng.wrap();
      locationRequest.current += 1;
      setLocating(false);
      const check = validateIndiaCoordinates(point.lat, point.lng);
      if (!check.valid) {
        setError(check.message);
        return;
      }
      setError("");
      change.current({ latitude: check.latitude, longitude: check.longitude });
      reverseGeocodeIndia(check.latitude, check.longitude);
    });
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => instance.invalidateSize());
    observer?.observe(container.current);
    return () => {
      locationRequest.current += 1;
      reverseRequest.current += 1;
      observer?.disconnect();
      instance.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  useEffect(() => {
    setLatInput(latitude == null ? "" : String(latitude));
    setLngInput(longitude == null ? "" : String(longitude));
    const instance = map.current;
    if (!instance) return;
    if (!validIndiaCoordinates(latitude, longitude)) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    const point: L.LatLngTuple = [latitude!, longitude!];
    if (!marker.current) {
      marker.current = L.marker(point, {
        draggable: true,
        title: "Property location: drag to adjust",
        alt: "Property location pin",
        icon: L.divIcon({
          className: "",
          html: '<span style="display:block;width:24px;height:24px;border:3px solid white;border-radius:50%;background:#20304f;box-shadow:0 2px 8px #0008"></span>',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
      }).addTo(instance);
      marker.current.on("dragend", () => {
        const dropped = marker.current!.getLatLng().wrap();
        locationRequest.current += 1;
        setLocating(false);
        const check = validateIndiaCoordinates(dropped.lat, dropped.lng);
        if (!check.valid) {
          setError(check.message);
          const prev = latestValidCoords.current;
          if (validIndiaCoordinates(prev.latitude, prev.longitude)) {
            marker.current?.setLatLng([prev.latitude!, prev.longitude!]);
          }
          return;
        }
        setError("");
        change.current({ latitude: check.latitude, longitude: check.longitude });
        reverseGeocodeIndia(check.latitude, check.longitude);
      });
    } else marker.current.setLatLng(point);
    instance.setView(point, Math.max(instance.getZoom(), 15));
  }, [latitude, longitude]);

  const locate = () => {
    if (!isNativePlatform() && !navigator.geolocation) {
      setError("Location is unavailable. Place the pin manually or enter Indian coordinates.");
      return;
    }
    const request = ++locationRequest.current;
    setLocating(true);
    setError("");
    void getCurrentCoordinates({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
      .then((coords) => {
        if (request !== locationRequest.current) return;
        setLocating(false);
        const check = validateIndiaCoordinates(coords.latitude, coords.longitude);
        if (!check.valid) {
          setError(check.message);
          return;
        }
        setError("");
        change.current({
          latitude: check.latitude,
          longitude: check.longitude,
        });
        reverseGeocodeIndia(check.latitude, check.longitude);
      })
      .catch(() => {
        if (request !== locationRequest.current) return;
        setLocating(false);
        setError(
          "Could not access your location. Allow location access or place the pin manually.",
        );
      });
  };

  const searchIndianAddress = async () => {
    const query = searchQuery.trim();
    if (!query || searching || typeof fetch === "undefined") return;
    setSearching(true);
    setError("");
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(
          query,
        )}`,
        { headers: { Accept: "application/json" } },
      );
      if (!response.ok) throw new Error("Search unavailable");
      const raw = (await response.json()) as NominatimSearchResult[];
      const matches = (Array.isArray(raw) ? raw : [])
        .map((item) => {
          const lat = Number(item.lat);
          const lng = Number(item.lon);
          const check = validateIndiaCoordinates(lat, lng);
          return check.valid && item.display_name
            ? { label: item.display_name, latitude: check.latitude, longitude: check.longitude }
            : null;
        })
        .filter((item): item is { label: string; latitude: number; longitude: number } =>
          Boolean(item),
        );
      setSearchResults(matches);
      if (!matches.length) {
        setError("No matching Indian address found. Try a nearby city or pin directly on the map.");
      }
    } catch {
      setError("Address search is temporarily unavailable. Place the pin on the map or enter coordinates.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="mt-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
          Pin your property location (India)
        </h3>
        <button
          type="button"
          onClick={locate}
          disabled={locating}
          className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
        >
          {locating ? "Locating..." : "Use my current location"}
        </button>
      </div>
      <p className="text-xs text-slate-500">
        Search an Indian address, tap the map to place a pin within India, or enter latitude and
        longitude. Drag the pin to the property entrance.
      </p>

      {/* Indian Address Search */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            aria-label="Search property address in India"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void searchIndianAddress();
              }
            }}
            placeholder="Search Indian address or locality (e.g. Banjara Hills, Hyderabad)"
            className="min-h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          />
          <button
            type="button"
            disabled={searching || !searchQuery.trim()}
            onClick={() => void searchIndianAddress()}
            className="min-h-10 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {searching ? "Searching..." : "Find location"}
          </button>
        </div>
        {searchResults.length > 0 ? (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-xs shadow-xs">
            {searchResults.map((result) => (
              <li key={`${result.latitude},${result.longitude}`}>
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setResolvedAddress(result.label);
                    setSearchResults([]);
                    onChange({ latitude: result.latitude, longitude: result.longitude });
                  }}
                  className="block w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50"
                >
                  {result.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div
        ref={container}
        role="region"
        aria-label="Property location map"
        className="relative isolate z-0 h-72 w-full rounded-2xl border border-slate-300 sm:h-80"
      />
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex-1 text-xs font-semibold text-slate-700">
          Latitude
          <input
            type="text"
            inputMode="decimal"
            placeholder="e.g. 17.3850"
            value={latInput}
            onChange={(event) => setLatInput(event.target.value)}
            className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          />
        </label>
        <label className="flex-1 text-xs font-semibold text-slate-700">
          Longitude
          <input
            type="text"
            inputMode="decimal"
            placeholder="e.g. 78.4867"
            value={lngInput}
            onChange={(event) => setLngInput(event.target.value)}
            className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          />
        </label>
        <button
          type="button"
          className="min-h-10 rounded-xl bg-[#1b2e4b] px-3.5 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          onClick={() => {
            const check = validateIndiaCoordinates(latInput, lngInput);
            if (!check.valid) {
              setError(check.message);
              return;
            }
            locationRequest.current += 1;
            setLocating(false);
            setError("");
            onChange({ latitude: check.latitude, longitude: check.longitude });
            reverseGeocodeIndia(check.latitude, check.longitude);
          }}
        >
          Set pin
        </button>
        <button
          type="button"
          className="min-h-10 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          onClick={() => {
            locationRequest.current += 1;
            setLocating(false);
            setError("");
            setResolvedAddress("");
            onChange({ latitude: null, longitude: null });
          }}
        >
          Clear pin
        </button>
      </div>
      <p role="status" className="text-xs">
        {validIndiaCoordinates(latitude, longitude)
          ? `Selected: ${latitude!.toFixed(6)}, ${longitude!.toFixed(6)}${
              resolvedAddress ? ` — ${resolvedAddress}` : ""
            }. Submit the form to save this pin.`
          : "No pin selected. Pan and zoom to your Indian property or enter coordinates."}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
