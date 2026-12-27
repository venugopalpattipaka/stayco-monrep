import { properties } from "@/data/properties";
import { firestore, isFirebaseConfigured } from "@/lib/firebase";
import { getPropertiesAvailability, hasUnavailableNight } from "@/services/availabilityService";
import type { OwnerPropertyDraft } from "@/types/firestore";
import type { Property, SearchFilters } from "@/types/property";
import { withCommission } from "@/utils/format";
import { listAvailableProperties } from "@/services/individualBookingService";
import { fallbackServiceCities, getEnabledServiceCities } from "@/services/serviceCityService";
import { normalizePropertyAddOns } from "../../functions/src/domain/addOns";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type DocumentSnapshot,
  type QueryConstraint,
} from "firebase/firestore";

export type PropertySearchResult = {
  items: Property[];
  cursor: DocumentSnapshot | null;
  blockedCount?: number;
  blockedProperties?: { id: string; title: string; location: string }[];
};

export interface PropertyRepository {
  search(filters: SearchFilters, cursor?: DocumentSnapshot): Promise<PropertySearchResult>;
  getBySlug(slug: string): Promise<Property | null>;
  featured(limit: number): Promise<Property[]>;
  similar(property: Property, limit: number): Promise<Property[]>;
}

function readablePropertySlug(value: Record<string, unknown>, fallback: string) {
  const title = String(value.name ?? value.title ?? "").trim();
  const words = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .slice(0, 2);
  if (words.length) return words.join("").toLowerCase();
  const configuredSlug = typeof value.slug === "string" ? value.slug.trim() : "";
  return configuredSlug || fallback;
}
function normalizePropertySlug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}
function normalizeCategory(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function hasWeekendNight(checkIn: string, checkOut: string): boolean {
  if (!checkIn || !checkOut || checkOut <= checkIn) return false;
  for (
    let cursor = new Date(`${checkIn}T00:00:00Z`), end = new Date(`${checkOut}T00:00:00Z`);
    cursor < end;
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  ) {
    const day = cursor.getUTCDay();
    if (day === 5 || day === 6 || day === 0) return true;
  }
  return false;
}

function effectivePropertyPrices(property: Property, filters: SearchFilters): number[] {
  const weekendActive = hasWeekendNight(filters.checkIn, filters.checkOut);
  const candidates: number[] = [];
  if (property.units && property.units.length > 0) {
    for (const unit of property.units) {
      const base = withCommission(unit.pricePerNight, property.serviceFeePercent);
      if (base > 0) candidates.push(base);
      if (weekendActive && property.weekendPremium && property.weekendPremium > 0) {
        candidates.push(Math.round(base * (1 + property.weekendPremium / 100)));
      }
    }
  }
  const basePropPrice = withCommission(property.pricePerNight, property.serviceFeePercent);
  if (!candidates.length || basePropPrice > 0) {
    candidates.push(basePropPrice);
    if (weekendActive) {
      if (property.weekendNightlyRate && property.weekendNightlyRate > 0) {
        candidates.push(withCommission(property.weekendNightlyRate, property.serviceFeePercent));
      } else if (property.weekendPremium && property.weekendPremium > 0) {
        candidates.push(Math.round(basePropPrice * (1 + property.weekendPremium / 100)));
      }
    }
  }
  return candidates;
}

function matchesUnitOrPropertyCriteria(property: Property, filters: SearchFilters): boolean {
  const weekendActive = hasWeekendNight(filters.checkIn, filters.checkOut);
  const priceMatches = (price: number) =>
    (filters.minPrice === null || price >= filters.minPrice) &&
    (filters.maxPrice === null || price <= filters.maxPrice);

  if (property.units && property.units.length > 0) {
    // At least one bookable unit must satisfy bathrooms, bedrooms, and price range
    // (never sum bathrooms from separate independent units together).
    return property.units.some((unit) => {
      const unitBathrooms = Number(unit.bathrooms ?? property.bathrooms ?? 0);
      const unitBedrooms = Number(unit.bedrooms ?? property.bedrooms ?? 0);
      const unitPrice = withCommission(unit.pricePerNight, property.serviceFeePercent);
      const weekendUnitPrice =
        weekendActive && property.weekendPremium && property.weekendPremium > 0
          ? Math.round(unitPrice * (1 + property.weekendPremium / 100))
          : unitPrice;
      const unitMatchesPrice = priceMatches(unitPrice) || priceMatches(weekendUnitPrice);
      const unitMatchesBathrooms =
        !filters.bathrooms || (Number.isFinite(unitBathrooms) && unitBathrooms >= filters.bathrooms);
      const unitMatchesBedrooms =
        !filters.bedrooms || (Number.isFinite(unitBedrooms) && unitBedrooms >= filters.bedrooms);
      return unitMatchesPrice && unitMatchesBathrooms && unitMatchesBedrooms;
    });
  }

  const prices = effectivePropertyPrices(property, filters);
  const matchesPrice = prices.some(priceMatches);
  const matchesBathrooms =
    !filters.bathrooms || Number(property.bathrooms ?? 0) >= filters.bathrooms;
  const matchesBedrooms = !filters.bedrooms || Number(property.bedrooms ?? 0) >= filters.bedrooms;
  return matchesPrice && matchesBathrooms && matchesBedrooms;
}

export function matchesSearchFilters(property: Property, filters: SearchFilters) {
  return (
    (!filters.guests || property.guests >= filters.guests) &&
    (!filters.types.length ||
      filters.types.some((t) => normalizeCategory(t) === normalizeCategory(property.type))) &&
    matchesUnitOrPropertyCriteria(property, filters) &&
    (!filters.starRatings.length ||
      (property.starRating !== undefined &&
        filters.starRatings.includes(Math.round(property.starRating)))) &&
    (!filters.reviewScores.length ||
      (property.reviewScore !== undefined &&
        filters.reviewScores.some((score) => property.reviewScore! >= score))) &&
    filters.amenities.every((amenity) =>
      property.amenities.some(
        (a) =>
          a.toLowerCase() === amenity.toLowerCase() ||
          a.toLowerCase().includes(amenity.toLowerCase()) ||
          amenity.toLowerCase().includes(a.toLowerCase()),
      ),
    ) &&
    (!filters.instantBook || property.instantBook)
  );
}
const matches = matchesSearchFilters;
function sort(items: Property[], sortBy: SearchFilters["sort"]) {
  return sortBy === "price-low"
    ? [...items].sort(
        (a, b) =>
          withCommission(a.pricePerNight, a.serviceFeePercent) -
          withCommission(b.pricePerNight, b.serviceFeePercent),
      )
    : sortBy === "price-high"
      ? [...items].sort(
          (a, b) =>
            withCommission(b.pricePerNight, b.serviceFeePercent) -
            withCommission(a.pricePerNight, a.serviceFeePercent),
        )
      : items;
}
function normalizeLocationLabel(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed
    .split(",")
    .map((segment) =>
      segment
        .trim()
        .split(/\s+/)
        .map((word) =>
          word && word === word.toLowerCase() ? word.charAt(0).toUpperCase() + word.slice(1) : word,
        )
        .join(" "),
    )
    .filter(Boolean)
    .join(", ");
}

export function toProperty(
  id: string,
  value: OwnerPropertyDraft & Record<string, unknown>,
): Property {
  const rawImages = Array.isArray(value.images) ? value.images : [];
  const coverEntry = rawImages.find((image) => image?.isCover);
  const orderedImages = coverEntry
    ? [coverEntry, ...rawImages.filter((image) => image !== coverEntry)]
    : rawImages;
  const imageUrls = orderedImages.map((image) => image.url).filter(Boolean);
  const addressDetails =
    value.addressDetails && typeof value.addressDetails === "object"
      ? (value.addressDetails as Record<string, unknown>)
      : {};
  const city = String(value.city ?? addressDetails.city ?? value.location ?? "").trim();
  const state = String(value.state ?? addressDetails.state ?? "").trim();
  const latitude = Number(value.latitude ?? addressDetails.latitude);
  const longitude = Number(value.longitude ?? addressDetails.longitude);
  const units = Array.isArray(value.units)
    ? value.units.flatMap((unit) => {
        if (!unit || typeof unit !== "object") return [];
        const item = unit as Record<string, unknown>;
        const price = Number(item.pricePerNight);
        const maxGuests = Number(item.maxGuests);
        if (
          typeof item.name !== "string" ||
          !item.name.trim() ||
          !Number.isFinite(price) ||
          price <= 0 ||
          !Number.isInteger(maxGuests) ||
          maxGuests < 1
        )
          return [];
        return [
          {
            name: item.name,
            quantity: Math.max(1, Number(item.quantity ?? 1)),
            maxGuests,
            bedrooms: Number(item.bedrooms ?? 1),
            bathrooms: Number(item.bathrooms ?? 1),
            pricePerNight: price,
            images: Array.isArray(item.images)
              ? item.images.filter((image): image is string => typeof image === "string")
              : [],
          },
        ];
      })
    : undefined;
  const unitCapacity =
    units?.reduce((total, unit) => total + unit.maxGuests * unit.quantity, 0) ?? 0;
  const rawBasePrice = Number(value.basePrice ?? 0);
  const minUnitPrice =
    units && units.length > 0 ? Math.min(...units.map((unit) => unit.pricePerNight)) : 0;
  const basePrice = rawBasePrice > 0 ? rawBasePrice : minUnitPrice;
  const configuredWeekendRate =
    typeof value.weekendNightlyRate === "number"
      ? value.weekendNightlyRate
      : Number(value.weekendPremium ?? 0) > 0
        ? Math.round(basePrice * (1 + Number(value.weekendPremium) / 100))
        : undefined;
  return {
    id,
    slug: readablePropertySlug(value, id),
    title: value.name,
    location: normalizeLocationLabel([city, state].filter(Boolean).join(", ")),
    latitude: Number.isFinite(latitude) ? latitude : undefined,
    longitude: Number.isFinite(longitude) ? longitude : undefined,
    publicLocation:
      typeof value.publicLocation === "string" ? normalizeLocationLabel(value.publicLocation) : "",
    transportDetails: typeof value.transportDetails === "string" ? value.transportDetails : "",
    googleMapsLink: typeof value.googleMapsLink === "string" ? value.googleMapsLink : "",
    region: city,
    type: value.category as Property["type"],
    pricePerNight: basePrice,
    cleaningFee: value.cleaningFee,
    minimumStay: value.minimumStay,
    includedGuests: Number(value.includedGuests ?? value.guests),
    extraGuestFee: Number(value.extraGuestFee ?? 0),
    weekendNightlyRate: configuredWeekendRate,
    weekendPremium: Number(value.weekendPremium ?? 0),
    serviceFeePercent: 0,
    taxPercent: Number(value.taxPercent ?? 0),
    bedrooms: value.bedrooms,
    beds: value.beds,
    bathrooms: value.bathrooms,
    guests: unitCapacity || value.guests,
    images: imageUrls.length
      ? imageUrls
      : [
          "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=85",
        ],
    summary: value.description,
    description: value.description,
    highlights: [],
    amenities: value.amenities,
    houseRules: value.houseRules,
    checkIn: value.checkIn,
    checkOut: value.checkOut,
    cancellationPolicy: value.cancellationPolicy,
    instantBook: value.bookingMode === "instant",
    individualUnitBookingEnabled: value.individualUnitBookingEnabled === true,
    inventoryVersion: Number.isFinite(Number(value.inventoryVersion))
      ? Number(value.inventoryVersion)
      : undefined,
    units,
    addOns: normalizePropertyAddOns(value.addOns),
    verified: value.verificationStatus === "verified",
    starRating: Number.isFinite(Number(value.starRating ?? value.rating))
      ? Number(value.starRating ?? value.rating)
      : undefined,
    reviewScore: Number.isFinite(Number(value.reviewScore)) ? Number(value.reviewScore) : undefined,
    availability: {
      label: "Check dates for availability",
      detail: "Availability reflects owner blocks and confirmed bookings.",
    },
    host: {
      name: String(value.hostName ?? "StayCo host"),
      role: "Property host",
      note: `${Number(value.hostPropertyCount ?? 1)} ${Number(value.hostPropertyCount ?? 1) === 1 ? "property" : "properties"} hosted on StayCo`,
    },
  };
}
async function filterAvailable(
  items: Property[],
  filters: SearchFilters,
  preloadedCities?: typeof fallbackServiceCities,
) {
  if (!items.length) return { items, blocked: [] as Property[] };
  let serviceCities = preloadedCities ?? fallbackServiceCities;
  if (!preloadedCities) {
    try {
      serviceCities = await getEnabledServiceCities();
    } catch {
      // A temporary configuration outage must not hide existing public inventory.
    }
  }
  const enabledNames = serviceCities
    .filter((city) => city.enabled)
    .map((city) => city.name.toLowerCase());
  const cityFiltered = items.filter((property) => {
    const searchable = `${property.location} ${property.region}`.toLowerCase();
    return enabledNames.some((name) => searchable.includes(name));
  });
  if (!filters.checkIn || !filters.checkOut || !cityFiltered.length) {
    return { items: cityFiltered, blocked: [] as Property[] };
  }
  const liveItems = cityFiltered.filter(
    (property) => property.individualUnitBookingEnabled === true || property.inventoryVersion === 2,
  );
  const fetchLiveAvailableIds = async (): Promise<Set<string> | null> => {
    if (!liveItems.length) return null;
    const availableSet = new Set<string>();
    const batches: string[][] = [];
    for (let i = 0; i < liveItems.length; i += 30) {
      batches.push(liveItems.slice(i, i + 30).map((p) => p.id));
    }
    const results = await Promise.all(
      batches.map((batch) =>
        Promise.race([
          listAvailableProperties({
            propertyIds: batch,
            checkIn: filters.checkIn,
            checkOut: filters.checkOut,
            guests: Math.max(1, filters.guests ?? 1),
            minBathrooms: filters.bathrooms,
            minBedrooms: filters.bedrooms,
            minPrice: filters.minPrice,
            maxPrice: filters.maxPrice,
          }),
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 10_000)),
        ]).catch(() => null),
      ),
    );
    if (results.some((res) => res === null)) return null;
    for (const res of results) {
      res?.propertyIds.forEach((id) => availableSet.add(id));
    }
    return availableSet;
  };
  const [availability, liveAvailableIds] = await Promise.all([
    getPropertiesAvailability(
      cityFiltered.map((property) => property.id),
      filters.checkIn,
      filters.checkOut,
    ),
    fetchLiveAvailableIds(),
  ]);

  const available: Property[] = [];
  const blocked: Property[] = [];

  for (const property of cityFiltered) {
    const unitCount =
      property.units?.reduce((total, unit) => total + Math.max(1, unit.quantity ?? 1), 0) ?? 1;
    const propertyDays = availability.get(property.id) ?? [];

    // Authoritative check against Firestore calendar availabilityDays:
    // If the host blocked or confirmed bookings for these dates, exclude the property.
    if (hasUnavailableNight(propertyDays, filters.checkIn!, filters.checkOut!, unitCount)) {
      blocked.push(property);
      continue;
    }

    // For individual unit inventory, enforce authoritative live availability & unit-level filters
    if (liveAvailableIds !== null && liveItems.some((item) => item.id === property.id)) {
      if (!liveAvailableIds.has(property.id)) {
        blocked.push(property);
        continue;
      }
    }

    available.push(property);
  }

  return { items: available, blocked };
}
export const developmentPropertyRepository: PropertyRepository = {
  async search(filters) {
    const { items, blocked } = await filterAvailable(
      sort(
        properties.filter((property) => matches(property, filters)),
        filters.sort,
      ),
      filters,
    );
    return {
      items,
      cursor: null,
      blockedCount: blocked.length,
      blockedProperties: blocked.map((p) => ({ id: p.id, title: p.title, location: p.location })),
    };
  },
  async getBySlug(slug) {
    return properties.find((property) => property.slug === slug) ?? null;
  },
  async featured(size) {
    return properties.slice(0, size);
  },
  async similar(property, size) {
    return properties
      .filter((item) => item.slug !== property.slug && item.type === property.type)
      .slice(0, size);
  },
};
const propertyBySlugCache = new Map<string, { property: Property; expiresAt: number }>();

