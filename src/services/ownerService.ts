import { firebaseAuth, firestore, isFirebaseConfigured } from "@/lib/firebase";
import { ownerApplicationSchema, ownerPropertySchema } from "@/services/validation";
import { validateIndiaCoordinates } from "../../functions/src/domain/indiaLocation";
import type { OwnerPropertyDraft } from "@/types/firestore";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";

function ready() {
  if (!firestore || !isFirebaseConfigured)
    throw new Error("Firebase is not configured for owner tools.");
}
function stripUndefinedFields<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedFields(item)) as unknown as T;
  }
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) cleaned[k] = stripUndefinedFields(v);
    }
    return cleaned as T;
  }
  return value;
}
async function refreshOwnerToken() {
  await firebaseAuth?.currentUser?.getIdToken(true);
}
export const emptyDraft = (): Omit<OwnerPropertyDraft, "id" | "ownerId"> => ({
  status: "draft",
  category: "",
  name: "",
  tagline: "",
  description: "",
  address: "",
  city: "",
  state: "",
  postcode: "",
  landmark: "",
  googleMapsLink: "",
  latitude: null,
  longitude: null,
  guests: 1,
  bedrooms: 0,
  beds: 1,
  bathrooms: 1,
  amenities: [],
  addOns: [],
  houseRules: [],
  checkIn: "14:00",
  checkOut: "11:00",
  cancellationPolicy: "",
  images: [],
  basePrice: 0,
  cleaningFee: 0,
  serviceFee: 0,
  serviceFeePercent: 0,
  taxPercent: 0,
  weekendPremium: 0,
  minimumStay: 1,
  bookingMode: "request",
  freeCancellation: false,
  currentStep: 0,
});
export async function applyForOwner(
  userId: string,
  message: string,
  propertyProfile?: Record<string, unknown>,
) {
  ready();
  const data = ownerApplicationSchema.parse({ message });
  const result = await addDoc(collection(firestore!, "ownerApplications"), {
    userId,
    message: data.message,
    propertyProfile: propertyProfile ?? {},
    status: "pending",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return result.id;
}
export async function saveOwnerApplicationDraft(
  userId: string,
  propertyProfile: Record<string, unknown>,
  id?: string,
) {
  ready();
  const data = {
    propertyProfile,
    message: "Draft property application",
    status: "draft",
    updatedAt: serverTimestamp(),
  };
  if (id) {
    await updateDoc(doc(firestore!, "ownerApplications", id), data);
    return id;
  }
  const result = await addDoc(collection(firestore!, "ownerApplications"), {
    ...data,
    userId,
    createdAt: serverTimestamp(),
  });
  return result.id;
}
export async function updateOwnerApplication(
  id: string,
  message: string,
  propertyProfile: Record<string, unknown>,
) {
  ready();
  const data = ownerApplicationSchema.parse({ message });
  await updateDoc(doc(firestore!, "ownerApplications", id), {
    status: "pending",
    message: data.message,
    propertyProfile,
    updatedAt: serverTimestamp(),
  });
}
export async function removeOwnerApplication(id: string) {
  ready();
  await deleteDoc(doc(firestore!, "ownerApplications", id));
}
export async function listOwnerApplications(userId: string) {
  ready();
  const result = await getDocs(
    query(collection(firestore!, "ownerApplications"), where("userId", "==", userId)),
  );
  const applications = result.docs.map((item) => ({ id: item.id, ...item.data() })) as Array<{
    id: string;
    status: string;
    propertyProfile?: Record<string, unknown>;
    updatedAt?: { toMillis?: () => number };
  }>;
  return applications.sort((left, right) => {
    const leftUpdated = left.updatedAt?.toMillis?.() ?? 0;
    const rightUpdated = right.updatedAt?.toMillis?.() ?? 0;
    return rightUpdated - leftUpdated;
  }) as Array<{
    id: string;
    status: string;
    propertyProfile?: Record<string, unknown>;
  }>;
}
export async function listOwnerProperties(ownerId: string) {
  ready();
  const result = await getDocs(
    query(collection(firestore!, "properties"), where("ownerId", "==", ownerId)),
  );
  return result.docs
    .map((item) => ({ id: item.id, ...item.data() }) as OwnerPropertyDraft)
    .sort((left, right) => {
      const leftUpdated = left.updatedAt?.toMillis?.() ?? 0;
      const rightUpdated = right.updatedAt?.toMillis?.() ?? 0;
      return rightUpdated - leftUpdated;
    });
}
export async function getOwnerProperty(id: string) {
  ready();
  const result = await getDoc(doc(firestore!, "properties", id));
  return result.exists() ? ({ id: result.id, ...result.data() } as OwnerPropertyDraft) : null;
}
export async function createOwnerDraft(ownerId: string) {
  ready();
  await refreshOwnerToken();
  const result = await addDoc(collection(firestore!, "properties"), {
    ownerId,
    ...emptyDraft(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return result.id;
}
export async function saveOwnerDraft(
  id: string,
  ownerId: string,
  draft: Omit<OwnerPropertyDraft, "id" | "ownerId" | "createdAt" | "updatedAt">,
) {
  ready();
  await refreshOwnerToken();
  const {
    individualUnitBookingEnabled: _,
    inventoryVersion: __,
    propertyRecordId: ___,
    ownerRecordId: ____,
    migrationLock: _____,
    ...editableDraft
  } = draft;
  await setDoc(
    doc(firestore!, "properties", id),
    {
      ...stripUndefinedFields(editableDraft),
      ownerId,
      status: draft.status === "submitted" ? "submitted" : "draft",
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}
export async function saveOwnerPropertyChanges(
  id: string,
  ownerId: string,
  changes: Record<string, unknown>,
  submit: boolean,
) {
  ready();
  await refreshOwnerToken();
  await updateDoc(doc(firestore!, "properties", id), {
    pendingChanges: stripUndefinedFields(changes),
    pendingChangeStatus: submit ? "submitted" : "draft",
    pendingChangesUpdatedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ownerId,
  });
}
export async function submitOwnerProperty(
  id: string,
  ownerId: string,
  draft: Omit<OwnerPropertyDraft, "id" | "ownerId" | "createdAt" | "updatedAt">,
) {
  ready();
  await refreshOwnerToken();
  const result = ownerPropertySchema.safeParse(draft);
  const fieldNames: Record<string, string> = {
    category: "Property category",
    name: "Property name",
    description: "Property description",
    address: "Address",
    city: "City",
    state: "State",
    postcode: "Postcode",
    guests: "Max guests",
    bedrooms: "Bedrooms",
    beds: "Beds",
    bathrooms: "Bathrooms",
    basePrice: "Base price per night",
    cleaningFee: "Cleaning fee",
    serviceFee: "Additional fee",
    minimumStay: "Minimum nights",
    bookingMode: "Booking mode",
  };
  const validationMessages = result.success
    ? []
    : result.error.issues.map((issue) => {
        const key = String(issue.path[0] ?? "");
        const field = fieldNames[key] ?? "This field";
        if (issue.code === "invalid_type") return `${field} is required.`;
        if (key === "basePrice") return "Enter a base price/night greater than ₹0.";
        if (issue.message.toLowerCase().startsWith("too small")) return `${field} is invalid or below minimum.`;
        return issue.message;
      });

  if (draft.latitude != null || draft.longitude != null) {
    const coordCheck = validateIndiaCoordinates(draft.latitude, draft.longitude);
    if (!coordCheck.valid) validationMessages.push(coordCheck.message);
  }
  if (!draft.images.length) validationMessages.push("Add at least one image before submitting.");
  if (validationMessages.length)
    throw new Error(`Please fix the following: ${[...new Set(validationMessages)].join(" ")}`);

  const {
    individualUnitBookingEnabled: _,
    inventoryVersion: __,
    propertyRecordId: ___,
    ownerRecordId: ____,
    migrationLock: _____,
    ...editableDraft
  } = draft;
  await updateDoc(doc(firestore!, "properties", id), {
    ...stripUndefinedFields(editableDraft),
    ownerId,
    status: "submitted",
    updatedAt: serverTimestamp(),
  });
}
export async function removeOwnerDraft(id: string) {
  ready();
  await deleteDoc(doc(firestore!, "properties", id));
}

export function subscribeOwnerProperties(
  ownerId: string,
  onChange: (items: OwnerPropertyDraft[]) => void,
  onError: (error: Error) => void,
) {
  ready();
  return onSnapshot(
    query(collection(firestore!, "properties"), where("ownerId", "==", ownerId)),
    (snapshot) =>
      onChange(
        snapshot.docs
          .map((item) => ({ id: item.id, ...item.data() }) as OwnerPropertyDraft)
          .sort(
            (left, right) =>
              (right.updatedAt?.toMillis?.() ?? 0) - (left.updatedAt?.toMillis?.() ?? 0),
          ),
      ),
    onError,
  );
}
