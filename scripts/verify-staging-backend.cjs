// Read-only metadata verification; never emit credentials or raw API responses.
const auth = require("firebase-tools/lib/auth");
const project = "stayo-staging";
async function main() {
  const account = auth.getProjectDefaultAccount(process.cwd());
  if (!account?.tokens?.refresh_token) throw new Error("CLI authentication unavailable");
  const token = await auth.getAccessToken(account.tokens.refresh_token, [
    "https://www.googleapis.com/auth/cloud-platform",
  ]);
  async function get(url) {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    return { status: response.status, data: response.ok ? await response.json() : null };
  }
  const base = `https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/-/functions`;
  let pageToken = "";
  const functions = [];
  do {
    const result = await get(
      base + (pageToken ? `?pageToken=${encodeURIComponent(pageToken)}` : ""),
    );
    if (result.status !== 200) throw new Error(`Functions metadata HTTP ${result.status}`);
    functions.push(...(result.data.functions ?? []));
    pageToken = result.data.nextPageToken ?? "";
  } while (pageToken);
  for (const fn of functions) {
    const env = fn.serviceConfig?.environmentVariables ?? {};
    let firebase = {};
    try {
      firebase = JSON.parse(env.FIREBASE_CONFIG ?? "{}");
    } catch {}
    const refs = Object.entries(env)
      .filter(([, v]) => /stayoweb|171626151320|rzp_live_/.test(v))
      .map(([k]) => k);
    console.log(
      JSON.stringify({
        name: fn.name,
        state: fn.state,
        runtime: fn.buildConfig?.runtime,
        serviceAccount: fn.serviceConfig?.serviceAccountEmail,
        environmentNames: Object.keys(env).sort(),
        productionReferenceNames: refs,
        firebaseProject: firebase.projectId ?? null,
        storageBucket: firebase.storageBucket ?? null,
        razorpayMode: env.RAZORPAY_KEY_ID
          ? /^rzp_test_/.test(env.RAZORPAY_KEY_ID)
            ? "test-prefix"
            : "NOT-TEST"
          : "absent",
        paymentSecretPresent: Boolean(env.RAZORPAY_KEY_SECRET),
        webhookSecretPresent: Boolean(env.RAZORPAY_WEBHOOK_SECRET),
        configuredRecipientSynthetic: env.BREVO_TEST_RECIPIENT
          ? env.BREVO_TEST_RECIPIENT.endsWith("@example.invalid")
          : null,
        bootstrapIdentitySynthetic: env.SUPER_ADMIN_EMAIL
          ? env.SUPER_ADMIN_EMAIL.endsWith("@example.invalid")
          : null,
        secretReferences: (fn.serviceConfig?.secretEnvironmentVariables ?? []).map((s) => ({
          key: s.key,
          projectId: s.projectId,
          secret: s.secret,
          version: s.version,
        })),
        trigger: fn.eventTrigger
          ? { region: fn.eventTrigger.triggerRegion, filters: fn.eventTrigger.eventFilters }
          : null,
        webhookUrl: fn.name.endsWith("/razorpayWebhook") ? fn.serviceConfig?.uri : undefined,
      }),
    );
  }
  const db = await get(`https://firestore.googleapis.com/v1/projects/${project}/databases`);
  console.log(
    JSON.stringify({
      databasesStatus: db.status,
      databases: db.data?.databases?.map((d) => ({
        name: d.name,
        location: d.locationId,
        type: d.type,
      })),
    }),
  );
  const storage = await get(`https://storage.googleapis.com/storage/v1/b?project=${project}`);
  console.log(
    JSON.stringify({
      storageStatus: storage.status,
      buckets: storage.data?.items?.map((b) => ({ name: b.name, location: b.location })),
    }),
  );
  const identity = await get(
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config`,
  );
  console.log(JSON.stringify({ authStatus: identity.status, authName: identity.data?.name }));
  const emails = await get(
    `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/emailConfiguration/workflows`,
  );
  console.log(
    JSON.stringify({
      emailConfigStatus: emails.status,
      workflowEnabled:
        emails.status === 404 ? false : (emails.data?.fields?.enabled?.booleanValue ?? null),
    }),
  );
}
main().catch(() => {
  console.error("Verification stopped; error details suppressed to protect credentials.");
  process.exitCode = 1;
});
