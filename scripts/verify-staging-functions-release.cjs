// Read-only deployment metadata plus one fail-closed email endpoint probe.
const fs = require("node:fs");
const { createRequire } = require("node:module");
const isolated = createRequire("C:/Temp/stayo-phase3-verify/package.json");
const auth = isolated("firebase-tools/lib/auth");
const project = "stayo-staging";
const bucket = `${project}.firebasestorage.app`;
const expected = [
  "queueAdminPropertyEmails",
  "queueAdminSupportEmails",
  "queueWelcomeEmails",
  "setUserRole",
  "scheduleStayEmails",
  "manageUnitCatalogue",
  "expireBookingHolds",
  "decideBookingRequest",
  "queueAdminHostEmails",
  "individualBooking",
  "deliverWorkflowEmails",
  "razorpayWebhook",
  "queueBookingEmails",
  "createBooking",
  "processIndividualRefunds",
  "adminWorkspace",
  "adminOperation",
  "manageEmailTemplates",
  "createSupportCase",
  "queuePaymentEmails",
  "verifyBookingPayment",
  "inventoryCommand",
  "sendAdminTestEmail",
  "quoteStay",
].sort();
const payment = new Set([
  "createBooking",
  "decideBookingRequest",
  "verifyBookingPayment",
  "razorpayWebhook",
  "individualBooking",
  "processIndividualRefunds",
]);
function ensure(condition, message) {
  if (!condition) throw new Error(message);
}
async function main() {
  const account = auth.getProjectDefaultAccount(process.cwd());
  const token = await auth.getAccessToken(account.tokens.refresh_token, [
    "https://www.googleapis.com/auth/cloud-platform",
  ]);
  async function get(url) {
    const r = await fetch(url, {
      headers: { Authorization: `Bearer ${token.access_token}` },
      signal: AbortSignal.timeout(60000),
    });
    ensure(r.ok, `Metadata HTTP ${r.status}`);
    return r.json();
  }
  let page = "";
  const functions = [];
  do {
    const data = await get(
      `https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/-/functions${page ? `?pageToken=${encodeURIComponent(page)}` : ""}`,
    );
    functions.push(...(data.functions || []));
    page = data.nextPageToken || "";
  } while (page);
  ensure(
    JSON.stringify(functions.map((f) => f.name.split("/").pop()).sort()) ===
      JSON.stringify(expected),
    "Unexpected Functions set",
  );
  const results = [];
  for (const f of functions) {
    const name = f.name.split("/").pop();
    const env = f.serviceConfig.environmentVariables || {};
    const config = JSON.parse(env.FIREBASE_CONFIG || "{}");
    ensure(
      f.name.startsWith(`projects/${project}/locations/asia-south1/`) && f.state === "ACTIVE",
      `${name}: target/state failed`,
    );
    ensure(
      config.projectId === project && config.storageBucket === bucket,
      `${name}: Firebase target failed`,
    );
    ensure(
      env.APP_BASE_URL === `https://${project}.web.app` && env.EMAIL_DELIVERY_DISABLED === "true",
      `${name}: link/email gate failed`,
    );
    ensure(
      env.SUPER_ADMIN_EMAIL === "staging-admin@example.invalid" &&
        env.BREVO_TEST_RECIPIENT === "staging-mail@example.invalid",
      `${name}: synthetic configuration failed`,
    );
    ensure(
      !Object.keys(env).some((k) => /^RAZORPAY|^BREVO_API_KEY$/.test(k)),
      `${name}: plaintext credentials present`,
    );
    ensure(
      !/stayoweb|171626151320|rzp_live_/.test(JSON.stringify(env)),
      `${name}: production reference found`,
    );
    const secrets = f.serviceConfig.secretEnvironmentVariables || [];
    const keys = secrets.map((s) => s.key).sort();
    const wanted = payment.has(name)
      ? [
          "RAZORPAY_KEY_ID",
          "RAZORPAY_KEY_SECRET",
          ...(name === "razorpayWebhook" ? ["RAZORPAY_WEBHOOK_SECRET"] : []),
        ].sort()
      : [];
    ensure(JSON.stringify(keys) === JSON.stringify(wanted), `${name}: secret bindings failed`);
    ensure(
      secrets.every((s) => [project, "280797930818"].includes(s.projectId) && s.key === s.secret),
      `${name}: secret project failed`,
    );
    ensure(!(f.serviceConfig.secretVolumes || []).length, `${name}: unexpected secret volumes`);
    results.push({
      name,
      state: f.state,
      updatedAt: f.updateTime,
      runtime: f.buildConfig.runtime,
      storageBucket: config.storageBucket,
      appBaseUrl: env.APP_BASE_URL,
      emailDisabled: true,
      secretNames: keys,
      secretProjects: [...new Set(secrets.map((s) => s.projectId))],
    });
  }
  // The reviewed handler rejects before authentication, parsing, writes or provider calls.
  const email = functions.find((f) => f.name.endsWith("/sendAdminTestEmail"));
  const url = new URL(email.serviceConfig.uri);
  ensure(
    url.protocol === "https:" && url.hostname.endsWith(".run.app"),
    "Unexpected callable endpoint",
  );
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: {} }),
    signal: AbortSignal.timeout(60000),
  });
  const response = await r.json();
  ensure(
    r.status === 400 &&
      response.error?.status === "FAILED_PRECONDITION" &&
      response.error?.message === "Email delivery is disabled in this environment.",
    "Email safety probe failed",
  );
  const release = await get(
    `https://firebaserules.googleapis.com/v1/projects/${project}/releases/firebase.storage/${bucket}`,
  );
  ensure(
    release.rulesetName === `projects/${project}/rulesets/2ced59b1-40fd-4c79-a8fe-db7611a0fa5f` &&
      release.updateTime === "2026-09-17T19:13:29.315888Z",
    "Storage release changed",
  );
  const evidence = {
    project,
    verifiedAt: new Date().toISOString(),
    functions: results,
    emailProbe: {
      httpStatus: r.status,
      status: response.error.status,
      message: response.error.message,
    },
    storageReleaseUnchanged: true,
  };
  fs.writeFileSync(
    "docs/STAGING_FUNCTIONS_RELEASE_RESULTS.json",
    JSON.stringify(evidence, null, 2) + "\n",
  );
  console.log(
    "PASS 24 ACTIVE staging Functions; staging links/bucket; disabled email; scoped staging secret bindings; email probe failed closed; Storage release unchanged.",
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
