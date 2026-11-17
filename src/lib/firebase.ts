import { connectFunctionsEmulator, getFunctions } from "firebase/functions";
import { connectStorageEmulator, getStorage } from "firebase/storage";
export * from "./firebase-core";
import { firebaseApp } from "./firebase-core";

export const firebaseStorage = firebaseApp ? getStorage(firebaseApp) : null;
export const firebaseFunctions = firebaseApp ? getFunctions(firebaseApp, "asia-south1") : null;

if (firebaseApp && import.meta.env.VITE_USE_FIREBASE_EMULATORS === "true") {
  const host = window.location.hostname;
  connectStorageEmulator(firebaseStorage!, host, 9199);
  connectFunctionsEmulator(firebaseFunctions!, host, 5001);
}
