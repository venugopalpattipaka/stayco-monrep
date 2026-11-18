import { defineSecret } from "firebase-functions/params";

export const aisensyApiKey = defineSecret("AISENSY_API_KEY");
export const brevoApiKey = defineSecret("BREVO_API_KEY");
export const twilioAccountSid = defineSecret("TWILIO_ACCOUNT_SID");
export const twilioAuthToken = defineSecret("TWILIO_AUTH_TOKEN");
export const twilioFromNumber = defineSecret("TWILIO_FROM_NUMBER");
export const msg91AuthKey = defineSecret("MSG91_AUTH_KEY");

export const allNotificationSecrets = [
  aisensyApiKey,
  brevoApiKey,
  twilioAccountSid,
  twilioAuthToken,
  twilioFromNumber,
  msg91AuthKey,
];

