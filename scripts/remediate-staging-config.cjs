// Explicit staging-only provisioning and dotenv migration. Never logs values.
const fs = require("node:fs");
const auth = require("firebase-tools/lib/auth");
const project = "stayo-staging";
async function main() {
  if (process.argv[2] !== "--apply-stayo-staging")
    throw new Error("Explicit staging confirmation required");
  const account = auth.getProjectDefaultAccount(process.cwd());
  const token = await auth.getAccessToken(account.tokens.refresh_token, [
    "https://www.googleapis.com/auth/cloud-platform",
  ]);
  async function request(url, method = "GET", body) {
    const r = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token.access_token}`,
        "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!r.ok && r.status !== 404) {
      const error = await r.json().catch(() => ({}));
      console.log(
        JSON.stringify({
          operation: method,
          host: new URL(url).host,
          status: r.status,
          reasons: error.error?.details?.map((d) => d.reason).filter(Boolean),
        }),
      );
      throw new Error(`Staging API HTTP ${r.status}`);
    }
    return { status: r.status, data: r.ok ? await r.json() : null };
  }
  const endpoint = `https://firebasestorage.googleapis.com/v1alpha/projects/${project}/defaultBucket`;
  const api = await request(
    `https://serviceusage.googleapis.com/v1/projects/280797930818/services/firebasestorage.googleapis.com`,
  );
  if (api.data?.state !== "ENABLED") {
    await request(
      `https://serviceusage.googleapis.com/v1/projects/280797930818/services/firebasestorage.googleapis.com:enable`,
      "POST",
      {},
    );
    console.log("Staging Storage API enable requested. Rerun after propagation.");
    return;
  }
  let bucket = await request(endpoint);
  if (bucket.status === 404) bucket = await request(endpoint, "POST", { location: "asia-south1" });
  const current = await request(endpoint);
  if (!JSON.stringify(current.data).includes(`${project}.firebasestorage.app`))
    throw new Error("Unexpected bucket; stopped");
  console.log("Staging default bucket provisioned/verified: stayo-staging.firebasestorage.app");
  const file = "functions/.env.stayo-staging";
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  const values = Object.fromEntries(
    lines
      .filter((l) => /^\w+=/.test(l))
      .map((l) => {
        const n = l.indexOf("=");
        return [l.slice(0, n), l.slice(n + 1).replace(/^(["'])(.*)\1$/, "$2")];
      }),
  );
  const keys = ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"];
  if (values.RAZORPAY_KEY_ID && !/^rzp_test_/.test(values.RAZORPAY_KEY_ID))
    throw new Error("Only test keys permitted");
  for (const key of keys) {
    const base = `https://secretmanager.googleapis.com/v1/projects/${project}/secrets`;
    const existing = await request(`${base}/${key}`);
    if (existing.status === 404) {
      if (!values[key]) throw new Error("Required staging credential absent");
      await request(`${base}?secretId=${key}`, "POST", { replication: { automatic: {} } });
      await request(`${base}/${key}:addVersion`, "POST", {
        payload: { data: Buffer.from(values[key]).toString("base64") },
      });
    }
    console.log(`Staging secret reference ready: ${key}`);
  }
  const replacements = {
    SUPER_ADMIN_EMAIL: "staging-admin@example.invalid",
    BREVO_TEST_RECIPIENT: "staging-mail@example.invalid",
    EMAIL_DELIVERY_DISABLED: "true",
  };
  const removed = new Set([...keys, ...Object.keys(replacements)]);
  const retained = lines.filter((l) => !removed.has(l.split("=")[0].trim()));
  fs.writeFileSync(
    file,
    retained.join("\n").trimEnd() +
      "\n" +
      Object.entries(replacements)
        .map(([k, v]) => `${k}=${v}`)
        .join("\n") +
      "\n",
  );
  console.log(
    "Staging dotenv migrated: synthetic identities, email kill switch, payment values removed.",
  );
}
main().catch((e) => {
  console.error(
    e.message?.startsWith("Staging API HTTP")
      ? e.message
      : "Staging remediation stopped; details suppressed.",
  );
  process.exitCode = 1;
});
