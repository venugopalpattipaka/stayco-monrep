import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/services/api/query-keys";
import { listOwnerProperties } from "@/services/ownerService";
import { firestore } from "@/lib/firebase";
import { collection, getDocs, query, where } from "firebase/firestore";

export function useOwnerPropertiesQuery(userId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.owner.properties(userId ?? ""),
    queryFn: async () => {
      if (!userId) return [];
      return listOwnerProperties(userId);
    },
    enabled: Boolean(userId),
    staleTime: 2 * 60 * 1000,
  });
}

export function useOwnerBookingsQuery(userId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.owner.bookings(userId ?? ""),
    queryFn: async () => {
      if (!firestore || !userId) return [];
      const result = await getDocs(
        query(collection(firestore, "bookings"), where("ownerId", "==", userId)),
      );
      return result.docs.map(
        (item) =>
          ({
            id: item.id,
            ...item.data(),
          }) as {
            id: string;
            status: string;
            totalAmount: number;
            checkIn: string;
            checkOut: string;
            propertyName?: string;
            guestName?: string;
          },
      );
    },
    enabled: Boolean(userId),
    staleTime: 1 * 60 * 1000,
  });
}

