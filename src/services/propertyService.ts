import { properties } from "@/data/properties";
import { firestore, isFirebaseConfigured } from "@/lib/firebase";
import { getPropertiesAvailability, hasUnavailableNight } from "@/services/availabilityService";
import type { OwnerPropertyDraft } from "@/types/firestore";
import type { Property, SearchFilters } from "@/types/property";
import { withCommission } from "@/utils/format";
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

export interface PropertyRepository {
  search(
    filters: SearchFilters,
    cursor?: DocumentSnapshot,
  ): Promise<{
    items: Property[];
    cursor: DocumentSnapshot | null;
  }>;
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
function matches(property: Property, filters: SearchFilters) {
  const displayedPrice = withCommission(property.pricePerNight, property.serviceFeePercent);
  return (
    (!filters.guests || property.guests >= filters.guests) &&
    (!filters.types.length || filters.types.includes(property.type)) &&
    (!filters.minPrice || displayedPrice >= filters.minPrice) &&
    (!filters.maxPrice || displayedPrice <= filters.maxPrice) &&
    (!filters.bedrooms || property.bedrooms >= filters.bedrooms) &&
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
export function toProperty(id: string, value: OwnerPropertyDraft & Record<string, unknown>): Property {
  const imageUrls = value.images?.map((image) => image.url) ?? [];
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
  const basePrice = Number(value.basePrice ?? 0);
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
    location: [city, state].filter(Boolean).join(", "),
    latitude: Number.isFinite(latitude) ? latitude : undefined,
    longitude: Number.isFinite(longitude) ? longitude : undefined,
    publicLocation: typeof value.publicLocation === "string" ? value.publicLocation : "",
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
    serviceFeePercent: Number(value.serviceFeePercent ?? 8),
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
async function filterAvailable(items: Property[], filters: SearchFilters) {
  if (!items.length) return items;
  const [{ fallbackServiceCities, getEnabledServiceCities }, { listAvailableProperties }] =
    await Promise.all([
      import("@/services/serviceCityService"),
      import("@/services/individualBookingService"),
    ]);
  let serviceCities = fallbackServiceCities;
  try {
    serviceCities = await getEnabledServiceCities();
  } catch {
    // A temporary configuration outage must not hide existing public inventory.
  }
  const enabledNames = serviceCities.filter((city) => city.enabled).map((city) => city.name.toLowerCase());
  const cityFiltered = items.filter((property) => {
    const searchable = `${property.location} ${property.region}`.toLowerCase();
    return enabledNames.some((name) => searchable.includes(name));
  });
  if (!filters.checkIn || !filters.checkOut || !cityFiltered.length) return cityFiltered;
  const liveItems = cityFiltered.filter(
    (property) => property.individualUnitBookingEnabled === true || property.inventoryVersion === 2,
  );
  const legacyItems = cityFiltered.filter((property) => !liveItems.includes(property));
  const [availability, liveResult] = await Promise.all([
    getPropertiesAvailability(
      legacyItems.map((property) => property.id),
      filters.checkIn,
      filters.checkOut,
    ),
    liveItems.length
      ? Promise.race([
          listAvailableProperties({
            propertyIds: liveItems.map((property) => property.id),
            checkIn: filters.checkIn,
            checkOut: filters.checkOut,
            guests: Math.max(1, filters.guests ?? 1),
          }),
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 4000)),
        ]).catch(() => null)
      : Promise.resolve(null),
  ]);
  const liveAvailability = new Map<string, boolean>(
    liveItems.map((property) => [property.id, liveResult?.propertyIds.includes(property.id) ?? false]),
  );
  return cityFiltered.filter((property) => {
    const liveResult = liveAvailability.get(property.id);
    if (liveResult !== undefined) return liveResult;
    const unitCount =
      property.units?.reduce((total, unit) => total + Math.max(1, unit.quantity ?? 1), 0) ?? 1;
    return !hasUnavailableNight(
      availability.get(property.id) ?? [],
      filters.checkIn!,
      filters.checkOut!,
      unitCount,
    );
  });
}
export const developmentPropertyRepository: PropertyRepository = {
  async search(filters) {
    return {
      items: await filterAvailable(
        sort(
          properties.filter((property) => matches(property, filters)),
          filters.sort,
        ),
        filters,
      ),
      cursor: null,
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
    const constraints: QueryConstraint[] = [
      where("status", "==", "published"),
      where("approvalStatus", "==", "approved"),
      orderBy("publishedAt", "desc"),
      limit(24),
    ];
    if (cursor) constraints.push(startAfter(cursor));
    const result = await getDocs(query(collection(firestore, "properties"), ...constraints));
    const candidates = sort(
      result.docs
        .map((item) =>
          toProperty(item.id, item.data() as OwnerPropertyDraft & Record<string, unknown>),
        )
        .filter((property) => matches(property, filters)),
      filters.sort,
    );
    return {
      items: await filterAvailable(candidates, filters),
      cursor: result.docs[result.docs.length - 1] ?? null,
    };
  },
  async getBySlug(slug) {
    if (!firestore) return null;
    const cached = propertyBySlugCache.get(slug);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.property;
    }
    try {
      const direct = await getDoc(doc(firestore, "properties", slug));
      if (
        direct.exists() &&
        direct.data().status === "published" &&
        direct.data().approvalStatus === "approved"
      ) {
        return cachePropertyResult(
          slug,
          toProperty(direct.id, direct.data() as OwnerPropertyDraft & Record<string, unknown>),
        );
      }
    } catch {
      // A hidden document with the requested id must not prevent public slug resolution.
    }
    try {
      const exact = await getDocs(
        query(
          collection(firestore, "properties"),
          where("slug", "==", slug),
          where("status", "==", "published"),
          where("approvalStatus", "==", "approved"),
          limit(1),
        ),
      );
      const exactItem = exact.docs[0];
      if (exactItem)
        return cachePropertyResult(
          slug,
          toProperty(
            exactItem.id,
            exactItem.data() as OwnerPropertyDraft & Record<string, unknown>,
          ),
        );
    } catch {
      // Fall through to the published catalogue lookup if this project does
      // not have the optional compound slug index yet.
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
          toProperty(
            match.id,
            match.data() as OwnerPropertyDraft & Record<string, unknown>,
          ),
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
