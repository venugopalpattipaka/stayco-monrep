import { defineSecret } from "firebase-functions/params";

export const brevoApiKey = defineSecret("BREVO_API_KEY");
export const whatsappAccessToken = defineSecret("WHATSAPP_ACCESS_TOKEN");
export const whatsappPhoneNumberId = defineSecret("WHATSAPP_PHONE_NUMBER_ID");
export const twilioAccountSid = defineSecret("TWILIO_ACCOUNT_SID");
export const twilioAuthToken = defineSecret("TWILIO_AUTH_TOKEN");
export const twilioFromNumber = defineSecret("TWILIO_FROM_NUMBER");
export const msg91AuthKey = defineSecret("MSG91_AUTH_KEY");

export const allNotificationSecrets = [
  brevoApiKey,
  whatsappAccessToken,
  whatsappPhoneNumberId,
  twilioAccountSid,
  twilioAuthToken,
  twilioFromNumber,
  msg91AuthKey,
];

