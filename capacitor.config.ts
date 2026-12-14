/// <reference types="@capacitor/splash-screen" />
/// <reference types="@capacitor/status-bar" />
/// <reference types="@capacitor/push-notifications" />
/// <reference types="@capacitor-firebase/authentication" />

import type { CapacitorConfig } from "@capacitor/cli";

// Optional local dev live-reload URL (e.g. CAPACITOR_SERVER_URL=http://192.168.1.10:8443)
// Never set for Play Store / App Store releases.
const liveReloadUrl = process.env.CAPACITOR_SERVER_URL?.trim();
const mobileAppTarget = (process.env.STAYCO_MOBILE_APP?.trim().toLowerCase() || "guest") as
  | "guest"
  | "host"
  | "admin"
  | "support";

const MOBILE_APP_PROFILES = {
  guest: {
    appId: "app.stayco.mobile",
    appName: "StayCo",
    webDir: process.env.STAYCO_MOBILE_APP ? "dist/guest-web" : "dist",
    iosBg: "#fffdf9",
  },
  host: {
    appId: "app.stayco.host",
    appName: "StayCo Host",
    webDir: "dist/host-web",
    iosBg: "#f8fafc",
  },
  admin: {
    appId: "app.stayco.admin",
    appName: "StayCo Admin",
    webDir: "dist/admin-web",
    iosBg: "#f8fafc",
  },
  support: {
    appId: "app.stayco.support",
    appName: "StayCo Support",
    webDir: "dist/support-web",
    iosBg: "#f8fafc",
  },
} as const;

const activeProfile =
  MOBILE_APP_PROFILES[mobileAppTarget in MOBILE_APP_PROFILES ? mobileAppTarget : "guest"];

const config: CapacitorConfig = {
  appId: activeProfile.appId,
  appName: activeProfile.appName,
  webDir: activeProfile.webDir,
  android: {
    allowMixedContent: false,
    backgroundColor: "#1b2e4b",
  },
  ios: {
    contentInset: "automatic",
    backgroundColor: activeProfile.iosBg,
    scrollEnabled: true,
  },
  server: {
    androidScheme: "https",
    iosScheme: "capacitor",
    ...(liveReloadUrl
      ? {
          url: liveReloadUrl,
          cleartext: liveReloadUrl.startsWith("http://"),
        }
      : {}),
    allowNavigation: [
      "https://stayco.app",
      "https://*.stayco.app",
      "https://*.firebaseapp.com",
      "https://*.googleapis.com",
      "https://api.razorpay.com",
      "https://*.razorpay.com",
      "https://checkout.razorpay.com",
    ],
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: "#1b2e4b",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: false,
      style: "LIGHT",
      backgroundColor: "#ffffff",
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
    FirebaseAuthentication: {
      skipNativeAuth: true,
      providers: ["google.com", "phone"],
    },
  },
};

export default config;
