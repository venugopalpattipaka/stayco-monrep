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
let enabledCitiesCache: { expiresAt: number; cities: ServiceCity[] } | null = null;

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
  const result = await httpsCallable<{ action: "public" }, ServiceCityResponse>(
    firebaseFunctions,
    "serviceCities",
  )({ action: "public" });
  const cities = result.data.cities.sort((a, b) => a.order - b.order);
  enabledCitiesCache = { cities, expiresAt: Date.now() + 30_000 };
  return cities;
}

export async function setServiceCityEnabled(key: string, enabled: boolean) {
  if (!firebaseFunctions) throw new Error("Service city settings are unavailable.");
  const result = await httpsCallable<
    { action: "set"; key: string; enabled: boolean },
    ServiceCityResponse
  >(firebaseFunctions, "serviceCities")({ action: "set", key, enabled });
  return result.data.cities;
}

export async function addServiceCity(key: string, name: string) {
  if (!firebaseFunctions) throw new Error("Service city settings are unavailable.");
  const result = await httpsCallable<{ action: "add"; key: string; name: string }, ServiceCityResponse>(
    firebaseFunctions,
    "serviceCities",
  )({ action: "add", key, name });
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
