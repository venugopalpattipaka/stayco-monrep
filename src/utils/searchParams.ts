import { propertyTypes, type PropertyType, type SearchFilters } from "@/types/property";

export const defaultSearchFilters: SearchFilters = {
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
};

const numberValue = (value: string | null) => (value && Number(value) > 0 ? Number(value) : null);

export function filtersFromSearchParams(params: URLSearchParams): SearchFilters {
  const sort = params.get("sort");
  return {
    destination: params.get("destination") ?? "",
    checkIn: params.get("checkIn") ?? "",
    checkOut: params.get("checkOut") ?? "",
    guests: numberValue(params.get("guests")),
    types: params.getAll("type").filter(Boolean),
    minPrice: numberValue(params.get("minPrice")),
    maxPrice: numberValue(params.get("maxPrice")),
    bedrooms: numberValue(params.get("bedrooms")),
    bathrooms: numberValue(params.get("bathrooms")),
    starRatings: params
      .getAll("starRating")
      .map(Number)
      .filter((value) => Number.isInteger(value) && value >= 1 && value <= 5),
    reviewScores: params
      .getAll("reviewScore")
      .map(Number)
      .filter((value) => Number.isInteger(value) && value >= 6 && value <= 9),
    amenities: params.getAll("amenity"),
    instantBook: params.get("instantBook") === "true",
    sort: sort === "price-low" || sort === "price-high" ? sort : "recommended",
    view: params.get("view") === "list" ? "list" : "grid",
  };
}

export function filtersToSearchParams(filters: SearchFilters) {
  const params = new URLSearchParams();
  if (filters.destination) params.set("destination", filters.destination);
  if (filters.checkIn) params.set("checkIn", filters.checkIn);
  if (filters.checkOut) params.set("checkOut", filters.checkOut);
  if (filters.guests) params.set("guests", String(filters.guests));
  filters.types.forEach((type) => params.append("type", type));
  if (filters.minPrice) params.set("minPrice", String(filters.minPrice));
  if (filters.maxPrice) params.set("maxPrice", String(filters.maxPrice));
  if (filters.bedrooms) params.set("bedrooms", String(filters.bedrooms));
  if (filters.bathrooms) params.set("bathrooms", String(filters.bathrooms));
  filters.starRatings.forEach((rating) => params.append("starRating", String(rating)));
  filters.reviewScores.forEach((score) => params.append("reviewScore", String(score)));
  filters.amenities.forEach((amenity) => params.append("amenity", amenity));
  if (filters.instantBook) params.set("instantBook", "true");
  if (filters.sort !== "recommended") params.set("sort", filters.sort);
  params.set("view", filters.view);
  return params;
}
