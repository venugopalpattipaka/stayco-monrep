/// <reference types="@capacitor/splash-screen" />
/// <reference types="@capacitor/status-bar" />
/// <reference types="@capacitor/push-notifications" />
/// <reference types="@capacitor-firebase/authentication" />

import type { CapacitorConfig } from "@capacitor/cli";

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
