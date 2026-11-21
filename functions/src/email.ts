import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { defineSecret, defineString } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/https";
import { z } from "zod";
import {
  assertEmailDeliveryAllowed,
  emailDeliveryBlocked,
  emailSite,
} from "./environmentSafety.js";
import { emailActionUrl, renderTemplate, templateIds, templateSchema } from "./mailTemplates.js";

const brevoApiKey = defineSecret("BREVO_API_KEY");
const testRecipient = { value: () => process.env.BREVO_TEST_RECIPIENT || "" };

// This module deliberately exports no workflow sender or automatic triggers.
export const AUTOMATIC_WORKFLOW_EMAILS_ENABLED = false;
export function brevoFailure(status: number, body: unknown) {
  const message =
    body && typeof body === "object" && "message" in body && typeof body.message === "string"
      ? body.message.toLowerCase()
      : "";
  let advice = "Brevo rejected the request. Check the transactional email logs in Brevo.";
  if (message.includes("ip") && /unauthor|unrecogni|allowlist|whitelist/.test(message))
    advice =
      "Brevo blocked the server IP address. Review Authorized IPs in Brevo's security settings.";
  else if (/sender/.test(message))
    advice =
      "Brevo rejected the sender. Verify bookings@staycationinfra.com and its domain in Brevo.";
  else if (status === 401)
    advice =
      "Brevo authentication failed. Verify that BREVO_API_KEY contains an active Brevo API key (not an SMTP key), then redeploy the function.";
  else if (/credit|quota/.test(message))
    advice =
      "Brevo reports insufficient sending credits or quota. Check your transactional email allowance.";
  else if (status === 403 || /activat|suspend|account/.test(message))
    advice =
      "Brevo denied sending access. Check transactional email activation, account restrictions, and API key permissions in Brevo.";
  else if (status === 429) advice = "Brevo's sending limit was reached. Wait before retrying.";
  return `Brevo HTTP ${status}: ${advice}`;
}
const inputSchema = z.object({ recipient: z.string().trim().email().max(254) }).strict();
export const testEmailSchema = z.union([
  inputSchema,
  z
    .object({
      recipient: z.string().trim().email().max(254),
      templateId: z.enum(templateIds),
      template: templateSchema,
    })
    .strict(),
]);

export function testMessage(input: z.infer<typeof testEmailSchema>) {
  if ("template" in input) {
    const message = renderTemplate(
      {
        ...input.template,
        body: `SAMPLE EMAIL - fictional data for testing only.\n\n${input.template.body}`,
      },
      {
        name: "Sample Guest",
        property: "A StayCo nature retreat",
        bookingId: "STAYCO-PREVIEW",
        checkIn: "2026-10-10",
        checkOut: "2026-10-12",
        amount: "INR 10,800.00",
        paymentId: "pay_preview",
        status: "pending",
        recordId: "STAYCO-PREVIEW",
        subject: "Sample support question",
        message: "Our team has reviewed your request. This is a sample reply.",
      },
      emailActionUrl(input.templateId),
    );
    return { ...message, subject: `[TEST] ${message.subject}` };
  }
  return {
    subject: "StayCo transactional email test",
    textContent: `This is an Admin-requested StayCo test email.\n\nWebsite: ${emailSite()}/\nSupport: support@staycationinfra.com\n\nThis test does not change automatic email settings.`,
    htmlContent: `<h1>StayCo email test</h1><p>This is an Admin-requested StayCo test email.</p><p><a href="${emailSite()}/">Visit StayCo</a></p><p>Reply to this email to contact support@staycationinfra.com.</p><p>This test does not change automatic email settings.</p>`,
  };
}

export function validateTestRecipient(data: unknown, allowlistedRecipient: string) {
  const parsed = inputSchema.safeParse(data);
  if (!parsed.success)
    throw new HttpsError("invalid-argument", "Provide only a valid recipient email address.");
  const allowed = allowlistedRecipient.trim().toLowerCase();
  if (!z.string().email().safeParse(allowed).success)
    throw new HttpsError(
      "failed-precondition",
      "The test email recipient has not been configured.",
    );
  if (parsed.data.recipient.toLowerCase() !== allowed)
    throw new HttpsError("permission-denied", "This recipient is not allowlisted for test emails.");
  return allowed;
}

