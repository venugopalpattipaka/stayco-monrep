import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "@/lib/firebase";

export type ServiceCity = {
  key: string;
  name: string;
  enabled: boolean;
  order: number;
};
export type ServiceCityProperty = {
  id: string;
  name: string;
  city: string;
  state: string;
  status: string;
  published: boolean;
};

export const fallbackServiceCities: ServiceCity[] = [
  { key: "rajasthan", name: "Rajasthan", enabled: true, order: 0 },
  { key: "telangana", name: "Telangana", enabled: true, order: 1 },
  { key: "goa", name: "Goa", enabled: true, order: 2 },
  { key: "kerala", name: "Kerala", enabled: true, order: 3 },
];

type ServiceCityResponse = { cities: ServiceCity[] };
const SERVICE_CITIES_CACHE_KEY = "stayco_enabled_service_cities_v1";
const SERVICE_CITIES_TTL_MS = 120_000;
let enabledCitiesCache: { expiresAt: number; cities: ServiceCity[] } | null = null;
let enabledCitiesInflight: Promise<ServiceCity[]> | null = null;

function readSessionCitiesCache(): ServiceCity[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(SERVICE_CITIES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { expiresAt?: number; cities?: ServiceCity[] };
    if (
      parsed &&
      typeof parsed.expiresAt === "number" &&
      parsed.expiresAt > Date.now() &&
      Array.isArray(parsed.cities)
    ) {
      return parsed.cities;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeSessionCitiesCache(cities: ServiceCity[]) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(
      SERVICE_CITIES_CACHE_KEY,
      JSON.stringify({ expiresAt: Date.now() + SERVICE_CITIES_TTL_MS, cities }),
    );
  } catch {
    // ignore storage errors
  }
}

export function clearServiceCitiesCache() {
  enabledCitiesCache = null;
  if (typeof window !== "undefined") {
    try {
      sessionStorage.removeItem(SERVICE_CITIES_CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

export async function getServiceCities() {
  if (!firebaseFunctions) return fallbackServiceCities;
  const result = await httpsCallable<{ action: "list" }, ServiceCityResponse>(
    firebaseFunctions,
    "serviceCities",
  )({ action: "list" });
  return result.data.cities;
}

export async function getEnabledServiceCities() {
  if (!firebaseFunctions) return fallbackServiceCities;
  if (enabledCitiesCache && enabledCitiesCache.expiresAt > Date.now()) return enabledCitiesCache.cities;
  const sessionCached = readSessionCitiesCache();
  if (sessionCached) {
    enabledCitiesCache = { cities: sessionCached, expiresAt: Date.now() + SERVICE_CITIES_TTL_MS };
    return sessionCached;
  }
  if (enabledCitiesInflight) return enabledCitiesInflight;

  const request = httpsCallable<{ action: "public" }, ServiceCityResponse>(
    firebaseFunctions,
    "serviceCities",
  )({ action: "public" })
    .then((result) => {
      const cities = [...result.data.cities].sort((a, b) => a.order - b.order);
      enabledCitiesCache = { cities, expiresAt: Date.now() + SERVICE_CITIES_TTL_MS };
      writeSessionCitiesCache(cities);
      return cities;
    })
    .finally(() => {
      enabledCitiesInflight = null;
    });

  enabledCitiesInflight = request;
  return request;
}

export async function setServiceCityEnabled(key: string, enabled: boolean) {
  if (!firebaseFunctions) throw new Error("Service city settings are unavailable.");
  const result = await httpsCallable<
    { action: "set"; key: string; enabled: boolean },
    ServiceCityResponse
  >(firebaseFunctions, "serviceCities")({ action: "set", key, enabled });
  clearServiceCitiesCache();
  return result.data.cities;
}

export async function addServiceCity(key: string, name: string) {
  if (!firebaseFunctions) throw new Error("Service city settings are unavailable.");
  const result = await httpsCallable<{ action: "add"; key: string; name: string }, ServiceCityResponse>(
    firebaseFunctions,
    "serviceCities",
  )({ action: "add", key, name });
  clearServiceCitiesCache();
  return result.data.cities;
}

export async function getCityProperties(key: string) {
  if (!firebaseFunctions) throw new Error("Service city properties are unavailable.");
  const result = await httpsCallable<
    { action: "properties"; key: string },
    ServiceCityResponse & { properties: ServiceCityProperty[] }
  >(firebaseFunctions, "serviceCities")({ action: "properties", key });
  return result.data.properties;
}
