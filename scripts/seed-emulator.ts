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

const projectId =
  process.env.FIREBASE_PROJECT_ID ??
  process.env.GCLOUD_PROJECT ??
  "demo-stayco-local";

const app = initializeApp({ projectId });
const db = getFirestore(app);

const emulator = process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080";
const [host, port] = emulator.split(":");
connectFirestoreEmulator(db, host, Number(port), { mockUserToken: "owner" });

try {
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
  console.log(`✔ Seeded ${properties.length} development properties into '${projectId}' at ${emulator}.`);
} catch (error) {
  console.error(
    `✖ Failed to seed properties to Firestore at ${emulator}:`,
    error instanceof Error ? error.message : error,
  );
  console.error("  Ensure Firebase emulators are running ('pnpm emulators').");
  process.exit(1);
}
