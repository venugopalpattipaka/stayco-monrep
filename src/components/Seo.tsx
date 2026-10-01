import { business, isProduction } from "@/data/business";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";

type PageMeta = {
  title: string;
  description: string;
};

const pageMeta: Record<string, PageMeta> = {
  "/": {
    title: "Curated private stays in India",
    description:
      "Discover private villas, farmstays and cottages for considered getaways with StayCo.",
  },
  "/search": {
    title: "Search private stays",
    description: "Search curated StayCo stays by destination, dates, guests and amenities.",
  },
  "/about": {
    title: "About StayCo",
    description: "Learn about StayCo's approach to curated private stays in India.",
  },
  "/host": {
    title: "Host with StayCo",
    description: "Explore responsible hosting with StayCo.",
  },
  "/contact": {
    title: "Contact Us",
    description: "Send StayCo a question, suggestion, hosting enquiry, or collaboration proposal.",
  },
  "/terms-and-conditions": {
    title: "Terms and Conditions",
    description: "Read the StayCo Terms and Conditions for guests, owners, and platform use.",
  },
  "/privacy-policies": {
    title: "Privacy Policies",
    description: "Read how StayCo collects, uses, shares, and protects personal information.",
  },
};

function upsert(name: string, content: string, property = false) {
  const selector = property ? `meta[property="${name}"]` : `meta[name="${name}"]`;
  const existing = document.head.querySelector<HTMLMetaElement>(selector);
  const element = existing ?? document.createElement("meta");
  if (property) element.setAttribute("property", name);
  else element.setAttribute("name", name);
  element.content = content;
  if (!existing) document.head.append(element);
}

export function Seo() {
  const location = useLocation();
  useEffect(() => {
    const fallback = {
      title: "StayCo",
      description: "Curated private stays for memorable getaways.",
    };
    const meta = location.pathname.startsWith("/properties/")
      ? {
          title: "Stay details",
          description: "View stay details, availability and booking information on StayCo.",
        }
      : (pageMeta[location.pathname] ?? fallback);
    document.title = `${meta.title} | ${business.name}`;
    upsert("description", meta.description);
    upsert("robots", isProduction ? "index,follow" : "noindex,nofollow");
    upsert("og:title", `${meta.title} | ${business.name}`, true);
    upsert("og:description", meta.description, true);
    upsert("og:type", "website", true);
    upsert("twitter:card", "summary_large_image");
    if (business.siteUrl) {
      const url = `${business.siteUrl.replace(/\/$/, "")}${location.pathname}`;
      let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement("link");
        canonical.rel = "canonical";
        document.head.append(canonical);
      }
      canonical.href = url;
      upsert("og:url", url, true);
    }
  }, [location.pathname]);
  return null;
}
