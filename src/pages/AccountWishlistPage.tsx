import { EmptyState } from "@/components/EmptyState";
import { PropertyCardSkeleton } from "@/components/ui/PropertyCardSkeleton";
import { PropertyCard } from "@/components/PropertyCard";
import { AccountShell } from "@/pages/AccountProfilePage";
import { useAuth } from "@/features/auth/AuthProvider";
import { properties } from "@/data/properties";
import { getWishlistItems } from "@/services/wishlistService";
import { useEffect, useState } from "react";
import type { WishlistDocument } from "@/types/firestore";

export function AccountWishlistPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<WishlistDocument[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!user) return;
    getWishlistItems(user.uid)
      .then(setItems)
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "Could not load saved stays."),
      );
  }, [user]);
  const saved = properties.filter((property) =>
    items?.some((item) => item.propertyId === property.id),
  );
  return (
    <AccountShell title="Wishlist">
      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-[var(--color-error-bg)] p-4 text-sm text-[var(--color-navy)]"
        >
          {error}
        </p>
      ) : items === null ? (
        <div className="grid gap-5 md:grid-cols-2">
          <PropertyCardSkeleton />
          <PropertyCardSkeleton />
        </div>
      ) : saved.length ? (
        <div className="grid gap-5 md:grid-cols-2">
          {saved.map((property) => (
            <PropertyCard key={property.id} property={property} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No saved stays yet"
          description="Save a stay from its property page and it will appear here."
        />
      )}
    </AccountShell>
  );
}
