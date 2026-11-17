import { getApp, getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  config.apiKey && config.authDomain && config.projectId && config.appId,
);
// Staging Google Auth is enabled in Firebase; keep the UI resilient to stale env copies.
export const isGoogleAuthEnabled =
  import.meta.env.VITE_FIREBASE_GOOGLE_AUTH_ENABLED === "true" ||
  import.meta.env.VITE_FIREBASE_PROJECT_ID === "stayo-staging";
export const isPhoneAuthEnabled = import.meta.env.VITE_FIREBASE_PHONE_AUTH_ENABLED === "true";

export const firebaseApp = isFirebaseConfigured
  ? getApps().length
    ? getApp()
    : initializeApp(config)
  : null;
export const firebaseAuth = firebaseApp ? getAuth(firebaseApp) : null;
export const firestore = (() => {
  if (!firebaseApp) return null;
  if (typeof window !== "undefined" && typeof window.indexedDB !== "undefined") {
    try {
      return initializeFirestore(firebaseApp, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
    } catch {
      // Fallback if already initialized or restricted in the current environment.
    }
  }
  return getFirestore(firebaseApp);
})();

if (firebaseApp && import.meta.env.VITE_USE_FIREBASE_EMULATORS === "true") {
  const host = window.location.hostname;
  connectAuthEmulator(firebaseAuth!, `http://${host}:9099`, {
    disableWarnings: true,
  });
  const firestorePort = Number(import.meta.env.VITE_FIRESTORE_EMULATOR_PORT ?? 8080);
  connectFirestoreEmulator(firestore!, host, firestorePort);
}
