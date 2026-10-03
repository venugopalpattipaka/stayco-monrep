import type { Property } from "@/types/property";

export type Coordinates = {
  latitude: number;
  longitude: number;
};

const knownLocations: Record<string, Coordinates> = {
  alibaug: { latitude: 18.6414, longitude: 72.8722 },
  assagao: { latitude: 15.5736, longitude: 73.7898 },
  coorg: { latitude: 12.3375, longitude: 75.8069 },
  goa: { latitude: 15.2993, longitude: 74.124 },
  hanamkonda: { latitude: 17.9999, longitude: 79.5781 },
  hyderabad: { latitude: 17.385, longitude: 78.4867 },
  jaipur: { latitude: 26.9124, longitude: 75.7873 },
  kazipet: { latitude: 17.9689, longitude: 79.5941 },
  manali: { latitude: 32.2396, longitude: 77.1887 },
  udaipur: { latitude: 24.5854, longitude: 73.7125 },
  warangal: { latitude: 17.9689, longitude: 79.5941 },
};

const destinationAliases: Record<string, string[]> = {
  hanamkonda: ["hanamkonda", "warangal", "kazipet"],
  kazipet: ["kazipet", "hanamkonda", "warangal"],
  warangal: ["warangal", "hanamkonda", "kazipet"],
};

export function distanceInKm(from: Coordinates, to: Coordinates) {
  const earthRadiusKm = 6371;
  const latitudeDelta = ((to.latitude - from.latitude) * Math.PI) / 180;
  const longitudeDelta = ((to.longitude - from.longitude) * Math.PI) / 180;
  const latitude = (from.latitude * Math.PI) / 180;
  const targetLatitude = (to.latitude * Math.PI) / 180;
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.sin(longitudeDelta / 2) ** 2 * Math.cos(latitude) * Math.cos(targetLatitude);
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

export function propertyCoordinates(property: Property): Coordinates | null {
  if (Number.isFinite(property.latitude) && Number.isFinite(property.longitude)) {
    return { latitude: property.latitude!, longitude: property.longitude! };
  }
  const link = property.googleMapsLink ?? "";
  const linkMatch =
    link.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) ??
    link.match(/[?&](?:q|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) ??
    link.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (linkMatch) {
    const latitude = Number(linkMatch[1]);
    const longitude = Number(linkMatch[2]);
    if (
      Number.isFinite(latitude) &&
      Math.abs(latitude) <= 90 &&
      Number.isFinite(longitude) &&
      Math.abs(longitude) <= 180
    )
      return { latitude, longitude };
  }
  const location = `${property.region} ${property.location}`.toLowerCase();
  const key = Object.keys(knownLocations).find((name) => location.includes(name));
  return key ? knownLocations[key] : null;
}

export function matchesDestination(property: Property, destination: string) {
  const query = destination.trim().toLowerCase();
  if (!query) return false;
  const aliasKey = Object.keys(destinationAliases).find((key) => query.includes(key));
  const aliases = aliasKey ? destinationAliases[aliasKey] : [query];
  const propertyText = [property.title, property.location, property.publicLocation, property.region]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return aliases.some((alias) => propertyText.includes(alias));
}

export function sortByDistance(properties: Property[], origin: Coordinates) {
  return properties
    .map((property) => {
      const coordinates = propertyCoordinates(property);
      return {
        property,
        distanceKm: coordinates ? distanceInKm(origin, coordinates) : Number.POSITIVE_INFINITY,
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .map(({ property, distanceKm }) => ({
      ...property,
      ...(Number.isFinite(distanceKm) ? { distanceKm: Math.round(distanceKm * 10) / 10 } : {}),
    }));
}

export async function geocodeDestination(destination: string): Promise<Coordinates | null> {
  const query = destination.trim().toLowerCase();
  const known = Object.keys(knownLocations).find((name) => query.includes(name));
  if (known) return knownLocations[known];
  if (!query || typeof fetch !== "function") return null;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&q=${encodeURIComponent(destination)}`,
      { headers: { Accept: "application/json" }, signal: controller.signal },
    );
    if (!response.ok) return null;
    const results = (await response.json()) as Array<{ lat?: string; lon?: string }>;
    const latitude = Number(results[0]?.lat);
    const longitude = Number(results[0]?.lon);
    return Number.isFinite(latitude) && Number.isFinite(longitude)
      ? { latitude, longitude }
      : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}
