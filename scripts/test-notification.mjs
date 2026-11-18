// Pure Node.js script to test live AiSensy WhatsApp and Brevo Email
// Usage: node scripts/test-notification.mjs <phone> <email> [name]

const phoneArg = process.argv[2] || "7674901246";
const emailArg = process.argv[3] || "venugopalpattipaka@gmail.com";
const nameArg = process.argv[4] || "Venugopal Pattipaka";

const aisensyKey =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjZhZmM5ZmVkMjJmZGI4ZDM3MWUwNWEwYiIsIm5hbWUiOiJTdGF5TyBJbmZyYSBTb2x1dGlvbnMiLCJhcHBOYW1lIjoiQWlTZW5zeSIsImNsaWVudElkIjoiNmFmYzlmZWQyMmZkYjhkMzcxZTA1YTA2IiwiYWN0aXZlUGxhbiI6IkZSRUVfRk9SRVZFUiIsImlhdCI6MTc5NDk4MTg1MX0.sSmhrgecCtmY6tcjFyJP7Wz35eDcqUY8Pb91Pd_9XGs";
const brevoKey =
  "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";

console.log("==================================================");
console.log("🚀 StayCo Live Notification Test Runner");
console.log("==================================================");
console.log(`Recipient Name : ${nameArg}`);
console.log(`Mobile Number  : ${phoneArg}`);
console.log(`Email Address  : ${emailArg}`);
console.log("==================================================");

async function testAiSensy(phone, name) {
  const cleanPhone = phone.replace(/\D/g, "");
  const destination = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
  console.log(`\n📱 [AiSensy WhatsApp] Sending BOOKING_CONFIRMED to +${destination}...`);

  const payload = {
    apiKey: aisensyKey,
    campaignName: "BOOKING_CONFIRMED",
    destination: destination,
    userName: name,
    source: "StayCo Live Verification",
    templateParams: [
      name,
      "STAY-2026-LIVE",
      "Vruksha Vihaar Nature Stay",
      "2026-11-20",
      "2026-11-22",
      "₹6,480",
    ],
    tags: ["stayco", "booking-confirmed", "live-test"],
    attributes: {
      bookingReference: "STAY-2026-LIVE",
      propertyName: "Vruksha Vihaar Nature Stay",
    },
  };

  try {
    const res = await fetch("https://backend.aisensy.com/campaign/t1/api/v2", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok && (data.success === "true" || data.success === true || data.submitted_message_id)) {
      console.log(`✅ [AiSensy WhatsApp] SUCCESS! Message dispatched.`);
      console.log(`   Submitted Message ID: ${data.submitted_message_id || data.messageId}`);
    } else {
      console.log(`❌ [AiSensy WhatsApp] Response (${res.status}):`, data);
    }
  } catch (err) {
    console.log(`❌ [AiSensy WhatsApp] Network error:`, err.message);
  }
}

async function testBrevo(email, name) {
  console.log(`\n📧 [Brevo Email] Sending Booking Confirmation to ${email}...`);

  const payload = {
    sender: { name: "StayCo", email: "bookings@staycationinfra.com" },
    replyTo: { name: "StayCo Support", email: "support@staycationinfra.com" },
    to: [{ email, name }],
    subject: `Confirmed: StayCo stay at Vruksha Vihaar Nature Stay (STAY-2026-LIVE)`,
    htmlContent: `
      <div style="font-family: Arial, sans-serif; background: #f6f3ed; padding: 30px;">
        <div style="max-width: 550px; margin: 0 auto; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
          <div style="background: #1b2e4b; color: #fff; padding: 24px; text-align: center;">
            <h1 style="margin: 0; font-size: 26px; font-family: Georgia, serif;">StayCo</h1>
            <p style="margin: 4px 0 0; color: #e8c593; font-size: 11px; letter-spacing: 2px;">CREATING MEMORIES</p>
          </div>
          <div style="padding: 24px;">
            <div style="display: inline-block; background: #e8c593; color: #1b2e4b; padding: 4px 12px; border-radius: 12px; font-size: 12px; font-weight: bold; margin-bottom: 12px;">
              CONFIRMED
            </div>
            <h2 style="color: #1b2e4b; margin: 0 0 12px;">Booking Confirmed! 🎉</h2>
            <p style="color: #475569;">Hello <strong>${name}</strong>, your reservation is confirmed and your payment was successfully processed.</p>
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 16px 0;">
              <p style="margin: 6px 0;"><strong>Booking Reference:</strong> STAY-2026-LIVE</p>
              <p style="margin: 6px 0;"><strong>Property:</strong> Vruksha Vihaar Nature Stay</p>
              <p style="margin: 6px 0;"><strong>Check-in:</strong> 2026-11-20</p>
              <p style="margin: 6px 0;"><strong>Check-out:</strong> 2026-11-22</p>
              <p style="margin: 6px 0;"><strong>Total Paid:</strong> ₹6,480 (PAID)</p>
            </div>
            <p style="font-size: 13px; color: #64748b;">Need help? Reach out to support at <a href="mailto:support@staycationinfra.com">support@staycationinfra.com</a>.</p>
            <p style="font-size: 11px; color: #94a3b8; text-align: center; margin-top: 20px;">StayCo · Thoughtful stays. Lasting memories.</p>
          </div>
        </div>
      </div>
    `,
    tags: ["stayco-booking-confirmation", "live-test"],
  };

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevoKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok && data.messageId) {
      console.log(`✅ [Brevo Email] SUCCESS! Message dispatched.`);
      console.log(`   Message ID: ${data.messageId}`);
    } else {
      console.log(`❌ [Brevo Email] Response (${res.status}):`, data);
    }
  } catch (err) {
    console.log(`❌ [Brevo Email] Network error:`, err.message);
  }
}

async function main() {
  await testAiSensy(phoneArg, nameArg);
  await testBrevo(emailArg, nameArg);
  console.log("\n==================================================");
  console.log("✨ Test execution complete!");
  console.log("==================================================\n");
}

main();

