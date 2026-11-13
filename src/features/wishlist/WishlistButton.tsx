import { useAuth } from "@/features/auth/AuthProvider";
import { addWishlistItem } from "@/services/wishlistService";
import { useState } from "react";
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
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  return (
    <button
      type="button"
      onClick={async () => {
        if (!isConfigured) {
          setStatus("error");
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
        try {
          await addWishlistItem(user.uid, propertyId, propertySlug);
          setStatus("saved");
          toast.success("Saved to your wishlist!");
        } catch {
          setStatus("error");
          toast.error("Could not save to wishlist. Please try again.");
        }
      }}
      className={
        iconOnly
          ? "focus-ring flex h-11 w-11 items-center justify-center rounded-full text-blue-600 hover:bg-blue-50"
          : "focus-ring rounded-full border border-[var(--color-border-strong)] px-4 py-2 text-sm font-semibold text-[var(--color-navy)]"
      }
      aria-label={
        status === "saved"
          ? "Saved to wishlist"
          : status === "error"
            ? "Saving unavailable. Try again"
            : "Save property to wishlist"
      }
      aria-live="polite"
    >
      {iconOnly ? (
        <>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-6 w-6"
            fill={status === "saved" ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
          </svg>
          <span className="sr-only">
            {status === "error"
              ? "Saving unavailable"
              : status === "saved"
                ? "Saved to wishlist"
                : "Save"}
          </span>
        </>
      ) : (
        <>
          {status === "saved" ? "Saved to wishlist" : "Save"}
          {status === "error" ? " (unavailable)" : ""}
        </>
      )}
    </button>
  );
}
