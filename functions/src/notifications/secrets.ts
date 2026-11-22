import { defineSecret } from "firebase-functions/params";

export const aisensyApiKey = defineSecret("AISENSY_API_KEY");
export const brevoApiKey = defineSecret("BREVO_API_KEY");

// Only bind secrets that are provisioned in Secret Manager
export const allNotificationSecrets = [
  aisensyApiKey,
  brevoApiKey,
];


