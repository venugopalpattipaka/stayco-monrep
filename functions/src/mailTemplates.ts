import { z } from "zod";
import { allowedAppOrigins, appSite, emailSite } from "./environmentSafety.js";

export const templateIds = [
  "welcome_guest",
  "welcome_host",
  "booking_request",
  "booking_pending",
  "booking_confirmed",
  "booking_reminder",
  "booking_cancelled",
  "payment_pending",
  "payment_success",
  "review_request",
  "admin_property_submission",
  "admin_host_application",
  "admin_booking_issue",
  "admin_payment_failed",
  "admin_refund_request",
  "admin_support_query",
  "support_update",
] as const;
export type TemplateId = (typeof templateIds)[number];
export function emailActionUrl(type: TemplateId, bookingId?: string, owner = false) {
  const record = bookingId ? encodeURIComponent(bookingId) : "";
  const adminPaths: Partial<Record<TemplateId, { app: "admin" | "support" | "guest"; path: string }>> = {
    admin_property_submission: { app: "admin", path: `/admin/properties${record ? `/${record}` : ""}` },
    admin_host_application: {
      app: "admin",
      path: `/admin/property-submissions${record ? `/${record}` : ""}`,
    },
    admin_booking_issue: { app: "admin", path: `/admin/bookings${record ? `?record=${record}` : ""}` },
    admin_payment_failed: { app: "admin", path: `/admin/bookings${record ? `?record=${record}` : ""}` },
    admin_refund_request: { app: "admin", path: `/admin/bookings${record ? `?record=${record}` : ""}` },
    admin_support_query: { app: "support", path: `/admin/support${record ? `?record=${record}` : ""}` },
    support_update: { app: "guest", path: "/contact" },
  };
  const adminTarget = adminPaths[type];
  if (adminTarget) {
    return `${appSite(adminTarget.app)}/login?redirect=${encodeURIComponent(adminTarget.path)}`;
  }
  const isHostTarget = type === "welcome_host" || owner || type === "booking_request";
  const targetOrigin = isHostTarget ? appSite("host") : appSite("guest");
  const destination =
    type === "welcome_guest"
      ? "/account/profile"
      : type === "welcome_host"
        ? "/host/dashboard"
        : owner || type === "booking_request"
          ? "/host/bookings"
          : bookingId
            ? `/booking/${encodeURIComponent(bookingId)}`
            : "/account/bookings";
  return `${targetOrigin}/login?redirect=${encodeURIComponent(destination)}`;
}
export const variables = [
  "name",
  "property",
  "bookingId",
  "checkIn",
  "checkOut",
  "amount",
  "paymentId",
  "status",
  "recordId",
  "subject",
  "message",
];
export const templateSchema = z
  .object({
    subject: z
      .string()
      .trim()
      .min(3)
      .max(160)
      .regex(/^[^\r\n]+$/),
    heading: z.string().trim().min(3).max(120),
    body: z.string().trim().min(10).max(5000),
    button: z.string().trim().min(2).max(50),
    enabled: z.boolean(),
  })
  .strict()
  .refine(
    (t) =>
      [t.subject, t.heading, t.body, t.button].every((s) =>
        [...s.matchAll(/{{(.*?)}}/g)].every((m) => variables.includes(m[1].trim())),
      ),
    "Use only the supported template variables.",
  );