export function assertEmailAdmin(role: unknown, disabled: boolean) {
  if (disabled || !["super_admin", "operations_admin"].includes(String(role)))
    throw new HttpsError("permission-denied", "An active Admin account is required.");
}

export const sendAdminTestEmail = onCall(
  {
    region: "asia-south1",
    secrets: emailDeliveryBlocked() ? [] : [brevoApiKey],
    timeoutSeconds: 30,
    maxInstances: 2,
  },
  async (request) => {
    assertEmailDeliveryAllowed();
    if (!request.auth) throw new HttpsError("unauthenticated", "Sign in as an Admin first.");
    const account = await getAuth().getUser(request.auth.uid);
    assertEmailAdmin(account.customClaims?.role, account.disabled);
    const authenticatedAt = Number(request.auth.token.auth_time) * 1000;
    if (
      !Number.isFinite(authenticatedAt) ||
      authenticatedAt < Date.parse(account.tokensValidAfterTime ?? "1970-01-01")
    )
      throw new HttpsError("unauthenticated", "Your session was revoked. Sign in again.");
    const parsed = testEmailSchema.safeParse(request.data);
    if (!parsed.success)
      throw new HttpsError(
        "invalid-argument",
        "Check the recipient, template fields, and supported variables.",
      );
    const recipient = validateTestRecipient(
      { recipient: parsed.data.recipient },
      testRecipient.value(),
    );
    const message = testMessage(parsed.data);
    const apiKey = brevoApiKey.value();
    if (!apiKey)
      throw new HttpsError("failed-precondition", "The email provider secret is not configured.");

    const db = getFirestore();
    // This private collection is covered by the rules' default deny. A transaction
    // enforces the cooldown across concurrent callers and function instances.
    const state = db.doc("emailTestState/brevo");
    const attempt = db.collection("emailTestAttempts").doc();
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(state);
      const now = Date.now();
      if (now - Number(snapshot.data()?.lastAttemptAtMs ?? 0) < 60_000)
        throw new HttpsError("resource-exhausted", "Wait one minute before sending another test.");
      transaction.set(
        state,
        { lastAttemptAtMs: now, automaticWorkflowEmailsEnabled: false },
        { merge: true },
      );
      transaction.set(attempt, {
        adminId: account.uid,
        recipient,
        status: "sending",
        templateId: "templateId" in parsed.data ? parsed.data.templateId : null,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    let response: Response;
    try {
      response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        signal: AbortSignal.timeout(15_000),
        headers: {
          "api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          sender: { name: "StayCo", email: "bookings@staycationinfra.com" },
          replyTo: { name: "StayCo", email: "support@staycationinfra.com" },
          to: [{ email: recipient }],
          ...message,
          tags: ["stayco-admin-test"],
        }),
      });
    } catch {
      await attempt.update({ status: "unknown", updatedAt: FieldValue.serverTimestamp() });
      throw new HttpsError(
        "unavailable",
        "Delivery status is unknown. Check Brevo logs before retrying.",
      );
    }
    if (!response.ok) {
      const providerError = await response.json().catch(() => null);
      const explanation = brevoFailure(response.status, providerError);
      await attempt.update({
        status: "rejected",
        providerStatus: response.status,
        explanation,
        updatedAt: FieldValue.serverTimestamp(),
      });
      // Never expose provider response bodies, request headers, or secrets.
      throw new HttpsError("failed-precondition", explanation);
    }
    const result = (await response.json().catch(() => null)) as { messageId?: unknown } | null;
    if (typeof result?.messageId !== "string" || !result.messageId) {
      await attempt.update({ status: "unknown", updatedAt: FieldValue.serverTimestamp() });
      throw new HttpsError(
        "unavailable",
        "Brevo returned no message ID. Check Brevo logs before retrying.",
      );
    }
    await attempt.update({
      status: "accepted",
      messageId: result.messageId,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { status: "accepted", messageId: result.messageId, attemptId: attempt.id };
  },
);
