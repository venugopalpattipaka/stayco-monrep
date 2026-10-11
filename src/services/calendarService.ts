import { firebaseAuth, firestore, isFirebaseConfigured } from "@/lib/firebase";
import { firebaseFunctions } from "@/lib/firebase";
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
import { httpsCallable } from "firebase/functions";

export type OwnerCalendarUnit = { id: string; name: string; unitTypeId: string };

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

export async function getOwnerCalendarUnits(propertyId: string) {
  ready();
  const result = await getDocs(
    query(collection(firestore!, "propertyUnits"), where("propertyId", "==", propertyId)),
  );
  return result.docs.map((item) => ({
    id: item.id,
    name: String(item.data().name ?? `Unit ${item.id.slice(-4)}`),
    unitTypeId: String(item.data().unitTypeId ?? ""),
  }));
}

export async function manageOwnerUnitBlock(input: {
  action: "block" | "unblock";
  propertyId: string;
  unitId?: string;
  unitIds?: string[];
  date: string;
  blockId: string;
  reason?: string;
  bookingDetailsName?: string;
  bookingPurpose?: string;
}) {
  if (!firebaseFunctions) throw new Error("Calendar actions need a configured Firebase project.");
  const currentUser = firebaseAuth?.currentUser;
  if (!currentUser) throw new Error("Please sign in again before changing availability.");
  await currentUser.getIdToken(true);
  const operation = httpsCallable(firebaseFunctions, "ownerAvailabilityBlock");
  const nextDay = new Date(`${input.date}T00:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  return operation({
    ...input,
    checkIn: input.date,
    checkOut: nextDay.toISOString().slice(0, 10),
  });
}
export async function saveAvailabilityDay(
  propertyId: string,
  unitId: string,
  date: string,
  changes: {
    status: "available" | "held";
    price: number | null;
    minimumStay: number | null;
    bookingDetailsName: string | null;
    bookingPurpose: string | null;
  },
) {
  ready();
  await setDoc(
    doc(firestore!, "availabilityDays", `${propertyId}_${unitId}_${date}`),
    {
      propertyId,
      unitId,
      date,
      bookingId: null,
      blockReason: changes.status === "held" ? "owner" : null,
      ...changes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}
