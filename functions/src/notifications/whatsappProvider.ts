import { whatsappAccessToken, whatsappPhoneNumberId, twilioAccountSid, twilioAuthToken, twilioFromNumber } from "./secrets.js";
import { buildBookingWhatsAppMessage } from "./templates.js";
import type { BookingNotificationContext, NotificationRecipient, ProviderDispatchResult } from "./types.js";

/** Normalize Indian and international mobile numbers into E.164 standard */
export function normalizePhoneNumber(rawPhone?: string): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+${digits}`;
  }
  if (rawPhone.startsWith("+") && digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  return null;
}

export async function sendBookingWhatsApp(
  recipient: NotificationRecipient,
  context: BookingNotificationContext,
): Promise<ProviderDispatchResult> {
  const phone = normalizePhoneNumber(recipient.phone);
  if (!phone) {
    return {
      status: "FAILED",
      provider: "whatsapp",
      errorReason: "Recipient phone number is missing or invalid for WhatsApp delivery.",
      retryable: false,
    };
  }

  // Respect opt-out if explicitly set
  if (recipient.whatsappOptIn === false) {
    return {
      status: "FAILED",
      provider: "whatsapp",
      errorReason: "Customer has opted out of WhatsApp notifications.",
      retryable: false,
    };
  }

  let metaToken = "";
  let metaPhoneId = "";
  let twilioSid = "";
  let twilioToken = "";
  let twilioFrom = "";

  try {
    metaToken = whatsappAccessToken.value() || process.env.WHATSAPP_ACCESS_TOKEN || "";
    metaPhoneId = whatsappPhoneNumberId.value() || process.env.WHATSAPP_PHONE_NUMBER_ID || "";
  } catch {
    metaToken = process.env.WHATSAPP_ACCESS_TOKEN || "";
    metaPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || "";
  }

  try {
    twilioSid = twilioAccountSid.value() || process.env.TWILIO_ACCOUNT_SID || "";
    twilioToken = twilioAuthToken.value() || process.env.TWILIO_AUTH_TOKEN || "";
    twilioFrom = twilioFromNumber.value() || process.env.TWILIO_FROM_NUMBER || "";
  } catch {
    twilioSid = process.env.TWILIO_ACCOUNT_SID || "";
    twilioToken = process.env.TWILIO_AUTH_TOKEN || "";
    twilioFrom = process.env.TWILIO_FROM_NUMBER || "";
  }

  const messageText = buildBookingWhatsAppMessage(recipient, context);

  // Priority 1: Meta WhatsApp Cloud API
  if (metaToken && metaPhoneId) {
    try {
      const response = await fetch(`https://graph.facebook.com/v21.0/${metaPhoneId}/messages`, {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: `Bearer ${metaToken}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: phone.replace(/^\+/, ""), // Meta expects country code + number without leading '+'
          type: "text",
          text: {
            preview_url: true,
            body: messageText,
          },
        }),
      });

      const result = (await response.json().catch(() => null)) as {
        messages?: Array<{ id: string }>;
        error?: { message: string; code: number };
      } | null;

      if (response.ok && result?.messages?.[0]?.id) {
        return {
          status: "ACCEPTED",
          provider: "meta_whatsapp",
          providerMessageId: result.messages[0].id,
        };
      }

      const errorMessage = result?.error?.message || `Meta WhatsApp API HTTP ${response.status}`;
      const isRetryable = response.status === 429 || response.status >= 500;

      return {
        status: isRetryable ? "RETRY_PENDING" : "FAILED",
        provider: "meta_whatsapp",
        errorReason: errorMessage,
        retryable: isRetryable,
      };
    } catch (err) {
      return {
        status: "RETRY_PENDING",
        provider: "meta_whatsapp",
        errorReason: err instanceof Error ? err.message : "Meta WhatsApp request timed out",
        retryable: true,
      };
    }
  }

  // Priority 2: Twilio WhatsApp
  if (twilioSid && twilioToken && twilioFrom) {
    try {
      const fromNumber = twilioFrom.startsWith("whatsapp:") ? twilioFrom : `whatsapp:${twilioFrom}`;
      const toNumber = `whatsapp:${phone}`;
      const form = new URLSearchParams({
        From: fromNumber,
        To: toNumber,
        Body: messageText,
      });

      const response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
        {
          method: "POST",
          signal: AbortSignal.timeout(15000),
          headers: {
            Authorization: `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        },
      );

      const result = (await response.json().catch(() => null)) as {
        sid?: string;
        message?: string;
        status?: string;
      } | null;

      if (response.ok && result?.sid) {
        return {
          status: "ACCEPTED",
          provider: "twilio_whatsapp",
          providerMessageId: result.sid,
        };
      }

      return {
        status: response.status >= 500 ? "RETRY_PENDING" : "FAILED",
        provider: "twilio_whatsapp",
        errorReason: result?.message || `Twilio WhatsApp HTTP ${response.status}`,
        retryable: response.status >= 500,
      };
    } catch (err) {
      return {
        status: "RETRY_PENDING",
        provider: "twilio_whatsapp",
        errorReason: err instanceof Error ? err.message : "Twilio WhatsApp request timed out",
        retryable: true,
      };
    }
  }

  // Fallback: No credentials configured
  return {
    status: "FAILED",
    provider: "meta_whatsapp",
    errorReason:
      "WhatsApp credentials not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Firebase secrets.",
    retryable: false,
  };
}

