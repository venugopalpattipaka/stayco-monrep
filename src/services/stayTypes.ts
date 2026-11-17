import { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { firestore } from "@/lib/firebase-core";

export type StayType = {
  id: string;
  name: string;
  type: string;
  image: string;
  enabled: boolean;
  order: number;
};
export const defaultStayTypes: StayType[] = [
  {
    id: "villa",
    name: "Private villas",
    type: "Villa",
    image: "photo-1596178067639-5c6e68aea6dc",
    enabled: true,
    order: 0,
  },
  {
    id: "farmstay",
    name: "Farmstays",
    type: "Farmstay",
    image: "photo-1600585154340-be6161a56a0c",
    enabled: true,
    order: 1,
  },
  {
    id: "cottage",
    name: "Cosy cottages",
    type: "Cottage",
    image: "photo-1510798831971-661eb04b3739",
    enabled: true,
    order: 2,
  },
  {
    id: "heritage",
    name: "Heritage homes",
    type: "Heritage home",
    image: "photo-1600607688960-e095ff83135c",
    enabled: true,
    order: 3,
  },
].map((item) => ({
  ...item,
  image: `https://images.unsplash.com/${item.image}?auto=format&fit=crop&w=640&q=80`,
}));

export function useStayTypes() {
  const [items, setItems] = useState(defaultStayTypes);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(firestore));
  useEffect(() => {
    if (!firestore) return;
    return onSnapshot(
      collection(firestore, "stayTypes"),
      (snapshot) => {
        const merged = new Map(defaultStayTypes.map((item) => [item.id, item]));
        snapshot.docs.forEach((doc) =>
          merged.set(doc.id, { ...doc.data(), id: doc.id } as StayType),
        );
        setItems(
          [...merged.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)),
        );
        setLoading(false);
        setError("");
      },
      () => {
        setLoading(false);
        setError("Could not load stay types. Check your connection and permissions.");
      },
    );
  }, []);
  return { items, loading, error };
}
