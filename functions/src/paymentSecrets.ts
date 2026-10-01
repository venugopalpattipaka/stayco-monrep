import { defineSecret } from "firebase-functions/params";

export const paymentSecrets = [
  defineSecret("RAZORPAY_KEY_ID"),
  defineSecret("RAZORPAY_KEY_SECRET"),
];
export const webhookSecrets = [...paymentSecrets, defineSecret("RAZORPAY_WEBHOOK_SECRET")];
