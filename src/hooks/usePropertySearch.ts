import { publicPropertyRepository } from "@/services/propertyService";
import {
  distanceInKm,
  geocodeDestination,
  matchesDestination,
  propertyCoordinates,
  sortByDistance,
  type Coordinates,
} from "@/services/locationSearch";
import type { Property, SearchFilters } from "@/types/property";
import { withCommission } from "@/utils/format";
import { validateSearchDateRange } from "@/services/availabilityService";
import { getCurrentCoordinates, isNativePlatform } from "@/platform";
import { useEffect, useRef, useState } from "react";

import type { DocumentSnapshot } from "firebase/firestore";

type SearchState = {
  data: Property[];
  error: string | null;
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  notice: string | null;
  blockedCount: number;
  blockedProperties: { id: string; title: string; location: string }[];
};
const initialState: SearchState = {
  data: [],
  error: null,
  isLoading: true,
  isLoadingMore: false,
  hasMore: false,
  notice: null,
  blockedCount: 0,
  blockedProperties: [],
};

const nearbyKeywordRadiusKm = 50;
const nearbyFallbackRadiusKm = 100;
const searchCacheTtlMs = 15_000;
const searchTimeoutMs = 15_000;

const searchCache = new Map<
  string,
  {
    expiresAt: number;
    promise: ReturnType<typeof publicPropertyRepository.search>;
  }
>();

function searchKey(filters: SearchFilters) {
  return JSON.stringify({
    destination: filters.destination.trim().toLowerCase(),
    checkIn: filters.checkIn,
    checkOut: filters.checkOut,
    guests: filters.guests,
    types: [...filters.types].sort(),
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    bedrooms: filters.bedrooms,
    bathrooms: filters.bathrooms,
    starRatings: [...filters.starRatings].sort(),
    reviewScores: [...filters.reviewScores].sort(),
    amenities: [...filters.amenities].sort(),
    instantBook: filters.instantBook,
    sort: filters.sort,
  });
}

export function invalidatePropertySearchCache() {
  searchCache.clear();
}

function cachedSearch(filters: SearchFilters) {
  // Never serve stale cached availability when date filters are active
  if (filters.checkIn && filters.checkOut) {
    return publicPropertyRepository.search(filters);
  }
  const key = searchKey(filters);
  const now = Date.now();
  const cached = searchCache.get(key);
  if (cached && cached.expiresAt > now) return cached.promise;

  const promise = publicPropertyRepository.search(filters).catch((error) => {
    searchCache.delete(key);
    throw error;
  });
  searchCache.set(key, { expiresAt: now + searchCacheTtlMs, promise });

  // Keep the in-memory cache bounded during long-lived sessions.
  if (searchCache.size > 30) {
    for (const [entryKey, entry] of searchCache) {
      if (entry.expiresAt <= now || entryKey !== key) {
        searchCache.delete(entryKey);
        if (searchCache.size <= 20) break;
      }
    }
  }
  return promise;
}

function withSearchTimeout<T>(promise: Promise<T>) {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise.finally(() => {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    }),
    new Promise<T>((_, reject) => {
      timeoutId = setTimeout(
        () => reject(new Error("Search is taking longer than expected. Please try again.")),
        searchTimeoutMs,
      );
    }),
  ]);
}

