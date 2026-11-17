import { signOut } from "firebase/auth";
import { firebaseAuth, firestore, isFirebaseConfigured } from "@/lib/firebase-core";

export async function signOutUser() {
  if (!firebaseAuth || !firestore || !isFirebaseConfigured)
    throw new Error(
      "Firebase is not configured. Add the public VITE_FIREBASE_* values before using accounts.",
    );
  await signOut(firebaseAuth);
}
