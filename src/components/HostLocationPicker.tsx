import { useEffect, useRef, useState } from "react";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getCurrentCoordinates, isNativePlatform } from "@/platform";

type Coordinates = { latitude: number | null; longitude: number | null };
export function validCoordinates(latitude: unknown, longitude: unknown): boolean {
  return (
    typeof latitude === "number" &&
    Number.isFinite(latitude) &&
    Math.abs(latitude) <= 90 &&
    typeof longitude === "number" &&
    Number.isFinite(longitude) &&
    Math.abs(longitude) <= 180
  );
}

export default function HostLocationPicker({
  latitude,
  longitude,
  onChange,
}: Coordinates & { onChange: (value: Coordinates) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const change = useRef(onChange);
  const locationRequest = useRef(0);
  const [error, setError] = useState("");
  const [locating, setLocating] = useState(false);
  const [latInput, setLatInput] = useState("");
  const [lngInput, setLngInput] = useState("");
  useEffect(() => {
    change.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, { scrollWheelZoom: false }).setView([22.5, 79], 5);
    map.current = instance;
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(instance);
    tiles.on("tileerror", () =>
      setError("Map tiles could not load. You can still enter coordinates below."),
    );
    instance.on("click", (event: L.LeafletMouseEvent) => {
      const point = event.latlng.wrap();
      locationRequest.current += 1;
      setLocating(false);
      if (validCoordinates(point.lat, point.lng))
        change.current({ latitude: point.lat, longitude: point.lng });
    });
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => instance.invalidateSize());
    observer?.observe(container.current);
    return () => {
      locationRequest.current += 1;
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
    if (!validCoordinates(latitude, longitude)) {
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
        const point = marker.current!.getLatLng().wrap();
        locationRequest.current += 1;
        setLocating(false);
        if (validCoordinates(point.lat, point.lng))
          change.current({ latitude: point.lat, longitude: point.lng });
      });
    } else marker.current.setLatLng(point);
    instance.setView(point, Math.max(instance.getZoom(), 15));
  }, [latitude, longitude]);

  const locate = () => {
    if (!isNativePlatform() && !navigator.geolocation) {
      setError("Location is unavailable. Place the pin manually or enter coordinates.");
      return;
    }
    const request = ++locationRequest.current;
    setLocating(true);
    setError("");
    void getCurrentCoordinates({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
      .then((coords) => {
        if (request !== locationRequest.current) return;
        setLocating(false);
        if (validCoordinates(coords.latitude, coords.longitude)) {
          change.current({
            latitude: coords.latitude,
            longitude: coords.longitude,
          });
        }
      })
      .catch(() => {
        if (request !== locationRequest.current) return;
        setLocating(false);
        setError(
          "Could not access your location. Allow location access or place the pin manually.",
        );
      });
  };

  return (
    <div className="mt-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">Pin your property location</h3>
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
        Zoom in and tap the map to place a pin, then drag it to the property entrance. Use current
        location only when you are at the property. This pin is saved with your private application
        for review, not published on the guest map.
      </p>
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
            type="number"
            min={-90}
            max={90}
            step="any"
            value={latInput}
            onChange={(event) => setLatInput(event.target.value)}
            className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          />
        </label>
        <label className="flex-1 text-xs font-semibold text-slate-700">
          Longitude
          <input
            type="number"
            min={-180}
            max={180}
            step="any"
            value={lngInput}
            onChange={(event) => setLngInput(event.target.value)}
            className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          />
        </label>
        <button
          type="button"
          className="min-h-10 rounded-xl bg-[#1b2e4b] px-3.5 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          onClick={() => {
            if (
              !latInput.trim() ||
              !lngInput.trim() ||
              !validCoordinates(Number(latInput), Number(lngInput))
            ) {
              setError("Enter a latitude from -90 to 90 and longitude from -180 to 180.");
              return;
            }
            locationRequest.current += 1;
            setLocating(false);
            setError("");
            onChange({ latitude: Number(latInput), longitude: Number(lngInput) });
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
            onChange({ latitude: null, longitude: null });
          }}
        >
          Clear pin
        </button>
      </div>
      <p role="status" className="text-xs">
        {validCoordinates(latitude, longitude)
          ? `Selected: ${latitude!.toFixed(6)}, ${longitude!.toFixed(6)}. Submit the form to save this pin.`
          : "No pin selected. Pan and zoom to your property or enter coordinates."}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
