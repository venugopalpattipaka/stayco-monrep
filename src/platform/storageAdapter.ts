import { Preferences } from "@capacitor/preferences";
import { isNativePlatform } from "./runtime";

/**
 * Reads a transient value synchronously from sessionStorage/localStorage (browser-safe),
 * and optionally hydrates asynchronously from native Capacitor Preferences when WebView
 * sessionStorage is reclaimed by the OS during app switching (e.g., UPI/OTP flows).
 */
export function getSessionMirror(key: string): string | null {
  try {
    if (typeof sessionStorage !== "undefined") {
      const s = sessionStorage.getItem(key);
      if (s !== null) return s;
    }
    if (isNativePlatform() && typeof localStorage !== "undefined") {
      return localStorage.getItem(key);
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function setSessionMirror(key: string, value: string): void {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(key, value);
    }
    if (isNativePlatform()) {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(key, value);
      }
      void Preferences.set({ key, value }).catch(() => undefined);
    }
  } catch {
    // ignore storage errors
  }
}

export function removeSessionMirror(key: string): void {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem(key);
    }
    if (isNativePlatform()) {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(key);
      }
      void Preferences.remove({ key }).catch(() => undefined);
    }
  } catch {
    // ignore storage errors
  }
}

export async function readPersistentValue(key: string): Promise<string | null> {
  if (isNativePlatform()) {
    try {
      const { value } = await Preferences.get({ key });
      if (value !== null) return value;
    } catch {
      // fall through to localStorage
    }
  }
  try {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(key);
    }
  } catch {
    // ignore
  }
  return null;
}
