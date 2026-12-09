import { useQuery, useQueryClient } from "@tanstack/react-query";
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
 * Hydrates immediately from cached featured listings when available so transitions are instant.
 */
export function usePropertyDetail(slug: string) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: queryKeys.properties.detail(slug),
    queryFn: async () => {
      if (!slug) return null;
      return publicPropertyRepository.getBySlug(slug);
    },
    placeholderData: () => {
      if (!slug) return undefined;
      const featuredEntries = queryClient.getQueriesData<Property[]>({
        queryKey: ["properties", "featured"],
      });
      for (const [, list] of featuredEntries) {
        const hit = list?.find((item) => item.slug === slug || item.id === slug);
        if (hit) return hit;
      }
      return undefined;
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

