import { publicPropertyRepository } from "@/services/propertyService";
import type { Property, SearchFilters } from "@/types/property";
import { useEffect, useState } from "react";

type SearchState = {
  data: Property[];
  error: string | null;
  isLoading: boolean;
};
const initialState: SearchState = { data: [], error: null, isLoading: true };

export function usePropertySearch(filters: SearchFilters) {
  const [state, setState] = useState<SearchState>(initialState);
  useEffect(() => {
    let active = true;
    setState((current) => ({ ...current, isLoading: true, error: null }));
    const load = async () => {
      const items = new Map<string, Property>();
      let cursor: Awaited<ReturnType<typeof publicPropertyRepository.search>>["cursor"] = null;
      const visitedCursors = new Set<string>();
      do {
        const result = await publicPropertyRepository.search(filters, cursor ?? undefined);
        if (!active) return;
        result.items.forEach((item) => items.set(item.id, item));
        if (result.cursor && visitedCursors.has(result.cursor.id)) break;
        if (result.cursor) visitedCursors.add(result.cursor.id);
        cursor = result.cursor;
      } while (cursor);
      const data = [...items.values()];
      if (filters.sort === "price-low") data.sort((a, b) => a.pricePerNight - b.pricePerNight);
      if (filters.sort === "price-high") data.sort((a, b) => b.pricePerNight - a.pricePerNight);
      if (active) setState({ data, error: null, isLoading: false });
    };
    load().catch((error: unknown) => {
      if (active)
        setState({
          data: [],
          error:
            error instanceof Error ? error.message : "Something went wrong while loading stays.",
          isLoading: false,
        });
    });
    return () => {
      active = false;
    };
  }, [filters]);
  return state;
}
