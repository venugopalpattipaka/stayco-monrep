import { initializeApp } from "firebase/app";
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getFirestore,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { properties } from "../src/data/properties";

const app = initializeApp({
  projectId: process.env.FIREBASE_PROJECT_ID ?? "stayo-local",
});
const db = getFirestore(app);
const emulator = process.env.FIRESTORE_EMULATOR_HOST;
if (!emulator) throw new Error("FIRESTORE_EMULATOR_HOST is required for seeding.");
const [host, port] = emulator.split(":");
connectFirestoreEmulator(db, host, Number(port));

await Promise.all(
  properties.map((property) =>
    setDoc(doc(collection(db, "properties"), property.id), {
      ...property,
      ownerId: "seed-owner",
      status: "published",
      approvalStatus: "approved",
      publishedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  ),
);
console.log(`Seeded ${properties.length} development properties.`);
