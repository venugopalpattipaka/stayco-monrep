import { business, isProduction } from "@/data/business";
import { usePropertyDetail } from "@/hooks/useProperties";
import type { Property } from "@/types/property";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";

type PageMeta = {
  title: string;
  description: string;
  indexable?: boolean;
  image?: string;
};

const pageMeta: Record<string, PageMeta> = {
  "/": {
    title: "Private villas, farmstays and stays in India",
    description:
      "Discover private villas, farmstays and cottages for considered getaways with StayCo.",
    indexable: true,
    image: "/brand/StayCo-optimized.webp",
  },
  "/about": {
    title: "About StayCo",
    description: "Learn about StayCo's approach to curated private stays in India.",
    indexable: true,
  },
  "/host": {
    title: "Host with StayCo",
    description: "Explore responsible hosting with StayCo.",
    indexable: true,
  },
  "/contact": {
    title: "Contact StayCo",
    description: "Send StayCo a question, hosting enquiry, or collaboration proposal.",
    indexable: true,
  },
  "/terms-and-conditions": {
    title: "StayCo Terms and Conditions",
    description: "Read the StayCo terms for guests, owners, and platform use.",
    indexable: true,
  },
  "/privacy-policies": {
    title: "StayCo Privacy Policy",
    description: "Read how StayCo collects, uses, shares, and protects personal information.",
    indexable: true,
  },
};

const privatePrefixes = [
  "/account",
  "/admin",
  "/booking",
  "/checkout",
  "/forgot-password",
  "/login",
  "/signup",
  "/host/",
  "/booking-invoice",
];

function isPropertyRoute(pathname: string) {
  return pathname.startsWith("/properties/") && pathname.length > "/properties/".length;
}

function isPrivateRoute(pathname: string) {
  return privatePrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function upsertMeta(name: string, content: string, property = false) {
  const selector = property ? `meta[property="${name}"]` : `meta[name="${name}"]`;
  const existing = document.head.querySelector<HTMLMetaElement>(selector);
  const element = existing ?? document.createElement("meta");
  element.setAttribute(property ? "property" : "name", name);
  element.content = content;
  if (!existing) document.head.append(element);
}

function removeMeta(name: string, property = false) {
  const selector = property ? `meta[property="${name}"]` : `meta[name="${name}"]`;
  document.head.querySelector<HTMLMetaElement>(selector)?.remove();
}

function absoluteUrl(pathOrUrl: string) {
  return new URL(pathOrUrl, `${business.siteUrl.replace(/\/$/, "")}/`).href;
}

function cleanDescription(value: string) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > 160 ? `${normalized.slice(0, 157).trimEnd()}…` : normalized;
}

function propertyMeta(property: Property): PageMeta {
  const location = property.publicLocation || property.location || property.region;
  return {
    title: `${property.title} in ${location}`,
    description: cleanDescription(property.summary || property.description),
    indexable: true,
    image: property.images.find(Boolean),
  };
}

function setStructuredData(pathname: string, meta: PageMeta, property: Property | null) {
  document.getElementById("stayco-structured-data")?.remove();
  if (!isProduction || meta.indexable === false) return;

  const url = absoluteUrl(pathname);
  const data = property
    ? {
        "@context": "https://schema.org",
        "@type": "LodgingBusiness",
        name: property.title,
        description: meta.description,
        url,
        image: property.images.filter(Boolean).map(absoluteUrl),
        address: {
          "@type": "PostalAddress",
          addressLocality: property.publicLocation || property.location || property.region,
          addressCountry: "IN",
        },
        ...(Number.isFinite(property.latitude) && Number.isFinite(property.longitude)
          ? {
              geo: {
                "@type": "GeoCoordinates",
                latitude: property.latitude,
                longitude: property.longitude,
              },
            }
          : {}),
        amenityFeature: property.amenities.filter(Boolean).map((name) => ({
          "@type": "LocationFeatureSpecification",
          name,
          value: true,
        })),
      }
    : {
        "@context": "https://schema.org",
        "@type": "Organization",
        name: business.name,
        url: absoluteUrl("/"),
        logo: absoluteUrl("/brand/StayCo-optimized.webp"),
        ...(business.supportEmail ? { email: business.supportEmail } : {}),
        sameAs: Object.values(business.social).filter(Boolean),
        mainEntityOfPage: {
          "@type": "WebSite",
          name: business.name,
          url: absoluteUrl("/"),
        },
      };

  const script = document.createElement("script");
  script.id = "stayco-structured-data";
  script.type = "application/ld+json";
  script.textContent = JSON.stringify(data);
  document.head.append(script);
}

export function Seo() {
  const location = useLocation();
  const propertyRoute = isPropertyRoute(location.pathname);
  const propertySlug = propertyRoute ? location.pathname.slice("/properties/".length) : "";
  const { data: property } = usePropertyDetail(propertySlug);

  useEffect(() => {
    const privateRoute = isPrivateRoute(location.pathname);
    const meta = propertyRoute
      ? property
        ? propertyMeta(property)
        : {
            title: "Stay details",
            description: "View stay details, availability and booking information on StayCo.",
            indexable: false,
          }
      : (pageMeta[location.pathname] ?? {
          title: "StayCo",
          description: "Curated private stays for memorable getaways.",
          indexable: false,
        });
    const indexable = isProduction && meta.indexable === true && !privateRoute;
    const url = absoluteUrl(location.pathname);
    const image = meta.image ? absoluteUrl(meta.image) : absoluteUrl("/brand/StayCo-optimized.webp");

    document.title = `${meta.title} | ${business.name}`;
    upsertMeta("description", meta.description);
    upsertMeta("robots", indexable ? "index,follow" : "noindex,nofollow");
    upsertMeta("og:title", `${meta.title} | ${business.name}`, true);
    upsertMeta("og:description", meta.description, true);
    upsertMeta("og:type", property ? "place" : "website", true);
    upsertMeta("og:url", url, true);
    upsertMeta("og:image", image, true);
    upsertMeta("og:site_name", business.name, true);
    upsertMeta("twitter:card", "summary_large_image");
    upsertMeta("twitter:title", `${meta.title} | ${business.name}`);
    upsertMeta("twitter:description", meta.description);
    upsertMeta("twitter:image", image);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.append(canonical);
    }
    canonical.href = url;
    setStructuredData(location.pathname, meta, propertyRoute ? property ?? null : null);

    return () => {
      removeMeta("twitter:title");
      removeMeta("twitter:description");
      removeMeta("twitter:image");
    };
  }, [location.pathname, property, propertyRoute]);

  return null;
}