export type MailTemplate = z.infer<typeof templateSchema>;
const make = (
  subject: string,
  heading: string,
  body: string,
  button = "View booking",
): MailTemplate => ({ subject, heading, body, button, enabled: true });
export const defaults: Record<TemplateId, MailTemplate> = {
  support_update: make(
    "StayCo support update: {{subject}}",
    "An update from our support team",
    "Hello {{name}},\nTicket: {{recordId}}\nStatus: {{status}}\n\n{{message}}\n\nReply to this email if you need more help and include your ticket reference.",
    "Contact StayCo",
  ),
  admin_property_submission: make(
    "Property review needed: {{property}}",
    "A property is ready for review",
    "Hello {{name}},\n{{property}} has been submitted for review. Check the photos, property information, pricing and policies before deciding.\nRecord: {{recordId}}\nStatus: {{status}}",
    "Review property",
  ),
  admin_host_application: make(
    "New Host application requires review",
    "Meet your next Host",
    "Hello {{name}},\nA Host application is awaiting review. Open the submission to review the details and approve or reject it.\nRecord: {{recordId}}\nProperty: {{property}}",
    "Review Host application",
  ),
  admin_booking_issue: make(
    "Booking needs attention: {{bookingId}}",
    "Review this booking update",
    "Hello {{name}},\nBooking {{bookingId}} is now {{status}}. Review the booking and determine whether follow-up is needed.\nProperty: {{property}}\nDates: {{checkIn}} to {{checkOut}}",
    "Review booking",
  ),
  admin_payment_failed: make(
    "Payment failed: {{bookingId}}",
    "A payment needs investigation",
    "Hello {{name}},\nA payment failure was recorded for booking {{bookingId}}. Check the booking and payment provider records before contacting the Guest.\nProperty: {{property}}\nBooking total: {{amount}}\nThis notice does not authorize a charge or refund.",
    "Investigate payment",
  ),
  admin_refund_request: make(
    "Refund review required: {{bookingId}}",
    "A refund is awaiting review",
    "Hello {{name}},\nBooking {{bookingId}} is marked refund pending. Review the cancellation policy and verified payment records before taking further action.\nProperty: {{property}}\nBooking total: {{amount}}\nThis notice does not confirm that a refund was processed.",
    "Review refund request",
  ),
  admin_support_query: make(
    "New support query: {{subject}}",
    "Someone needs a hand",
    "Hello {{name}},\nA new support query is awaiting attention. Open the record to read the message and contact details.\nSubject: {{subject}}\nRecord: {{recordId}}",
    "View support query",
  ),
  welcome_guest: make(
    "Welcome to StayCo, {{name}}",
    "Your next memory starts here",
    "Hello {{name}},\nWelcome to StayCo. Discover farm stays, villas, cottages and memorable escapes. Complete your profile to make your next booking easier.\nWe look forward to helping you find your next stay.",
    "Complete your profile",
  ),
  welcome_host: make(
    "Welcome to hosting with StayCo",
    "Make room for new memories",
    "Hello {{name}},\nWelcome to the StayCo Host community. Showcase your property, manage availability and track your reservations from your dashboard.\nListings are subject to review before publication.",
    "Open Host dashboard",
  ),
  booking_request: make(
    "New booking request: {{property}}",
    "A Guest would love to stay",
    "Hello {{name}},\nYou have a booking request for {{property}}.\nDates: {{checkIn}} to {{checkOut}}\nBooking: {{bookingId}}\nReview the request in your Host dashboard.",
    "Review booking request",
  ),
  booking_pending: make(
    "Your StayCo booking is pending",
    "Your stay is taking shape",
    "Hello {{name}},\nYour booking for {{property}} is pending.\nDates: {{checkIn}} to {{checkOut}}\nBooking: {{bookingId}}\nStatus: {{status}}\nYour stay is not confirmed yet. Open the booking for the next step.",
  ),
  booking_confirmed: make(
    "Confirmed: your stay at {{property}}",
    "Let the countdown begin",
    "Hello {{name}},\nYour booking at {{property}} is confirmed.\nDates: {{checkIn}} to {{checkOut}}\nBooking: {{bookingId}}\nTotal: {{amount}}\nView your booking for stay details.",
  ),
  booking_reminder: make(
    "Your StayCo check-in is tomorrow",
    "Your getaway is almost here",
    "Hello {{name}},\nYour stay at {{property}} begins tomorrow, {{checkIn}}. Check-out is {{checkOut}}.\nReview your booking and house rules before travelling.\nBooking: {{bookingId}}",
  ),
  booking_cancelled: make(
    "Booking update: {{property}}",
    "Your booking has been closed",
    "Hello {{name}},\nBooking {{bookingId}} for {{property}} is now {{status}}.\nDates: {{checkIn}} to {{checkOut}}\nAny refund is subject to the applicable policy and payment review. This email does not confirm a refund.",
  ),
  payment_pending: make(
    "Payment pending for {{property}}",
    "One more step to your stay",
    "Hello {{name}},\nPayment of {{amount}} is pending for booking {{bookingId}}.\nThis is a payment reminder, not a payment receipt. Open your booking to check the payment window and continue securely.",
  ),
  payment_success: make(
    "StayCo payment receipt: {{bookingId}}",
    "Payment received",
    "Hello {{name}},\nWe received {{amount}} for {{property}}.\nBooking: {{bookingId}}\nPayment reference: {{paymentId}}\nDates: {{checkIn}} to {{checkOut}}\nPlease retain this payment acknowledgement for your records. This is not a tax invoice.",
  ),
  review_request: make(
    "How was your stay at {{property}}?",
    "Share a little of your experience",
    "Hello {{name}},\nWe hope you enjoyed your stay at {{property}}. Your feedback helps future Guests and our Hosts.\nReply to this email to share your experience with our support team.",
    "View your stay",
  ),
};
export function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}
export function renderTemplate(template: MailTemplate, data: Record<string, string>, url: string) {
  const allowedOrigins = allowedAppOrigins();
  allowedOrigins.add(emailSite());
  if (!allowedOrigins.has(new URL(url).origin)) throw new Error("Invalid email destination");
  const fill = (s: string) => s.replace(/{{\s*(\w+)\s*}}/g, (_, key: string) => data[key] ?? "");
  const subject = fill(template.subject).replace(/[\r\n]/g, " ");
  const heading = fill(template.heading);
  const body = fill(template.body);
  const button = fill(template.button);
  const site = emailSite();
  const htmlContent = `<!doctype html><html><body style="margin:0;background:#f6f3ed;color:#1b2e4b;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:auto;background:white;border:1px solid #e1e5eb;border-radius:24px"><tr><td style="padding:28px 32px;background:#1b2e4b;color:white;border-radius:24px 24px 0 0;font:32px Georgia,serif">StayCo <span style="font:11px Arial,sans-serif;letter-spacing:2px;color:#e8c593">CREATING MEMORIES</span></td></tr><tr><td style="padding:32px"><h1 style="font:30px Georgia,serif;margin:0 0 24px">${escapeHtml(heading)}</h1><div style="font-size:15px;line-height:1.8;color:#52627b">${escapeHtml(body).replace(/\n/g, "<br>")}</div><p style="margin:28px 0"><a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 24px;background:#995c16;color:#fff;text-decoration:none;border-radius:24px">${escapeHtml(button)}</a></p><p style="font-size:12px;line-height:1.8;color:#63718a">Need a hand? Reply to <a href="mailto:support@staycationinfra.com">support@staycationinfra.com</a></p></td></tr></table><p style="text-align:center;font-size:12px;color:#63718a">StayCo · Thoughtful stays. Lasting memories.<br><a href="${site}/">${new URL(site).host}</a></p></td></tr></table></body></html>`;
  return {
    subject,
    htmlContent,
    textContent: `${heading}\n\n${body}\n\n${button}: ${url}\n\nSupport: support@staycationinfra.com`,
  };
}
