import { EmptyState } from "@/components/EmptyState";
import { PropertyCardSkeleton } from "@/components/ui/PropertyCardSkeleton";
import { PropertyCard } from "@/components/PropertyCard";
import { MobilePropertyCard } from "@/mobile/MobilePropertyCard";
import { isNativePlatform } from "@/platform";
import { AccountShell } from "@/pages/AccountProfilePage";
import { useAuth } from "@/features/auth/AuthProvider";
import { useWishlist } from "@/features/wishlist/useWishlist";
import { properties } from "@/data/properties";
import { getWishlistItems } from "@/services/wishlistService";
import { toProperty } from "@/services/propertyService";
import { firestore } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import type { Property } from "@/types/property";
import type { OwnerPropertyDraft } from "@/types/firestore";

export function AccountWishlistPage() {
  const { user } = useAuth();
  const { propertyIds: liveWishlistIds, loaded: liveWishlistLoaded } = useWishlist(user?.uid);
  const [savedProperties, setSavedProperties] = useState<Property[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    let active = true;

    async function loadWishlist() {
      try {
        const items = await getWishlistItems(user!.uid);
        if (!active) return;

        const resolved: Property[] = [];
        const missingIds: string[] = [];

        // First pass: match with static catalogue
        for (const item of items) {
          const match = properties.find((p) => p.id === item.propertyId);
          if (match) {
            resolved.push(match);
          } else {
            missingIds.push(item.propertyId);
          }
        }

        // Second pass: fetch any dynamic Firestore properties
        if (missingIds.length > 0 && firestore) {
          const fetched = await Promise.all(
            missingIds.map(async (propId) => {
              try {
                const snap = await getDoc(doc(firestore!, "properties", propId));
                if (snap.exists()) {
                  return toProperty(
                    snap.id,
                    snap.data() as OwnerPropertyDraft & Record<string, unknown>,
                  );
                }
              } catch {
                // Ignore individual fetch failure
              }
              return null;
            }),
          );

          for (const p of fetched) {
            if (p) resolved.push(p);
          }
        }

        if (active) {
          setSavedProperties(resolved);
        }
      } catch (reason: unknown) {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Could not load saved stays.");
          setSavedProperties([]);
        }
      }
    }

    void loadWishlist();
    return () => {
      active = false;
    };
  }, [user]);

  const visibleProperties =
    savedProperties === null
      ? null
      : liveWishlistLoaded
        ? savedProperties.filter((p) => liveWishlistIds.has(p.id))
        : savedProperties;

  return (
    <AccountShell title="Wishlist">
      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-[var(--color-error-bg)] p-4 text-sm text-[var(--color-navy)]"
        >
          {error}
        </p>
      ) : visibleProperties === null ? (
        <div className="grid gap-5 md:grid-cols-2">
          <PropertyCardSkeleton />
          <PropertyCardSkeleton />
        </div>
      ) : visibleProperties.length ? (
        <div className={isNativePlatform() ? "space-y-4" : "grid gap-5 md:grid-cols-2"}>
          {visibleProperties.map((property) =>
            isNativePlatform() ? (
              <MobilePropertyCard key={property.id} property={property} />
            ) : (
              <PropertyCard key={property.id} property={property} />
            ),
          )}
        </div>
      ) : (
        <EmptyState
          title="No saved stays yet"
          description="Save a stay from its property page and it will appear here."
          ctaLabel="Explore stays"
        />
      )}
    </AccountShell>
  );
}
