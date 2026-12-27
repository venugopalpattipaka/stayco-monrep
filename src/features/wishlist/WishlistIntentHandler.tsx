import { useAuth } from "@/features/auth/AuthProvider";
import { markWishlistSavedLocally } from "@/features/wishlist/useWishlist";
import { useEffect } from "react";

export function WishlistIntentHandler() {
  const { user, isConfigured } = useAuth();
  useEffect(() => {
    if (!user || !isConfigured) return;
    const raw = sessionStorage.getItem("stayco:wishlist-intent");
    if (!raw) return;
    try {
      const intent = JSON.parse(raw) as {
        propertyId?: string;
        propertySlug?: string;
      };
      if (intent.propertyId && intent.propertySlug) {
        markWishlistSavedLocally(user.uid, intent.propertyId, intent.propertySlug);
        void import("@/services/wishlistService")
          .then(({ addWishlistItem }) =>
            addWishlistItem(user.uid, intent.propertyId!, intent.propertySlug!),
          )
          .finally(() => sessionStorage.removeItem("stayco:wishlist-intent"));
      }
    } catch {
      sessionStorage.removeItem("stayco:wishlist-intent");
    }
  }, [user, isConfigured]);
  return null;
}
