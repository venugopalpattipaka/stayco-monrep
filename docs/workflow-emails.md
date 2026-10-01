# Workflow emails

Open /admin/mail-templates as Super Admin or Operations Admin. Edit subject,
heading, body, button text and enabled state. Preview uses sample data in a sandboxed
iframe. Template text and substituted values are HTML-escaped. Links and sender
identity are fixed by the backend. Saves and delivery configuration changes are audited.

To test any template, choose it, enter the allowlisted test inbox in "Try this draft
in your inbox", and click "Send sample email". This sends the current draft, including
unsaved edits, with fictional information and a [TEST] subject. It works while the
template and automatic delivery are paused, does not save the draft or change delivery
settings, and shares the existing Admin-only test action's one-minute cooldown.
Only BREVO_TEST_RECIPIENT is permitted; recipient, sender and template fields are
validated on the server. Accepted is not proof of inbox delivery.

Delivery starts paused. Super Admin can enable it after confirming receipt of the
test email; the backend also requires an accepted test attempt. Pausing stops new
queue entries and delivery. Re-enabling skips queue entries from before the new
activation, avoiding a backlog of old notifications. Existing users are not mass-mailed.

Templates: Guest welcome on new profile creation; Host welcome on promotion to
owner; booking requests to Hosts; pending bookings to Guests; confirmed and closed
bookings to Guest and Host; payment pending notices and successful payment receipts
to Guests; next-day check-in reminders and post-stay feedback requests to Guests.
Payment success uses server-written paid payment records, not a client redirect.
Receipts are payment acknowledgements, not tax invoices. Pending notices are not receipts.

Hourly scheduling checks India calendar dates: reminder the day before check-in,
feedback the day after check-out. Confirmed/completed stays qualify for feedback;
cancelled stays do not. Existing reviews with bookingId suppress feedback requests.
Feedback currently invites a reply to support; the site does not yet have a review form.

The five-minute dispatcher processes up to 50 queued emails per invocation. Stable
document IDs prevent duplicate queue entries for repeated events. Transactions claim
messages before sending. Disabled users and templates are skipped; current booking
status is checked again before send. HTTP 429 is retried with exponential delay,
up to five attempts. Ambiguous timeouts/5xx are marked unknown rather than automatically
resent. A process crash can leave a sending row requiring investigation in Brevo.
Accepted means provider acceptance, not inbox delivery; use Brevo logs for delivery status.
There is no delivery webhook or automatic retry of ambiguous outcomes in this release.

All emailTemplates, emailConfiguration, emailOutbox, and email test collections are
private under default-deny Firestore rules. Admin access goes through authenticated
callables using live Auth role claims. The dispatcher alone binds BREVO_API_KEY for
workflow sends. No secret is exposed to the client.

Build and test:

```powershell
npm --prefix functions run build
node --test functions/tests/email.test.mjs functions/tests/workflowEmails.test.mjs
npm run typecheck
npm run build
```

Deploy the new backend:

```powershell
npx firebase-tools deploy --only "functions:manageEmailTemplates,functions:queueWelcomeEmails,functions:queueBookingEmails,functions:queuePaymentEmails,functions:scheduleStayEmails,functions:deliverWorkflowEmails" --project stayoweb --force
```

The local frontend hot-reloads. Publish the Admin editor when ready using:

```powershell
npm run build
npx firebase-tools deploy --only hosting --project stayoweb
```

Before customer rollout, exercise signup, Host promotion, request/instant booking,
payment and cancellation with controlled accounts. Verify receipt, Reply-To, links,
amounts and dates. Brevo's IP restrictions must allow the server; a changing server
egress IP can still interrupt delivery until static egress is configured.
