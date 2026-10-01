import { firestore, isFirebaseConfigured } from "@/lib/firebase";
import type { AvailabilityDayDocument } from "@/types/firestore";
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";

function ready() {
  if (!firestore || !isFirebaseConfigured)
    throw new Error("Firebase is not configured for calendar updates.");
}
export async function getAvailabilityDays(propertyId: string) {
  ready();
  const result = await getDocs(
    query(collection(firestore!, "availabilityDays"), where("propertyId", "==", propertyId)),
  );
  return result.docs.map((item) => ({ id: item.id, ...item.data() }) as AvailabilityDayDocument);
}
export async function saveAvailabilityDay(
  propertyId: string,
  date: string,
  changes: {
    status: "available" | "held";
    price: number | null;
    minimumStay: number | null;
  },
) {
  ready();
  await setDoc(
    doc(firestore!, "availabilityDays", `${propertyId}_${date}`),
    {
      propertyId,
      unitId: propertyId,
      date,
      bookingId: null,
      ...changes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}
