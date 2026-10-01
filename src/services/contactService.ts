import { firebaseFunctions, isFirebaseConfigured } from "@/lib/firebase";
import { httpsCallable } from "firebase/functions";

export type ContactTopic = "question" | "suggestion" | "hosting" | "collaboration" | "other";

export type ContactRequest = {
  name: string;
  email: string;
  category: ContactTopic;
  subject: string;
  message: string;
};

export async function submitContactRequest(input: ContactRequest) {
  if (!firebaseFunctions || !isFirebaseConfigured) {
    throw new Error("Contact requests need a configured Firebase project.");
  }
  const submit = httpsCallable<ContactRequest, { caseId: string }>(
    firebaseFunctions,
    "createSupportCase",
  );
  return (await submit(input)).data;
}
