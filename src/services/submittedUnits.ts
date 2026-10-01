import { collection, getDocs, query, where } from "firebase/firestore";
import { firestore } from "@/lib/firebase";

export async function recoverSubmittedUnits(id: string, property: Record<string, unknown>) {
  if (!firestore || property.hasMultipleUnits !== undefined || property.units !== undefined)
    return property;
  const applications = await getDocs(
    query(collection(firestore, "ownerApplications"), where("linkedPropertyId", "==", id)),
  );
  const matches = applications.docs
    .map((item) => item.data())
    .filter((item) => item.userId === property.ownerId);
  // Never choose arbitrarily between conflicting submissions.
  if (matches.length !== 1) return property;
  const profile = matches[0].propertyProfile;
  if (!profile || profile.hasMultipleUnits !== true || !Array.isArray(profile.units))
    return property;
  return { ...property, hasMultipleUnits: true, units: profile.units };
}
