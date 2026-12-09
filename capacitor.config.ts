/// <reference types="@capacitor/splash-screen" />
/// <reference types="@capacitor/status-bar" />
/// <reference types="@capacitor/push-notifications" />
/// <reference types="@capacitor-firebase/authentication" />

import type { CapacitorConfig } from "@capacitor/cli";

// Optional local dev live-reload URL (e.g. CAPACITOR_SERVER_URL=http://192.168.1.10:8443)
// Never set for Play Store / App Store releases.
const liveReloadUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: "app.stayco.mobile",
  appName: "StayCo",
  webDir: "dist",
  android: {
    allowMixedContent: false,
    backgroundColor: "#1b2e4b",
  },
  ios: {
    contentInset: "automatic",
    backgroundColor: "#fffdf9",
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
