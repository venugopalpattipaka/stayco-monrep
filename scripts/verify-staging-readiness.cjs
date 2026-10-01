// Read-only staging checks. No secret payloads, object writes or application calls.
const auth = require("firebase-tools/lib/auth");
const project = "stayo-staging";
const bucket = `${project}.firebasestorage.app`;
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
    if (!response.ok) throw new Error(`Read-only metadata check failed: HTTP ${response.status}`);
    return response.json();
  }
  const metadata = await get(`https://storage.googleapis.com/storage/v1/b/${bucket}`);
  if (metadata.name !== bucket || String(metadata.projectNumber) !== "280797930818")
    throw new Error("Storage project mismatch");
  console.log(`PASS Storage bucket ownership: ${bucket}`);
  const defaultBucket = await get(
    `https://firebasestorage.googleapis.com/v1alpha/projects/${project}/defaultBucket`,
  );
  if (!defaultBucket.bucket?.name?.endsWith(`/buckets/${bucket}`))
    throw new Error("Firebase default bucket mismatch");
  console.log("PASS Firebase default bucket linkage");
  const iam = await get(`https://storage.googleapis.com/storage/v1/b/${bucket}/iam`);
  if (
    iam.bindings?.some((b) =>
      b.members?.some((m) => ["allUsers", "allAuthenticatedUsers"].includes(m)),
    )
  )
    throw new Error("Public bucket IAM grant found");
  console.log("PASS No public bucket IAM grant");
  for (const key of ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"]) {
    const version = await get(
      `https://secretmanager.googleapis.com/v1/projects/${project}/secrets/${key}/versions/latest`,
    );
    if (version.state !== "ENABLED" || !version.name.startsWith("projects/280797930818/"))
      throw new Error("Staging secret metadata failed");
    console.log(`PASS Staging Secret Manager reference: ${key}; enabled; payload not accessed`);
  }
  const anonymous = await fetch(
    `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent("__staging_connectivity__/nonexistent")}`,
  );
  if (![401, 403].includes(anonymous.status))
    throw new Error(`Anonymous private-path check failed: HTTP ${anonymous.status}`);
  console.log(`PASS Anonymous Storage access denied: HTTP ${anonymous.status}; no objects written`);
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
