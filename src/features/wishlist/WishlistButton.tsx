import { useAuth } from "@/features/auth/AuthProvider";
import { toggleWishlistEntry, useWishlist } from "@/features/wishlist/useWishlist";
import { useState, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

type Props = {
  propertyId: string;
  propertySlug: string;
  iconOnly?: boolean;
};

export function WishlistButton({ propertyId, propertySlug, iconOnly = false }: Props) {
  const { user, isConfigured } = useAuth();
  const navigate = useNavigate();
  const { isSaved } = useWishlist(user?.uid);
  const [busy, setBusy] = useState(false);
  const [hasError, setHasError] = useState(false);

  const saved = isSaved(propertyId, propertySlug);

  const handleClick = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (busy) return;

    if (!isConfigured) {
      setHasError(true);
      return;
    }
    if (!user) {
      sessionStorage.setItem(
        "stayco:wishlist-intent",
        JSON.stringify({ propertyId, propertySlug }),
      );
      navigate(`/login?redirect=${encodeURIComponent(`/properties/${propertySlug}`)}`);
      return;
    }

    setBusy(true);
    setHasError(false);
    try {
      const outcome = await toggleWishlistEntry(user.uid, propertyId, propertySlug, saved);
      if (outcome === "saved") {
        toast.success("Saved to your wishlist!");
      } else {
        toast.success("Removed from your wishlist.");
      }
    } catch {
      setHasError(true);
      toast.error(
        saved
          ? "Could not remove from wishlist. Please try again."
          : "Could not save to wishlist. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const heartSvg = (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={
        iconOnly
          ? `h-5 w-5 transition-transform duration-150 ${saved ? "scale-110 text-rose-500" : "text-slate-700"}`
          : `h-4 w-4 shrink-0 transition-transform duration-150 ${saved ? "scale-110 text-rose-500" : "text-current"}`
      }
      fill={saved ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.9"
    >
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
    </svg>
  );

  return (
    <button
      type="button"
      disabled={busy}
      onClick={(event) => void handleClick(event)}
      className={
        iconOnly
          ? `focus-ring flex h-10 w-10 items-center justify-center rounded-full transition ${
              saved
                ? "text-rose-500 hover:bg-rose-50"
                : "text-slate-700 hover:bg-rose-50 hover:text-rose-500"
            }`
          : `focus-ring inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
              saved
                ? "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100/80"
                : "border-[var(--color-border-strong)] text-[var(--color-navy)] hover:bg-slate-50"
            }`
      }
      aria-pressed={saved}
      aria-label={
        hasError
          ? "Wishlist unavailable. Try again"
          : saved
            ? "Remove property from wishlist"
            : "Save property to wishlist"
      }
      aria-live="polite"
    >
      {iconOnly ? (
        <>
          {heartSvg}
          <span className="sr-only">
            {hasError ? "Saving unavailable" : saved ? "Saved to wishlist" : "Save"}
          </span>
        </>
      ) : (
        <>
          {heartSvg}
          <span>{saved ? "Saved" : "Save"}</span>
          {hasError ? " (unavailable)" : ""}
        </>
      )}
    </button>
  );
}
