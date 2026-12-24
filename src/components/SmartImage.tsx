import { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import {
  getOptimizedMediaUrl,
  getResponsiveMediaSrcSet,
  normalizeMediaUrl,
} from "@/utils/mediaUrl";

export type SmartImageProps = {
  src?: string | null;
  alt: string;
  className?: string;
  wrapperClassName?: string;
  widthHint?: number;
  sizes?: string;
  priority?: boolean;
  fallbackSrc?: string;
  fallbackLabel?: string;
  responsive?: boolean;
};

/**
 * Fast, layout-safe image renderer with skeleton shimmer, synchronous cache detection,
 * and automatic fallback recovery so broken or slow URLs never show broken browser icons.
 */
export function SmartImage({
  src,
  alt,
  className = "h-full w-full object-cover",
  wrapperClassName = "relative block h-full w-full overflow-hidden bg-slate-100",
  widthHint = 640,
  sizes,
  priority = false,
  fallbackSrc,
  fallbackLabel = "Photo unavailable",
  responsive = false,
}: SmartImageProps) {
  const initialSrc = getOptimizedMediaUrl(src, widthHint);
  const fallbackClean = normalizeMediaUrl(fallbackSrc);
  const [activeSrc, setActiveSrc] = useState(initialSrc);
  const [triedFallback, setTriedFallback] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(!initialSrc && !fallbackClean);

  useEffect(() => {
    const next = getOptimizedMediaUrl(src, widthHint);
    setActiveSrc(next || fallbackClean);
    setTriedFallback(!next && Boolean(fallbackClean));
    setLoaded(false);
    setFailed(!next && !fallbackClean);
  }, [src, widthHint, fallbackClean]);

  const handleError = () => {
    if (!triedFallback && fallbackClean && activeSrc !== fallbackClean) {
      setTriedFallback(true);
      setLoaded(false);
      setActiveSrc(fallbackClean);
      return;
    }
    setLoaded(true);
    setFailed(true);
  };

  if (failed || !activeSrc) {
    return (
      <span
        role={alt ? "img" : undefined}
        aria-label={alt || fallbackLabel}
        className={`${wrapperClassName} flex flex-col items-center justify-center gap-1.5 p-3 text-center text-xs font-medium text-slate-400`}
      >
        <ImageOff className="h-5 w-5 shrink-0 text-slate-300" aria-hidden="true" />
        <span className="line-clamp-2">{fallbackLabel}</span>
      </span>
    );
  }

  const srcSet = responsive ? getResponsiveMediaSrcSet(activeSrc) : undefined;

  return (
    <span className={wrapperClassName}>
      {!loaded && (
        <span aria-hidden="true" className="absolute inset-0 animate-pulse bg-slate-200/80" />
      )}
      <img
        src={activeSrc}
        srcSet={srcSet}
        sizes={srcSet ? sizes : undefined}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={handleError}
        ref={(node) => {
          if (node?.complete && node.naturalWidth > 0 && !loaded) {
            setLoaded(true);
          }
        }}
        className={`${className} transition-opacity duration-200 ${loaded ? "opacity-100" : "opacity-0"}`}
      />
    </span>
  );
}