export function usePropertySearch(filters: SearchFilters) {
  const [state, setState] = useState<SearchState>(initialState);
  const [guestCoordinates, setGuestCoordinates] = useState<Coordinates | null>(null);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const locationRequest = useRef(0);
  const cursorRef = useRef<DocumentSnapshot | null>(null);
  const itemsRef = useRef<Map<string, Property>>(new Map());

  useEffect(() => {
    const request = ++locationRequest.current;
    if (filters.destination.trim() || (!isNativePlatform() && !navigator.geolocation)) {
      setGuestCoordinates(null);
      setLocationMessage(filters.destination.trim() ? null : "Location services are unavailable.");
      return;
    }
    setLocationMessage("Allow location access to show stays near you.");
    void getCurrentCoordinates({ enableHighAccuracy: false, maximumAge: 600000, timeout: 3000 })
      .then((coords) => {
        if (request !== locationRequest.current) return;
        setGuestCoordinates({
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
        setLocationMessage("Showing stays closest to your location.");
      })
      .catch(() => {
        if (request !== locationRequest.current) return;
        setGuestCoordinates(null);
        setLocationMessage("Location access was not granted. Showing all destinations.");
      });
  }, [filters.destination]);

  useEffect(() => {
    let active = true;
    const dateError = validateSearchDateRange(filters.checkIn, filters.checkOut);
    if (dateError || (filters.guests !== null && (!Number.isInteger(filters.guests) || filters.guests < 1))) {
      setState({
        data: [],
        error: dateError ?? "Guest count must be at least one.",
        isLoading: false,
        isLoadingMore: false,
        hasMore: false,
        notice: null,
        blockedCount: 0,
        blockedProperties: [],
      });
      return () => {
        active = false;
      };
    }
    cursorRef.current = null;
    itemsRef.current = new Map();
    setState((current) => ({ ...current, isLoading: true, isLoadingMore: false, error: null }));
    const load = async () => {
      const items = itemsRef.current;
      const startedAt = performance.now();
      const result = await withSearchTimeout(cachedSearch(filters));
      console.info("[search.performance]", {
        durationMs: Math.round(performance.now() - startedAt),
        candidateProperties: result.items.length,
        hasDates: Boolean(filters.checkIn && filters.checkOut),
        blockedCount: result.blockedCount ?? 0,
      });
      if (!active) return;
      cursorRef.current = result.cursor ?? null;
      result.items.forEach((item) => items.set(item.id, item));
      const candidates = [...items.values()];
      const destination = filters.destination.trim();
      let data = candidates;
      let notice: string | null = null;
      const blockedProps = result.blockedProperties ?? [];
      const blockedCount = result.blockedCount ?? 0;

      if (destination) {
        const keywordMatches = candidates.filter((property) =>
          matchesDestination(property, destination),
        );
        const keywordAnchor = keywordMatches
          .map(propertyCoordinates)
          .find((coordinates): coordinates is Coordinates => coordinates !== null);
        const anchor = keywordAnchor ?? (await geocodeDestination(destination));
        if (keywordMatches.length) {
          const nearby = anchor
            ? sortByDistance(
                candidates.filter(
                  (property) =>
                    !matchesDestination(property, destination) &&
                    propertyCoordinates(property) &&
                    distanceInKm(anchor, propertyCoordinates(property)!) <= nearbyKeywordRadiusKm,
                ),
                anchor,
              )
            : [];
          data = [...keywordMatches, ...nearby];
        } else if (anchor) {
          data = sortByDistance(
            candidates.filter((property) => {
              const coordinates = propertyCoordinates(property);
              return coordinates && distanceInKm(anchor, coordinates) <= nearbyFallbackRadiusKm;
            }),
            anchor,
          );
          notice = `No stays in ${destination},`;
        } else {
          data = [];
          notice = `No properties found in ${destination}, and nearby destinations could not be located.`;
        }
      } else if (filters.sort === "price-low") {
        data.sort(
          (a, b) =>
            withCommission(a.pricePerNight, a.serviceFeePercent) -
            withCommission(b.pricePerNight, b.serviceFeePercent),
        );
      } else if (filters.sort === "price-high") {
        data.sort(
          (a, b) =>
            withCommission(b.pricePerNight, b.serviceFeePercent) -
            withCommission(a.pricePerNight, a.serviceFeePercent),
        );
      }

      // If dates were searched and 0 available stays were returned:
      // Check if candidate properties were blocked so we can explain WHY to the user.
      if (data.length === 0 && filters.checkIn && filters.checkOut && blockedCount > 0) {
        const blockedTarget = blockedProps.find((p) =>
          destination ? p.title.toLowerCase().includes(destination.toLowerCase()) || p.location.toLowerCase().includes(destination.toLowerCase()) : false,
        ) || blockedProps[0];

        if (blockedTarget && destination) {
          notice = `"${blockedTarget.title}" is not available for ${filters.checkIn} to ${filters.checkOut} because these dates are already booked or blocked by the host.`;
        } else {
          notice = `Stays are not available or already blocked for ${filters.checkIn} to ${filters.checkOut}.`;
        }
      }

      if (active)
        setState({
          data,
          error: null,
          isLoading: false,
          isLoadingMore: false,
          hasMore: Boolean(result.cursor) && data.length > 0,
          notice,
          blockedCount,
          blockedProperties: blockedProps,
        });
    };
    load().catch((error: unknown) => {
      if (active)
        setState({
          data: [],
          error:
            error instanceof Error ? error.message : "Something went wrong while loading stays.",
          isLoading: false,
          isLoadingMore: false,
          hasMore: false,
          notice: null,
          blockedCount: 0,
          blockedProperties: [],
        });
    });
    return () => {
      active = false;
    };
  }, [filters]);

  const sortedData =
    !filters.destination.trim() && filters.sort === "recommended" && guestCoordinates
      ? sortByDistance(state.data, guestCoordinates)
      : state.data;

  const loadMore = async () => {
    const currentCursor = cursorRef.current;
    if (!currentCursor || state.isLoadingMore || state.isLoading) return;
    setState((prev) => ({ ...prev, isLoadingMore: true }));
    try {
      const nextPage = await withSearchTimeout(publicPropertyRepository.search(filters, currentCursor));
      cursorRef.current = nextPage.cursor ?? null;
      nextPage.items.forEach((item) => itemsRef.current.set(item.id, item));
      const merged = [...itemsRef.current.values()];
      setState((prev) => ({
        ...prev,
        data: merged,
        isLoadingMore: false,
        hasMore: Boolean(nextPage.cursor),
      }));
    } catch {
      setState((prev) => ({ ...prev, isLoadingMore: false }));
    }
  };

  return { ...state, data: sortedData, locationMessage, loadMore };
}
