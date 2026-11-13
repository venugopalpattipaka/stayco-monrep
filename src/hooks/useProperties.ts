import { useQuery } from "@tanstack/react-query";
import { publicPropertyRepository } from "@/services/propertyService";
import { queryKeys } from "@/services/api/query-keys";
import type { Property } from "@/types/property";

/**
 * React Query hook for fetching featured properties with client-side caching.
 */
export function useFeaturedProperties(count = 4) {
  return useQuery({
    queryKey: queryKeys.properties.featured(count),
    queryFn: () => publicPropertyRepository.featured(count),
    staleTime: 10 * 60 * 1000, // 10 minutes fresh
  });
}

/**
 * React Query hook for fetching a single property by its slug.
 */
export function usePropertyDetail(slug: string) {
  return useQuery({
    queryKey: queryKeys.properties.detail(slug),
    queryFn: async () => {
      if (!slug) return null;
      return publicPropertyRepository.getBySlug(slug);
    },
    enabled: Boolean(slug),
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * React Query hook for fetching similar properties.
 */
export function useSimilarProperties(property: Property | null | undefined, limit = 8) {
  return useQuery({
    queryKey: queryKeys.properties.similar(property?.id ?? "", limit),
    queryFn: async () => {
      if (!property) return [];
      return publicPropertyRepository.similar(property, limit);
    },
    enabled: Boolean(property?.id),
    staleTime: 10 * 60 * 1000,
  });
}

