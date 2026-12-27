import { useEffect, useSyncExternalStore } from "react";
import { collection, onSnapshot, query, where, type Unsubscribe } from "firebase/firestore";
import { firestore, isFirebaseConfigured } from "@/lib/firebase";
import {
  addWishlistItem,
  getWishlistItems,
  removeWishlistItem,
} from "@/services/wishlistService";

type WishlistSnapshot = {
  userId: string | null;
  propertyIds: ReadonlySet<string>;
  propertySlugs: ReadonlySet<string>;
  loaded: boolean;
};

let currentSnapshot: WishlistSnapshot = {
  userId: null,
  propertyIds: new Set<string>(),
  propertySlugs: new Set<string>(),
  loaded: false,
};

let activeUnsubscribe: Unsubscribe | null = null;
let subscribedUserId: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function setSnapshot(next: WishlistSnapshot) {
  currentSnapshot = next;
  emit();
}

function subscribeStore(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return currentSnapshot;
}

function ensureUserSubscription(userId: string | null) {
  if (subscribedUserId === userId) return;

  if (activeUnsubscribe) {
    activeUnsubscribe();
    activeUnsubscribe = null;
  }
  subscribedUserId = userId;

  if (!userId || !isFirebaseConfigured || !firestore) {
    setSnapshot({
      userId,
      propertyIds: new Set<string>(),
      propertySlugs: new Set<string>(),
      loaded: !userId,
    });
    return;
  }

  // Keep any optimistic entries for the same user, reset when switching users
  setSnapshot({
    userId,
    propertyIds: new Set<string>(),
    propertySlugs: new Set<string>(),
    loaded: false,
  });

  try {
    const q = query(collection(firestore, "wishlists"), where("userId", "==", userId));
    activeUnsubscribe = onSnapshot(
      q,
      (snap) => {
        if (subscribedUserId !== userId) return;
        const ids = new Set<string>();
        const slugs = new Set<string>();
        for (const docSnap of snap.docs) {
          const data = docSnap.data() as { propertyId?: unknown; propertySlug?: unknown };
          if (typeof data.propertyId === "string" && data.propertyId.trim()) {
            ids.add(data.propertyId.trim());
          }
          if (typeof data.propertySlug === "string" && data.propertySlug.trim()) {
            slugs.add(data.propertySlug.trim());
          }
        }
        setSnapshot({
          userId,
          propertyIds: ids,
          propertySlugs: slugs,
          loaded: true,
        });
      },
      () => {
        // Fallback to one-shot fetch if listener fails
        if (subscribedUserId !== userId) return;
        void getWishlistItems(userId)
          .then((items) => {
            if (subscribedUserId !== userId) return;
            const ids = new Set<string>();
            const slugs = new Set<string>();
            for (const item of items) {
              if (item.propertyId) ids.add(item.propertyId);
              if (item.propertySlug) slugs.add(item.propertySlug);
            }
            setSnapshot({
              userId,
              propertyIds: ids,
              propertySlugs: slugs,
              loaded: true,
            });
          })
          .catch(() => {
            if (subscribedUserId !== userId) return;
            setSnapshot({ ...currentSnapshot, loaded: true });
          });
      },
    );
  } catch {
    void getWishlistItems(userId)
      .then((items) => {
        if (subscribedUserId !== userId) return;
        const ids = new Set<string>();
        const slugs = new Set<string>();
        for (const item of items) {
          if (item.propertyId) ids.add(item.propertyId);
          if (item.propertySlug) slugs.add(item.propertySlug);
        }
        setSnapshot({
          userId,
          propertyIds: ids,
          propertySlugs: slugs,
          loaded: true,
        });
      })
      .catch(() => undefined);
  }
}

export function markWishlistSavedLocally(
  userId: string,
  propertyId: string,
  propertySlug: string,
) {
  if (currentSnapshot.userId && currentSnapshot.userId !== userId) return;
  const ids = new Set(currentSnapshot.propertyIds);
  const slugs = new Set(currentSnapshot.propertySlugs);
  ids.add(propertyId);
  if (propertySlug) slugs.add(propertySlug);
  setSnapshot({
    userId,
    propertyIds: ids,
    propertySlugs: slugs,
    loaded: true,
  });
}

export function markWishlistRemovedLocally(
  userId: string,
  propertyId: string,
  propertySlug?: string,
) {
  if (currentSnapshot.userId && currentSnapshot.userId !== userId) return;
  const ids = new Set(currentSnapshot.propertyIds);
  const slugs = new Set(currentSnapshot.propertySlugs);
  ids.delete(propertyId);
  if (propertySlug) slugs.delete(propertySlug);
  setSnapshot({
    userId,
    propertyIds: ids,
    propertySlugs: slugs,
    loaded: true,
  });
}

export async function toggleWishlistEntry(
  userId: string,
  propertyId: string,
  propertySlug: string,
  currentlySaved: boolean,
): Promise<"saved" | "removed"> {
  if (currentlySaved) {
    markWishlistRemovedLocally(userId, propertyId, propertySlug);
    try {
      await removeWishlistItem(userId, propertyId);
      return "removed";
    } catch (error) {
      markWishlistSavedLocally(userId, propertyId, propertySlug);
      throw error;
    }
  } else {
    markWishlistSavedLocally(userId, propertyId, propertySlug);
    try {
      await addWishlistItem(userId, propertyId, propertySlug);
      return "saved";
    } catch (error) {
      markWishlistRemovedLocally(userId, propertyId, propertySlug);
      throw error;
    }
  }
}

export function resetWishlistStoreForTests() {
  if (activeUnsubscribe) {
    activeUnsubscribe();
    activeUnsubscribe = null;
  }
  subscribedUserId = null;
  currentSnapshot = {
    userId: null,
    propertyIds: new Set<string>(),
    propertySlugs: new Set<string>(),
    loaded: false,
  };
  emit();
}

export function useWishlist(userId: string | null | undefined) {
  const normalizedUid = userId ?? null;
  useEffect(() => {
    ensureUserSubscription(normalizedUid);
  }, [normalizedUid]);

  const snapshot = useSyncExternalStore(subscribeStore, getSnapshot, getSnapshot);

  const isSaved = (propertyId: string, propertySlug?: string) => {
    if (!normalizedUid || snapshot.userId !== normalizedUid) return false;
    if (snapshot.propertyIds.has(propertyId)) return true;
    if (propertySlug && snapshot.propertySlugs.has(propertySlug)) return true;
    return false;
  };

  return {
    propertyIds: snapshot.userId === normalizedUid ? snapshot.propertyIds : new Set<string>(),
    loaded: snapshot.userId === normalizedUid ? snapshot.loaded : false,
    isSaved,
  };
}
