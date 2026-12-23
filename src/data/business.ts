const env = import.meta.env;

export const business = {
  name: env.VITE_PUBLIC_BUSINESS_NAME || "StayCo",
  siteUrl: env.VITE_PUBLIC_SITE_URL || "https://stayco.app",
  supportEmail: env.VITE_PUBLIC_SUPPORT_EMAIL || "",
  supportPhone: env.VITE_PUBLIC_SUPPORT_PHONE || "",
  address: env.VITE_PUBLIC_BUSINESS_ADDRESS || "",
  legalEntity: env.VITE_PUBLIC_LEGAL_ENTITY || "",
  gstin: env.VITE_PUBLIC_GSTIN || "",
  cin: env.VITE_PUBLIC_CIN || "",
  social: {
    instagram: env.VITE_PUBLIC_INSTAGRAM_URL || "",
    facebook: env.VITE_PUBLIC_FACEBOOK_URL || "",
    linkedin: env.VITE_PUBLIC_LINKEDIN_URL || "",
  },
};

export const isProduction = import.meta.env.PROD && Boolean(business.siteUrl);