function cachePropertyResult(slugKey: string, prop: Property | null): Property | null {
  if (!prop) return null;
  const entry = { property: prop, expiresAt: Date.now() + 5 * 60_000 };
  propertyBySlugCache.set(slugKey, entry);
  if (prop.id) propertyBySlugCache.set(prop.id, entry);
  if (prop.slug) propertyBySlugCache.set(prop.slug, entry);
  return prop;
}

export const firestorePropertyRepository: PropertyRepository = {
  async search(filters, cursor) {
    if (!firestore) return { items: [], cursor: null };
    const hasActiveFilters = Boolean(
      filters.destination.trim() ||
        filters.types.length ||
        filters.minPrice !== null ||
        filters.maxPrice !== null ||
        filters.bedrooms !== null ||
        filters.bathrooms !== null ||
        filters.starRatings.length ||
        filters.reviewScores.length ||
        filters.amenities.length ||
        filters.instantBook ||
        (filters.checkIn && filters.checkOut),
    );
    const pageSize = hasActiveFilters ? 50 : 24;
    const maxPages = hasActiveFilters ? 6 : 1;
    const serviceCities = await getEnabledServiceCities().catch(() => fallbackServiceCities);

    const collectedCandidates: Property[] = [];
    let currentCursor = cursor;
    let hasMoreDocs = false;

    for (let page = 0; page < maxPages; page += 1) {
      const constraints: QueryConstraint[] = [
        where("status", "==", "published"),
        where("approvalStatus", "==", "approved"),
        orderBy("publishedAt", "desc"),
        limit(pageSize),
      ];
      if (currentCursor) constraints.push(startAfter(currentCursor));
      const result = await getDocs(query(collection(firestore, "properties"), ...constraints));
      for (const item of result.docs) {
        const prop = toProperty(
          item.id,
          item.data() as OwnerPropertyDraft & Record<string, unknown>,
        );
        cachePropertyResult(prop.slug, prop);
        if (matches(prop, filters)) {
          collectedCandidates.push(prop);
        }
      }
      hasMoreDocs = result.docs.length >= pageSize;
      currentCursor = hasMoreDocs ? (result.docs[result.docs.length - 1] ?? undefined) : undefined;
      if (!hasMoreDocs || collectedCandidates.length >= 24) break;
    }

    const candidates = sort(collectedCandidates, filters.sort);
    const { items, blocked } = await filterAvailable(candidates, filters, serviceCities);
    return {
      items,
      cursor: hasMoreDocs ? (currentCursor ?? null) : null,
      blockedCount: blocked.length,
      blockedProperties: blocked.map((p) => ({ id: p.id, title: p.title, location: p.location })),
    };
  },
  async getBySlug(slug) {
    if (!firestore) return null;
    const cached = propertyBySlugCache.get(slug);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.property;
    }
    const [directRes, exactRes] = await Promise.allSettled([
      getDoc(doc(firestore, "properties", slug)),
      getDocs(
        query(
          collection(firestore, "properties"),
          where("slug", "==", slug),
          where("status", "==", "published"),
          where("approvalStatus", "==", "approved"),
          limit(1),
        ),
      ),
    ]);
    if (
      directRes.status === "fulfilled" &&
      directRes.value.exists() &&
      directRes.value.data().status === "published" &&
      directRes.value.data().approvalStatus === "approved"
    ) {
      return cachePropertyResult(
        slug,
        toProperty(
          directRes.value.id,
          directRes.value.data() as OwnerPropertyDraft & Record<string, unknown>,
        ),
      );
    }
    if (exactRes.status === "fulfilled") {
      const exactItem = exactRes.value.docs[0];
      if (exactItem)
        return cachePropertyResult(
          slug,
          toProperty(
            exactItem.id,
            exactItem.data() as OwnerPropertyDraft & Record<string, unknown>,
          ),
        );
    }
    const requestedSlug = normalizePropertySlug(slug);

    // Instant local catalogue resolution before multi-page network scan
    const staticMatch = properties.find(
      (property) =>
        property.slug === slug ||
        property.id === slug ||
        normalizePropertySlug(property.slug) === requestedSlug,
    );
    if (staticMatch) return cachePropertyResult(slug, staticMatch);

    // Resolve the slug from the published catalogue query if it's a dynamic Firestore property.
    let cursor: DocumentSnapshot | undefined;
    for (let page = 0; page < 6; page += 1) {
      const constraints: QueryConstraint[] = [
        where("status", "==", "published"),
        where("approvalStatus", "==", "approved"),
        orderBy("publishedAt", "desc"),
        limit(24),
      ];
      if (cursor) constraints.push(startAfter(cursor));
      const published = await getDocs(query(collection(firestore, "properties"), ...constraints));
      const match = published.docs.find((candidate) => {
        const property = toProperty(
          candidate.id,
          candidate.data() as OwnerPropertyDraft & Record<string, unknown>,
        );
        return normalizePropertySlug(property.slug) === requestedSlug;
      });
      if (match)
        return cachePropertyResult(
          slug,
          toProperty(match.id, match.data() as OwnerPropertyDraft & Record<string, unknown>),
        );
      if (published.docs.length < 24) break;
      cursor = published.docs[published.docs.length - 1];
    }
    return null;
  },
  async featured(size) {
    return (
      await this.search({
        destination: "",
        checkIn: "",
        checkOut: "",
        guests: null,
        types: [],
        minPrice: null,
        maxPrice: null,
        bedrooms: null,
        bathrooms: null,
        starRatings: [],
        reviewScores: [],
        amenities: [],
        instantBook: false,
        sort: "recommended",
        view: "grid",
      })
    ).items.slice(0, size);
  },
  async similar(property, size) {
    return (
      await this.search({
        destination: property.region,
        checkIn: "",
        checkOut: "",
        guests: null,
        types: [],
        minPrice: null,
        maxPrice: null,
        bedrooms: null,
        bathrooms: null,
        starRatings: [],
        reviewScores: [],
        amenities: [],
        instantBook: false,
        sort: "recommended",
        view: "grid",
      })
    ).items
      .filter((item) => item.id !== property.id)
      .slice(0, size);
  },
};
export const publicPropertyRepository = isFirebaseConfigured
  ? firestorePropertyRepository
  : developmentPropertyRepository;
