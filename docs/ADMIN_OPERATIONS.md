# Admin operations

## Screens

- `/admin/bookings`: paginated bookings with reference, property, dates, guests, status and booking value. Open a reference for the complete reservation, payment record (permission-controlled), events and internal notes.
- `/admin/support`: latest 100 tickets, ticket creation, staff assignment, priority, requester replies, resolution and history. Resolutions require a requester message; closure follows resolution. Concurrent updates are rejected rather than overwritten.
- `/admin/reports`: daily, monthly, quarterly and yearly reports with CSV export. Periods use India time. Bookings and payments are selected by creation time and grouped by current status. These are not revenue-recognition, occupancy or payout reports.
- `/admin/audit-logs`: actor names, action, target, reason and recorded change details; paginated.
- `/admin/system-health`: measured Firestore read, authenticated staff check, email queue counts and scheduler heartbeat timestamps. Missing/overdue heartbeats are not labelled healthy. External provider uptime and inbox delivery are not probed.
- Properties/submissions: Approved by column. Future approvals snapshot actor name and timestamp. Unknown historical approvers remain Not recorded rather than guessed.
- `/admin/mail-templates`: server-backed templates, including six Admin notifications and Support Update. No client-only fallback templates.

## Notification safeguards

Support messages are queued only for staff-created tickets and public/status updates, never internal-note-only changes. Requester email comes from the server-side ticket, not a client-provided send recipient. A queue item contains only the public message and status. Sends respect the existing global delivery switch and template enable flag. These changes do not enable automatic delivery.

Requester replies arrive at support@staycationinfra.com. Email-to-ticket ingestion is not implemented; staff must record incoming replies in the ticket. Brevo acceptance does not prove inbox delivery.

## Verification

Build the backend before deploying:

```powershell
npm --prefix functions run build
node --test functions/tests/email.test.mjs functions/tests/workflowEmails.test.mjs functions/tests/adminWorkspace.test.mjs
npm run typecheck
npm test -- src/pages/AdminOperationsPages.test.ts src/lib/loginDestination.test.ts
npm run build
```

The installed jsdom 30 browser-test environment requires Node 24; use that runtime for component tests and the Vite build. Firebase functions continue to target their configured Node 20 runtime.

Smoke checks with a signed-in Admin: open a booking; create a test ticket using an approved test inbox; save an internal note (no requester email), then a public reply; resolve with a message; verify ticket history and email activity. Check each report period and CSV. Check database latency and scheduler heartbeat after the next scheduled run. With Guest/Host accounts, Admin APIs must reject access. Do not create real charges, refunds or cancellations for these checks.

Backend access is checked using live staff claims, account status, token revocation and configured permissions. Financial records remain read-only in the new workspace.
