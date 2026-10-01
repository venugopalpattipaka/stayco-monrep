# StayCo Brevo transactional email setup

Project: `stayoweb`. Function: `sendAdminTestEmail`. Region: `asia-south1`.

Sender: StayCo <bookings@staycationinfra.com>
Reply-To: StayCo <support@staycationinfra.com>
Website: https://stayoweb.web.app/

## Configure and deploy

Run these commands from the repository root in PowerShell:

```powershell
pnpm exec firebase functions:secrets:set BREVO_API_KEY --project stayoweb
```

Enter the Brevo API key only into the CLI's secret prompt. Use a Brevo API key,
not an SMTP password. Do not put it in chat, source code, .env files, or VITE_ variables.
The function declares it with defineSecret and binds it in its secrets option.

Choose ONE controlled test inbox and add the following non-secret setting to
`functions/.env.stayoweb`, preserving any existing settings:

```dotenv
BREVO_TEST_RECIPIENT=your-controlled-test-inbox@example.com
```

Replace that example with the actual inbox before deploying. The default is empty:
no recipient is permitted until configured. The client cannot change the allowlist.
Verify the sender/domain in Brevo and ensure transactional sending is available.

```powershell
pnpm --dir functions run build
node --test functions/tests/email.test.mjs
pnpm exec firebase deploy --only functions:sendAdminTestEmail --project stayoweb
```

After rotating BREVO_API_KEY, repeat the secret command and function deployment.
Changing BREVO_TEST_RECIPIENT also requires redeploying this function.

## Invoke the protected action

Sign in locally at http://localhost:8443 using an active Super Admin or Operations
Admin account for stayoweb. In that tab's browser developer console, run:

```javascript
const { firebaseAuth } = await import("/src/lib/firebase.ts");
if (!firebaseAuth?.currentUser) throw new Error("Sign in as Admin first");
const token = await firebaseAuth.currentUser.getIdToken(true);
const response = await fetch("https://asia-south1-stayoweb.cloudfunctions.net/sendAdminTestEmail", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify({ data: { recipient: "your-controlled-test-inbox@example.com" } }),
});
console.log(await response.json());
```

Replace the recipient with the configured inbox. Never print or share the token.
This snippet calls the deployed function; use a real project login, not an emulator
account. The function fetches current Auth claims, checks disabled/revoked sessions,
and rejects Guests, Hosts, other staff roles, arbitrary recipients, or extra fields.
The basic test accepts only the recipient. The Mail templates editor can also send
a validated templateId and draft template for a sample with fictional data and a
[TEST] subject. Sender, Reply-To, and destination links remain fixed by the backend.
There is a global one-minute cooldown, enforced by a Firestore transaction.

## Confirm the result

`result.status: accepted` and a messageId mean Brevo accepted the request, not that
the inbox received it. Confirm arrival (including spam folder), sender, Reply-To,
website link, and Brevo delivery logs before considering the test successful.

Private server-only collections `emailTestAttempts` and `emailTestState` record
attempts, provider acceptance/rejection/unknown status, and the cooldown. Existing
Firestore rules deny client access to these collections. No API key or provider
response body is stored. A timeout is marked unknown and is not automatically
retried; check Brevo logs before manually retrying to avoid duplicates.

Automatic workflow emails are disabled in code, have no triggers or workflow
integrations, and remain disabled even after a successful test. Enabling workflow
emails is a separate implementation step after delivery is confirmed. Existing
in-app notifications continue independently.

## References

- https://firebase.google.com/docs/functions/config-env#secret_parameters
- https://developers.brevo.com/reference/send-transac-email
