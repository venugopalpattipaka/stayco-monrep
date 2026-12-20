"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildBookingEmailContent = buildBookingEmailContent;
exports.buildBookingWhatsAppMessage = buildBookingWhatsAppMessage;
exports.buildBookingSmsMessage = buildBookingSmsMessage;
exports.buildCancellationEmailContent = buildCancellationEmailContent;
exports.buildCancellationWhatsAppMessage = buildCancellationWhatsAppMessage;
exports.buildCancellationSmsMessage = buildCancellationSmsMessage;
exports.buildPendingEmailContent = buildPendingEmailContent;
exports.buildFailedEmailContent = buildFailedEmailContent;
exports.buildPendingWhatsAppMessage = buildPendingWhatsAppMessage;
exports.buildFailedWhatsAppMessage = buildFailedWhatsAppMessage;
exports.buildPendingSmsMessage = buildPendingSmsMessage;
exports.buildFailedSmsMessage = buildFailedSmsMessage;
function escapeHtml(value) {
    return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
function formatINR(amount) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
    }).format(amount);
}
function buildBookingEmailContent(recipient, context) {
    const isHost = recipient.role === "host";
    const guestDisplayName = context.guestName?.trim() || "Guest";
    const heading = isHost
        ? `New Booking Confirmed: ${guestDisplayName}`
        : `Booking Confirmed! You're Going to ${context.propertyName}`;
    const greeting = `Hello ${recipient.name || (isHost ? "Host" : "Guest")},`;
    const subtext = isHost
        ? "A new booking has been confirmed and paid. Please review the customer details and stay schedule below."
        : "Your reservation is confirmed and your payment was successfully processed. We're excited to host you!";
    const formattedAmount = formatINR(context.totalAmountRupees);
    const locationText = context.propertyLocation ? ` (${context.propertyLocation})` : "";
    const propertyContactPhone = (context.propertyPhone || context.supportPhone || "").trim();
    const propertyContactEmail = (context.propertyEmail || context.supportEmail || "").trim();
    const actionUrl = (isHost && context.hostBookingDetailsUrl) || context.bookingDetailsUrl;
    const htmlContent = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f6f3ed;color:#1b2e4b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f6f3ed;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden;box-shadow:0 4px 12px rgba(27,46,75,0.06);">
          <!-- Header Banner -->
          <tr>
            <td style="padding:28px 32px;background-color:#1b2e4b;color:#ffffff;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="font-family:Georgia,serif;font-size:28px;font-weight:bold;letter-spacing:1px;color:#ffffff;">StayCo</span>
                    <span style="display:block;font-size:10px;text-transform:uppercase;letter-spacing:2px;color:#e8c593;margin-top:4px;">Creating Memories</span>
                  </td>
                  <td align="right">
                    <span style="display:inline-block;padding:6px 14px;background-color:rgba(232,197,147,0.2);color:#e8c593;font-size:12px;font-weight:bold;border-radius:20px;border:1px solid rgba(232,197,147,0.4);">
                      CONFIRMED
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding:32px;">
              <h1 style="font-family:Georgia,serif;font-size:24px;color:#1b2e4b;margin:0 0 16px 0;line-height:1.3;">
                ${escapeHtml(heading)}
              </h1>
              <p style="font-size:15px;line-height:1.6;color:#475569;margin:0 0 24px 0;">
                ${escapeHtml(greeting)}<br>${escapeHtml(subtext)}
              </p>

              <!-- Reservation Details Card -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;margin-bottom:28px;">
                <tr>
                  <td style="padding:20px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
                      <tr>
                        <td style="padding:8px 0;color:#64748b;width:40%;">Booking Reference:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#1b2e4b;">${escapeHtml(context.bookingReference)}</td>
                      </tr>
                      ${isHost
        ? `
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Customer Name:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#1b2e4b;">${escapeHtml(guestDisplayName)}</td>
                      </tr>`
        : `
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Property:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#1b2e4b;">${escapeHtml(context.propertyName)}${escapeHtml(locationText)}</td>
                      </tr>
                      ${propertyContactPhone
            ? `
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Property Contact Phone:</td>
                        <td style="padding:8px 0;color:#1b2e4b;"><a href="tel:${escapeHtml(propertyContactPhone)}" style="color:#1b2e4b;text-decoration:underline;font-weight:600;">${escapeHtml(propertyContactPhone)}</a></td>
                      </tr>`
            : ""}
                      ${propertyContactEmail
            ? `
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Property Contact Email:</td>
                        <td style="padding:8px 0;color:#1b2e4b;"><a href="mailto:${escapeHtml(propertyContactEmail)}" style="color:#1b2e4b;text-decoration:underline;">${escapeHtml(propertyContactEmail)}</a></td>
                      </tr>`
            : ""}`}
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Unit Reserved:</td>
                        <td style="padding:8px 0;color:#1b2e4b;">${escapeHtml(context.unitName)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Check-in:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#0f766e;">${escapeHtml(context.checkIn)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Check-out:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#0f766e;">${escapeHtml(context.checkOut)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Guests:</td>
                        <td style="padding:8px 0;color:#1b2e4b;">${context.guestCount} ${context.guestCount === 1 ? "Guest" : "Guests"}</td>
                      </tr>
                      <tr style="border-top:1px solid #e2e8f0;">
                        <td style="padding:12px 0 8px 0;color:#64748b;font-weight:bold;">Total Amount:</td>
                        <td style="padding:12px 0 8px 0;font-size:18px;font-weight:bold;color:#1b2e4b;">${escapeHtml(formattedAmount)}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#64748b;">Payment Status:</td>
                        <td style="padding:6px 0;font-weight:bold;color:#16a34a;">PAID</td>
                      </tr>
                      ${context.paymentReference ? `
                      <tr>
                        <td style="padding:6px 0;color:#64748b;">Payment Reference:</td>
                        <td style="padding:6px 0;font-family:monospace;font-size:12px;color:#64748b;">${escapeHtml(context.paymentReference)}</td>
                      </tr>` : ""}
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Call to Action Button -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(actionUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 32px;background-color:#1b2e4b;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:12px;box-shadow:0 2px 8px rgba(27,46,75,0.2);">
                      View Complete Booking Details
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Support & Help -->
              <div style="border-top:1px solid #e2e8f0;padding-top:20px;font-size:13px;line-height:1.6;color:#64748b;">
                <p style="margin:0 0 8px 0;">
                  <strong>Need help or have questions?</strong><br>
                  Reach out to our customer care team at <a href="mailto:${escapeHtml(context.supportEmail)}" style="color:#1b2e4b;text-decoration:underline;">${escapeHtml(context.supportEmail)}</a>.
                </p>
                <p style="margin:0;font-size:11px;color:#94a3b8;">
                  Please keep your Booking Reference (${escapeHtml(context.bookingReference)}) handy when contacting support.
                </p>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 32px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center;">
              StayCo · Thoughtful stays. Lasting memories.<br>
              This is an automated transactional confirmation.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
    const hostDetailsLines = [
        `- Booking Reference: ${context.bookingReference}`,
        `- Customer Name: ${guestDisplayName}`,
        `- Unit: ${context.unitName}`,
        `- Check-in: ${context.checkIn}`,
        `- Check-out: ${context.checkOut}`,
        `- Guests: ${context.guestCount}`,
        `- Total Amount: ${formattedAmount} (Paid)`,
        ...(context.paymentReference ? [`- Payment Reference: ${context.paymentReference}`] : []),
    ].join("\n");
    const guestDetailsLines = [
        `- Booking Reference: ${context.bookingReference}`,
        `- Property: ${context.propertyName}${locationText}`,
        ...(propertyContactPhone ? [`- Property Contact Phone: ${propertyContactPhone}`] : []),
        ...(propertyContactEmail ? [`- Property Contact Email: ${propertyContactEmail}`] : []),
        `- Unit: ${context.unitName}`,
        `- Check-in: ${context.checkIn}`,
        `- Check-out: ${context.checkOut}`,
        `- Guests: ${context.guestCount}`,
        `- Total Amount: ${formattedAmount} (Paid)`,
        ...(context.paymentReference ? [`- Payment Reference: ${context.paymentReference}`] : []),
    ].join("\n");
    const textContent = `${heading.toUpperCase()}

${greeting}
${subtext}

BOOKING DETAILS:
${isHost ? hostDetailsLines : guestDetailsLines}

View your booking online:
${actionUrl}

Need support? Contact us at ${context.supportEmail}.
StayCo · Thoughtful stays. Lasting memories.`;
    return {
        subject: isHost
            ? `New Booking Confirmed: ${guestDisplayName} (${context.bookingReference})`
            : `Confirmed: StayCo stay at ${context.propertyName} (${context.bookingReference})`,
        htmlContent,
        textContent,
    };
}
function buildBookingWhatsAppMessage(recipient, context) {
    const formattedAmount = formatINR(context.totalAmountRupees);
    const locationText = context.propertyLocation ? ` (${context.propertyLocation})` : "";
    const isHost = recipient.role === "host";
    const name = recipient.name || (isHost ? "Host" : "Guest");
    if (isHost) {
        return `*StayCo - New Booking Confirmed* 🌿

Dear ${name}, you have a new confirmed & paid booking for *${context.propertyName}*!

📋 *Booking ID:* ${context.bookingReference}
🏡 *Property:* ${context.propertyName}${locationText}
🛏️ *Unit:* ${context.unitName}
📅 *Check-in:* ${context.checkIn}
📅 *Check-out:* ${context.checkOut}
👥 *Guests:* ${context.guestCount}
💰 *Total Amount:* ${formattedAmount} (Paid)
${context.paymentReference ? `💳 *Payment Ref:* ${context.paymentReference}\n` : ""}🔗 *View Host Dashboard / Booking:*
${context.bookingDetailsUrl}

Need assistance? Contact StayCo Support at ${context.supportEmail}.`;
    }
    return `*StayCo - Booking Confirmation* 🌿

Dear ${name}, your booking at *${context.propertyName}* is confirmed!

📋 *Booking ID:* ${context.bookingReference}
🏡 *Property:* ${context.propertyName}${locationText}
🛏️ *Unit:* ${context.unitName}
📅 *Check-in:* ${context.checkIn}
📅 *Check-out:* ${context.checkOut}
👥 *Guests:* ${context.guestCount}
💰 *Total Amount:* ${formattedAmount} (Paid)
${context.paymentReference ? `💳 *Payment Ref:* ${context.paymentReference}\n` : ""}🔗 *View Booking Details:*
${context.bookingDetailsUrl}

Need help? Contact our support at ${context.supportEmail}.
We wish you a wonderful stay with StayCo!`;
}
function buildBookingSmsMessage(context) {
    return `StayCo: Your booking is confirmed. Booking ID: ${context.bookingReference}. Property: ${context.propertyName}. Check-in: ${context.checkIn}. Check-out: ${context.checkOut}. View details: ${context.bookingDetailsUrl}`;
}
function buildCancellationEmailContent(recipient, context) {
    const isHost = recipient.role === "host";
    const heading = isHost
        ? `Booking Cancelled: ${context.propertyName} (${context.bookingReference})`
        : `Booking Cancelled: ${context.propertyName}`;
    const greeting = `Hello ${recipient.name || (isHost ? "Host" : "Guest")},`;
    const refundText = context.refundAmountRupees && context.refundAmountRupees > 0
        ? `A refund of ${formatINR(context.refundAmountRupees)} is being processed to your original payment method in accordance with the property's cancellation policy.`
        : "As per the property's cancellation policy, no refund is applicable for this cancellation.";
    const subtext = isHost
        ? `The booking (${context.bookingReference}) has been cancelled. The reserved dates (${context.checkIn} to ${context.checkOut}) have been automatically restored to your available calendar.`
        : `Your booking has been cancelled. ${refundText}`;
    const formattedTotal = formatINR(context.totalAmountRupees);
    const formattedRefund = context.refundAmountRupees ? formatINR(context.refundAmountRupees) : "₹0";
    const htmlContent = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f6f3ed;color:#1b2e4b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f6f3ed;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden;box-shadow:0 4px 12px rgba(27,46,75,0.06);">
          <!-- Header Banner -->
          <tr>
            <td style="padding:28px 32px;background-color:#1b2e4b;color:#ffffff;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="font-family:Georgia,serif;font-size:28px;font-weight:bold;letter-spacing:1px;color:#ffffff;">StayCo</span>
                    <span style="display:block;font-size:10px;text-transform:uppercase;letter-spacing:2px;color:#e8c593;margin-top:4px;">Creating Memories</span>
                  </td>
                  <td align="right">
                    <span style="display:inline-block;padding:6px 14px;background-color:rgba(239,68,68,0.2);color:#ef4444;font-size:12px;font-weight:bold;border-radius:20px;border:1px solid rgba(239,68,68,0.4);">
                      CANCELLED
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding:32px;">
              <h1 style="font-family:Georgia,serif;font-size:24px;color:#1b2e4b;margin:0 0 16px 0;line-height:1.3;">
                ${escapeHtml(heading)}
              </h1>
              <p style="font-size:15px;line-height:1.6;color:#475569;margin:0 0 24px 0;">
                ${escapeHtml(greeting)}<br>${escapeHtml(subtext)}
              </p>

              <!-- Cancellation Details Card -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;margin-bottom:28px;">
                <tr>
                  <td style="padding:20px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
                      <tr>
                        <td style="padding:8px 0;color:#64748b;width:40%;">Booking Reference:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#1b2e4b;">${escapeHtml(context.bookingReference)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Property:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#1b2e4b;">${escapeHtml(context.propertyName)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Unit:</td>
                        <td style="padding:8px 0;color:#1b2e4b;">${escapeHtml(context.unitName)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Cancelled Dates:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#1b2e4b;">${escapeHtml(context.checkIn)} to ${escapeHtml(context.checkOut)}</td>
                      </tr>
                      <tr style="border-top:1px solid #e2e8f0;">
                        <td style="padding:10px 0 6px 0;color:#64748b;">Original Total:</td>
                        <td style="padding:10px 0 6px 0;font-weight:bold;color:#64748b;">${escapeHtml(formattedTotal)}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#64748b;font-weight:bold;">Refund Amount:</td>
                        <td style="padding:6px 0;font-size:16px;font-weight:bold;color:${context.refundAmountRupees && context.refundAmountRupees > 0 ? "#16a34a" : "#64748b"};">
                          ${escapeHtml(formattedRefund)}
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#64748b;">Status:</td>
                        <td style="padding:6px 0;font-weight:bold;color:#ef4444;">CANCELLED</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Call to Action Button -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(context.bookingDetailsUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 32px;background-color:#1b2e4b;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:12px;box-shadow:0 2px 8px rgba(27,46,75,0.2);">
                      View Cancellation Details
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Support & Help -->
              <div style="border-top:1px solid #e2e8f0;padding-top:20px;font-size:13px;line-height:1.6;color:#64748b;">
                <p style="margin:0 0 8px 0;">
                  <strong>Have questions regarding your refund or cancellation?</strong><br>
                  Reach out to our customer care team at <a href="mailto:${escapeHtml(context.supportEmail)}" style="color:#1b2e4b;text-decoration:underline;">${escapeHtml(context.supportEmail)}</a>.
                </p>
                <p style="margin:0;font-size:11px;color:#94a3b8;">
                  Please keep your Booking Reference (${escapeHtml(context.bookingReference)}) handy when contacting support.
                </p>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 32px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center;">
              StayCo · Thoughtful stays. Lasting memories.<br>
              This is an automated transactional cancellation notification.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
    const textContent = `${heading.toUpperCase()}

${greeting}
${subtext}

CANCELLATION DETAILS:
- Booking Reference: ${context.bookingReference}
- Property: ${context.propertyName}
- Unit: ${context.unitName}
- Cancelled Dates: ${context.checkIn} to ${context.checkOut}
- Original Total: ${formattedTotal}
- Refund Amount: ${formattedRefund}
- Status: CANCELLED

View cancellation details online:
${context.bookingDetailsUrl}

Need support? Contact us at ${context.supportEmail}.
StayCo · Thoughtful stays. Lasting memories.`;
    return {
        subject: `Cancelled: Booking for ${context.propertyName} (${context.bookingReference})`,
        htmlContent,
        textContent,
    };
}
function buildCancellationWhatsAppMessage(recipient, context) {
    const isHost = recipient.role === "host";
    const name = recipient.name || (isHost ? "Host" : "Guest");
    const refundText = context.refundAmountRupees && context.refundAmountRupees > 0
        ? `₹${context.refundAmountRupees} (Processing)`
        : "No refund applicable under policy";
    if (isHost) {
        return `*StayCo - Booking Cancelled by Guest* ℹ️

Dear ${name}, the booking for *${context.propertyName}* has been cancelled.

📋 *Booking ID:* ${context.bookingReference}
🛏️ *Unit:* ${context.unitName}
📅 *Cancelled Dates:* ${context.checkIn} to ${context.checkOut}
👥 *Guests:* ${context.guestCount}

These dates have been released back into your available calendar.

🔗 *View Dashboard:*
${context.bookingDetailsUrl}

Need help? Contact StayCo Support at ${context.supportEmail}.`;
    }
    return `*StayCo - Booking Cancellation Notice* 🚫

Dear ${name}, your booking at *${context.propertyName}* (${context.bookingReference}) has been cancelled.

📋 *Booking ID:* ${context.bookingReference}
🏡 *Property:* ${context.propertyName}
🛏️ *Unit:* ${context.unitName}
📅 *Dates:* ${context.checkIn} to ${context.checkOut}
💸 *Refund Status:* ${refundText}

🔗 *View Cancellation Details:*
${context.bookingDetailsUrl}

If you have questions regarding your refund or policy, please contact our support at ${context.supportEmail}.`;
}
function buildCancellationSmsMessage(context) {
    const refundText = context.refundAmountRupees && context.refundAmountRupees > 0
        ? ` Refund: Rs.${context.refundAmountRupees}.`
        : "";
    return `StayCo: Your booking ${context.bookingReference} for ${context.propertyName} has been cancelled.${refundText} View details: ${context.bookingDetailsUrl}`;
}
function buildPendingEmailContent(recipient, context) {
    const isHost = recipient.role === "host";
    const heading = isHost
        ? `New Booking Request / Hold: ${context.propertyName}`
        : `Booking Request Initiated: ${context.propertyName}`;
    const greeting = `Hello ${recipient.name || (isHost ? "Host" : "Guest")},`;
    const subtext = isHost
        ? `A guest has initiated a booking request for your property (${context.bookingReference}). The dates are held temporarily while payment completes.`
        : "Your booking reservation has been created and is awaiting payment completion. Please complete your payment to confirm your stay!";
    const formattedAmount = formatINR(context.totalAmountRupees);
    const locationText = context.propertyLocation ? ` (${context.propertyLocation})` : "";
    const htmlContent = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f6f3ed;color:#1b2e4b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f6f3ed;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden;box-shadow:0 4px 12px rgba(27,46,75,0.06);">
          <!-- Header Banner -->
          <tr>
            <td style="padding:28px 32px;background-color:#1b2e4b;color:#ffffff;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="font-family:Georgia,serif;font-size:28px;font-weight:bold;letter-spacing:1px;color:#ffffff;">StayCo</span>
                    <span style="display:block;font-size:10px;text-transform:uppercase;letter-spacing:2px;color:#e8c593;margin-top:4px;">Creating Memories</span>
                  </td>
                  <td align="right">
                    <span style="display:inline-block;padding:6px 14px;background-color:rgba(234,179,8,0.2);color:#eab308;font-size:12px;font-weight:bold;border-radius:20px;border:1px solid rgba(234,179,8,0.4);">
                      PENDING
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding:32px;">
              <h1 style="font-family:Georgia,serif;font-size:24px;color:#1b2e4b;margin:0 0 16px 0;line-height:1.3;">
                ${escapeHtml(heading)}
              </h1>
              <p style="font-size:15px;line-height:1.6;color:#475569;margin:0 0 24px 0;">
                ${escapeHtml(greeting)}<br>${escapeHtml(subtext)}
              </p>

              <!-- Reservation Details Card -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;margin-bottom:28px;">
                <tr>
                  <td style="padding:20px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
                      <tr>
                        <td style="padding:8px 0;color:#64748b;width:40%;">Booking Reference:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#1b2e4b;">${escapeHtml(context.bookingReference)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Property:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#1b2e4b;">${escapeHtml(context.propertyName)}${escapeHtml(locationText)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Unit Reserved:</td>
                        <td style="padding:8px 0;color:#1b2e4b;">${escapeHtml(context.unitName)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Check-in:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#0f766e;">${escapeHtml(context.checkIn)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Check-out:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#0f766e;">${escapeHtml(context.checkOut)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Guests:</td>
                        <td style="padding:8px 0;color:#1b2e4b;">${context.guestCount} ${context.guestCount === 1 ? "Guest" : "Guests"}</td>
                      </tr>
                      <tr style="border-top:1px solid #e2e8f0;">
                        <td style="padding:12px 0 8px 0;color:#64748b;font-weight:bold;">Total Amount Due:</td>
                        <td style="padding:12px 0 8px 0;font-size:18px;font-weight:bold;color:#1b2e4b;">${escapeHtml(formattedAmount)}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#64748b;">Status:</td>
                        <td style="padding:6px 0;font-weight:bold;color:#d97706;">PAYMENT PENDING</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Call to Action Button -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(context.bookingDetailsUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 32px;background-color:#1b2e4b;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:12px;box-shadow:0 2px 8px rgba(27,46,75,0.2);">
                      ${isHost ? "View Booking in Host Dashboard" : "Complete Payment Now"}
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Support & Help -->
              <div style="border-top:1px solid #e2e8f0;padding-top:20px;font-size:13px;line-height:1.6;color:#64748b;">
                <p style="margin:0 0 8px 0;">
                  <strong>Need help?</strong><br>
                  Contact support at <a href="mailto:${escapeHtml(context.supportEmail)}" style="color:#1b2e4b;text-decoration:underline;">${escapeHtml(context.supportEmail)}</a>.
                </p>
                <p style="margin:0;font-size:11px;color:#94a3b8;">
                  Reference: ${escapeHtml(context.bookingReference)}
                </p>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 32px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center;">
              StayCo · Thoughtful stays. Lasting memories.<br>
              This is an automated transactional notification.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
    const textContent = `${heading.toUpperCase()}

${greeting}
${subtext}

BOOKING DETAILS:
- Booking Reference: ${context.bookingReference}
- Property: ${context.propertyName}${locationText}
- Unit: ${context.unitName}
- Check-in: ${context.checkIn}
- Check-out: ${context.checkOut}
- Guests: ${context.guestCount}
- Total Amount Due: ${formattedAmount}
- Status: PAYMENT PENDING

View or complete your booking:
${context.bookingDetailsUrl}

Need support? Contact us at ${context.supportEmail}.
StayCo · Thoughtful stays. Lasting memories.`;
    return {
        subject: `Pending: StayCo booking for ${context.propertyName} (${context.bookingReference})`,
        htmlContent,
        textContent,
    };
}
function buildFailedEmailContent(recipient, context) {
    const heading = `Payment Incomplete / Failed: ${context.propertyName}`;
    const greeting = `Hello ${recipient.name || "Guest"},`;
    const subtext = `We were unable to process your payment for booking ${context.bookingReference}. Don't worry, your reservation hold is preserved temporarily so you can complete your payment.`;
    const formattedAmount = formatINR(context.totalAmountRupees);
    const locationText = context.propertyLocation ? ` (${context.propertyLocation})` : "";
    const htmlContent = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f6f3ed;color:#1b2e4b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f6f3ed;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden;box-shadow:0 4px 12px rgba(27,46,75,0.06);">
          <!-- Header Banner -->
          <tr>
            <td style="padding:28px 32px;background-color:#1b2e4b;color:#ffffff;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="font-family:Georgia,serif;font-size:28px;font-weight:bold;letter-spacing:1px;color:#ffffff;">StayCo</span>
                    <span style="display:block;font-size:10px;text-transform:uppercase;letter-spacing:2px;color:#e8c593;margin-top:4px;">Creating Memories</span>
                  </td>
                  <td align="right">
                    <span style="display:inline-block;padding:6px 14px;background-color:rgba(239,68,68,0.2);color:#ef4444;font-size:12px;font-weight:bold;border-radius:20px;border:1px solid rgba(239,68,68,0.4);">
                      PAYMENT FAILED
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding:32px;">
              <h1 style="font-family:Georgia,serif;font-size:24px;color:#1b2e4b;margin:0 0 16px 0;line-height:1.3;">
                ${escapeHtml(heading)}
              </h1>
              <p style="font-size:15px;line-height:1.6;color:#475569;margin:0 0 24px 0;">
                ${escapeHtml(greeting)}<br>${escapeHtml(subtext)}
              </p>

              <!-- Reservation Details Card -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;margin-bottom:28px;">
                <tr>
                  <td style="padding:20px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
                      <tr>
                        <td style="padding:8px 0;color:#64748b;width:40%;">Booking Reference:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#1b2e4b;">${escapeHtml(context.bookingReference)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Property:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#1b2e4b;">${escapeHtml(context.propertyName)}${escapeHtml(locationText)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Unit Reserved:</td>
                        <td style="padding:8px 0;color:#1b2e4b;">${escapeHtml(context.unitName)}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;color:#64748b;">Stay Dates:</td>
                        <td style="padding:8px 0;font-weight:bold;color:#1b2e4b;">${escapeHtml(context.checkIn)} to ${escapeHtml(context.checkOut)}</td>
                      </tr>
                      <tr style="border-top:1px solid #e2e8f0;">
                        <td style="padding:12px 0 8px 0;color:#64748b;font-weight:bold;">Amount Due:</td>
                        <td style="padding:12px 0 8px 0;font-size:18px;font-weight:bold;color:#ef4444;">${escapeHtml(formattedAmount)}</td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;color:#64748b;">Payment Status:</td>
                        <td style="padding:6px 0;font-weight:bold;color:#ef4444;">FAILED / INCOMPLETE</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Call to Action Button -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(context.bookingDetailsUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 32px;background-color:#1b2e4b;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;border-radius:12px;box-shadow:0 2px 8px rgba(27,46,75,0.2);">
                      Retry Payment Now
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Support & Help -->
              <div style="border-top:1px solid #e2e8f0;padding-top:20px;font-size:13px;line-height:1.6;color:#64748b;">
                <p style="margin:0 0 8px 0;">
                  If any amount was debited from your account, it will automatically be refunded within 5-7 business days by your bank.
                </p>
                <p style="margin:0;font-size:12px;color:#64748b;">
                  Need assistance? Contact us at <a href="mailto:${escapeHtml(context.supportEmail)}" style="color:#1b2e4b;text-decoration:underline;">${escapeHtml(context.supportEmail)}</a>.
                </p>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 32px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center;">
              StayCo · Thoughtful stays. Lasting memories.<br>
              This is an automated transactional notification.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
    const textContent = `${heading.toUpperCase()}

${greeting}
${subtext}

BOOKING DETAILS:
- Booking Reference: ${context.bookingReference}
- Property: ${context.propertyName}${locationText}
- Unit: ${context.unitName}
- Stay Dates: ${context.checkIn} to ${context.checkOut}
- Amount: ${formattedAmount}
- Status: FAILED / INCOMPLETE

Retry payment online:
${context.bookingDetailsUrl}

Need support? Contact us at ${context.supportEmail}.
StayCo · Thoughtful stays. Lasting memories.`;
    return {
        subject: `Action Required: Payment failed for ${context.propertyName} (${context.bookingReference})`,
        htmlContent,
        textContent,
    };
}
function buildPendingWhatsAppMessage(recipient, context) {
    const formattedAmount = formatINR(context.totalAmountRupees);
    const locationText = context.propertyLocation ? ` (${context.propertyLocation})` : "";
    const isHost = recipient.role === "host";
    const name = recipient.name || (isHost ? "Host" : "Guest");
    if (isHost) {
        return `*StayCo - New Booking Request / Hold* ⏳

Dear ${name}, a guest has initiated a booking for *${context.propertyName}*!

📋 *Booking ID:* ${context.bookingReference}
🏡 *Property:* ${context.propertyName}${locationText}
🛏️ *Unit:* ${context.unitName}
📅 *Check-in:* ${context.checkIn}
📅 *Check-out:* ${context.checkOut}
👥 *Guests:* ${context.guestCount}
💰 *Total Amount:* ${formattedAmount}
⏳ *Status:* Awaiting Payment Completion

🔗 *View Dashboard:*
${context.bookingDetailsUrl}

Need assistance? Contact StayCo Support at ${context.supportEmail}.`;
    }
    return `*StayCo - Booking Request Pending* ⏳

Dear ${name}, your booking request for *${context.propertyName}* has been received!

📋 *Booking ID:* ${context.bookingReference}
🏡 *Property:* ${context.propertyName}${locationText}
🛏️ *Unit:* ${context.unitName}
📅 *Check-in:* ${context.checkIn}
📅 *Check-out:* ${context.checkOut}
👥 *Guests:* ${context.guestCount}
💰 *Total Due:* ${formattedAmount}
⏳ *Status:* Payment Pending

Please complete your payment to confirm your reservation:
🔗 *Complete Payment & View Details:*
${context.bookingDetailsUrl}

Need help? Contact our support team at ${context.supportEmail}.`;
}
function buildFailedWhatsAppMessage(recipient, context) {
    const formattedAmount = formatINR(context.totalAmountRupees);
    const name = recipient.name || "Guest";
    return `*StayCo - Payment Incomplete / Failed* ⚠️

Dear ${name}, the payment for your reservation at *${context.propertyName}* (${context.bookingReference}) could not be completed.

📋 *Booking ID:* ${context.bookingReference}
🏡 *Property:* ${context.propertyName}
🛏️ *Unit:* ${context.unitName}
📅 *Dates:* ${context.checkIn} to ${context.checkOut}
💰 *Amount Due:* ${formattedAmount}
⚠️ *Status:* Payment Incomplete / Failed

Your hold is active temporarily. Please retry your payment to secure the stay:
🔗 *Retry Payment Now:*
${context.bookingDetailsUrl}

If any funds were deducted, your bank will refund them within 5-7 working days.
Need help? Contact support at ${context.supportEmail}.`;
}
function buildPendingSmsMessage(context) {
    return `StayCo: Your booking request ${context.bookingReference} for ${context.propertyName} is pending payment. Complete payment: ${context.bookingDetailsUrl}`;
}
function buildFailedSmsMessage(context) {
    return `StayCo: Payment for booking ${context.bookingReference} (${context.propertyName}) could not be completed. Retry payment: ${context.bookingDetailsUrl}`;
}
