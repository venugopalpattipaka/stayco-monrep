import { firestore, isFirebaseConfigured } from "@/lib/firebase-core";
import { wishlistSchema } from "@/services/validation";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import type { WishlistDocument } from "@/types/firestore";

function ready() {
  if (!firestore || !isFirebaseConfigured)
    throw new Error("Firebase is not configured. Wishlist data cannot be saved yet.");
}
export async function addWishlistItem(userId: string, propertyId: string, propertySlug: string) {
  ready();
  const data = wishlistSchema.parse({ propertyId, propertySlug });
  await setDoc(
    doc(firestore!, "wishlists", `${userId}_${data.propertyId}`),
    {
      userId,
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}
export async function removeWishlistItem(userId: string, propertyId: string) {
  ready();
  await deleteDoc(doc(firestore!, "wishlists", `${userId}_${propertyId}`));
}
export async function getWishlistItems(userId: string) {
  ready();
  const snapshot = await getDocs(
    query(
      collection(firestore!, "wishlists"),
      where("userId", "==", userId),
      orderBy("createdAt", "desc"),
    ),
  );
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as WishlistDocument);
}
