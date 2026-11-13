import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/services/api/query-keys";
import { getEnabledServiceCities, getServiceCities } from "@/services/serviceCityService";
import { defaultStayTypes, type StayType } from "@/services/stayTypes";
import { firestore } from "@/lib/firebase";
import { collection, getDocs } from "firebase/firestore";

export function useStayTypesQuery() {
  return useQuery({
    queryKey: queryKeys.taxonomy.stayTypes,
    queryFn: async (): Promise<StayType[]> => {
      if (!firestore) return defaultStayTypes;
      try {
        const snapshot = await getDocs(collection(firestore, "stayTypes"));
        if (snapshot.empty) return defaultStayTypes;
        const merged = new Map(defaultStayTypes.map((item) => [item.id, item]));
        snapshot.docs.forEach((doc) =>
          merged.set(doc.id, { ...doc.data(), id: doc.id } as StayType),
        );
        return [...merged.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
      } catch {
        return defaultStayTypes;
      }
    },
    staleTime: 30 * 60 * 1000, // 30 minutes
  });
}

export function useServiceCitiesQuery(onlyEnabled = true) {
  return useQuery({
    queryKey: [...queryKeys.taxonomy.serviceCities, { onlyEnabled }],
    queryFn: () => (onlyEnabled ? getEnabledServiceCities() : getServiceCities()),
    staleTime: 30 * 60 * 1000,
  });
}
