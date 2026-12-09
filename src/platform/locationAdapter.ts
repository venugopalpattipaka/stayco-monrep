import { Geolocation } from "@capacitor/geolocation";
import { isNativePlatform } from "./runtime";

export type GeoCoordinates = {
  latitude: number;
  longitude: number;
};

export type GeoPositionOptions = {
  enableHighAccuracy?: boolean;
  timeout?: number;
  maximumAge?: number;
};

/**
 * Retrieves current device coordinates.
 * On native Android/iOS, ensures OS location permissions are checked/requested first
 * via @capacitor/geolocation before calling getCurrentPosition.
 * On web browsers, preserves standard navigator.geolocation behavior.
 */
export async function getCurrentCoordinates(
  options: GeoPositionOptions = { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
): Promise<GeoCoordinates> {
  if (isNativePlatform()) {
    const status = await Geolocation.checkPermissions();
    if (status.location !== "granted" && status.coarseLocation !== "granted") {
      const requested = await Geolocation.requestPermissions();
      if (requested.location !== "granted" && requested.coarseLocation !== "granted") {
        throw new Error("Location permission was denied.");
      }
    }
    const position = await Geolocation.getCurrentPosition({
      enableHighAccuracy: Boolean(options.enableHighAccuracy),
      timeout: options.timeout ?? 10000,
      maximumAge: options.maximumAge ?? 0,
    });
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    };
  }

  if (typeof navigator === "undefined" || !navigator.geolocation) {
    throw new Error("Location services are unavailable.");
  }

  return new Promise<GeoCoordinates>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }),
      (error) => reject(new Error(error.message || "Could not access your location.")),
      options,
    );
  });
}
