const preloadedImages = new Set<string>();

export const DEFAULT_STAY_FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=960&q=75";

export function normalizeMediaUrl(src?: string | null): string {
  if (typeof src !== "string") return "";
  return src.trim();
}

export function getOptimizedMediaUrl(src?: string | null, width = 640, quality = 75): string {
  const clean = normalizeMediaUrl(src);
  if (!clean) return "";
  if (clean.includes("images.unsplash.com")) {
    let updated = clean;
    updated = /([?&])w=\d+/.test(updated)
      ? updated.replace(/([?&])w=\d+/, `$1w=${width}`)
      : `${updated}${updated.includes("?") ? "&" : "?"}w=${width}`;
    updated = /([?&])q=\d+/.test(updated)
      ? updated.replace(/([?&])q=\d+/, `$1q=${quality}`)
      : `${updated}&q=${quality}`;
    if (!/[?&]auto=/.test(updated)) {
      updated = `${updated}&auto=format`;
    }
    return updated;
  }
  return clean;
}

export function getResponsiveMediaSrcSet(src?: string | null): string | undefined {
  const clean = normalizeMediaUrl(src);
  if (!clean || !clean.includes("images.unsplash.com")) return undefined;
  return [400, 640, 960, 1400]
    .map((width) => `${getOptimizedMediaUrl(clean, width, 75)} ${width}w`)
    .join(", ");
}

/**
 * Warms browser image cache on hover/focus so property hero photos render instantly upon navigation.
 */
export function preloadMediaImage(src?: string | null, width = 960): void {
  if (typeof window === "undefined" || typeof Image === "undefined") return;
  const target = getOptimizedMediaUrl(src, width);
  if (!target || preloadedImages.has(target)) return;
  if (preloadedImages.size >= 48) {
    const first = preloadedImages.values().next().value;
    if (first) preloadedImages.delete(first);
  }
  preloadedImages.add(target);
  const img = new Image();
  img.decoding = "async";
  img.src = target;
}
