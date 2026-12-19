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

export type OwnerCalendarUnit = {
  id: string;
  name: string;
  unitTypeId: string;
  pricePerNight?: number;
  maxGuests?: number;
  bedrooms?: number;
  beds?: number;
  bathrooms?: number;
};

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
  const [result, typesSnap] = await Promise.all([
    getDocs(query(collection(firestore!, "propertyUnits"), where("propertyId", "==", propertyId))),
    getDocs(query(collection(firestore!, "unitTypes"), where("propertyId", "==", propertyId))).catch(
      () => null,
    ),
  ]);
  const unitTypeMap = new Map<string, Record<string, unknown>>();
  typesSnap?.forEach((typeDoc) => unitTypeMap.set(typeDoc.id, typeDoc.data() as Record<string, unknown>));

  return result.docs.map((item) => {
    const data = item.data() as Record<string, unknown>;
    const unitTypeId = String(data.unitTypeId ?? "");
    const typeData = unitTypeMap.get(unitTypeId) ?? {};
    return {
      id: item.id,
      name: String(data.name ?? typeData.name ?? `Unit ${item.id.slice(-4)}`),
      unitTypeId,
      pricePerNight: Number(data.pricePerNight ?? typeData.basePrice ?? typeData.pricePerNight ?? 0) || undefined,
      maxGuests: Number(data.maxGuests ?? typeData.maxGuests ?? 0) || undefined,
      bedrooms: data.bedrooms !== undefined ? Number(data.bedrooms) : typeData.bedrooms !== undefined ? Number(typeData.bedrooms) : undefined,
      beds: data.beds !== undefined ? Number(data.beds) : typeData.beds !== undefined ? Number(typeData.beds) : undefined,
      bathrooms: data.bathrooms !== undefined ? Number(data.bathrooms) : typeData.bathrooms !== undefined ? Number(typeData.bathrooms) : undefined,
    };
  });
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
  changes: Partial<{
    status: "available" | "held";
    price: number | null;
    minimumStay: number | null;
    bookingDetailsName: string | null;
    bookingPurpose: string | null;
    blockReason: string | null;
  }>,
) {
  ready();
  const effectiveBlockReason =
    changes.blockReason !== undefined
      ? changes.blockReason
      : changes.status === "held"
        ? "owner"
        : null;

  const writes = [
    setDoc(
      doc(firestore!, "availabilityDays", `${propertyId}_${unitId}_${date}`),
      {
        propertyId,
        unitId,
        date,
        bookingId: null,
        blockReason: effectiveBlockReason,
        ...changes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ),
  ];
  if (!unitId || unitId === propertyId || unitId.includes("entire_property")) {
    writes.push(
      setDoc(
        doc(firestore!, "availabilityDays", `${propertyId}_${date}`),
        {
          propertyId,
          unitId: null,
          date,
          bookingId: null,
          blockReason: effectiveBlockReason,
          ...changes,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ),
    );
  }
  await Promise.all(writes);
}

export async function removeAvailabilityOverride(
  propertyId: string,
  unitId: string,
  date: string,
) {
  ready();
  const writes = [
    setDoc(
      doc(firestore!, "availabilityDays", `${propertyId}_${unitId}_${date}`),
      {
        propertyId,
        unitId,
        date,
        status: "available",
        bookingId: null,
        blockReason: null,
        price: null,
        minimumStay: null,
        bookingDetailsName: null,
        bookingPurpose: null,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ),
  ];
  if (!unitId || unitId === propertyId || unitId.includes("entire_property")) {
    writes.push(
      setDoc(
        doc(firestore!, "availabilityDays", `${propertyId}_${date}`),
        {
          propertyId,
          unitId: null,
          date,
          status: "available",
          bookingId: null,
          blockReason: null,
          price: null,
          minimumStay: null,
          bookingDetailsName: null,
          bookingPurpose: null,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ),
    );
  }
  await Promise.all(writes);
}
