import { useEffect, useRef } from "react";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";

export default function GuestLocationMap({
  latitude,
  longitude,
  title,
  zoom = 13,
}: {
  latitude: number;
  longitude: number;
  title: string;
  zoom?: number;
}) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current, { scrollWheelZoom: false, attributionControl: true }).setView(
      [latitude, longitude],
      zoom,
    );
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    const marker = L.marker([latitude, longitude], {
      title,
      alt: title,
      icon: L.divIcon({
        className: "",
        html: '<span style="display:block;width:28px;height:28px;border:3px solid white;border-radius:50% 50% 50% 0;background:#20304f;box-shadow:0 2px 8px #0008;transform:rotate(-45deg)"><span style="display:block;width:8px;height:8px;margin:7px;border-radius:50%;background:white"></span></span>',
        iconSize: [28, 28],
        iconAnchor: [14, 28],
      }),
    }).addTo(map);
    marker.bindTooltip(title, { direction: "top", offset: [0, -24] });
    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => map.invalidateSize());
    resizeObserver?.observe(container.current);
    return () => {
      resizeObserver?.disconnect();
      map.remove();
    };
  }, [latitude, longitude, title, zoom]);

  return <div ref={container} aria-label={`Map location: ${title}`} role="img" className="h-full w-full" />;
}
