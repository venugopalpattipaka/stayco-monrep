// Explicitly requested staging account change. No passwords, email or production access.
const { createRequire } = require("node:module");
const load = createRequire("C:/Temp/stayo-phase3-verify/package.json");
const backend = createRequire("C:/Temp/stayo-phase3-verify/functions/package.json");
const cli = load("firebase-tools/lib/auth");
const { initializeApp, deleteApp } = backend("firebase-admin/app");
const { getAuth } = backend("firebase-admin/auth");
const project = "stayo-staging";
const email = "venugopalpattipaka@gmail.com";
const ensure = (ok, message) => {
  if (!ok) throw new Error(message);
};
async function main() {
  ensure(process.argv.includes("--apply-stayo-staging"), "Explicit staging flag required");
  ensure(
    !process.env.FIREBASE_AUTH_EMULATOR_HOST && !process.env.FIRESTORE_EMULATOR_HOST,
    "Unexpected emulator overrides",
  );
  const account = cli.getProjectDefaultAccount(process.cwd());
  const token = await cli.getAccessToken(account.tokens.refresh_token, [
    "https://www.googleapis.com/auth/cloud-platform",
  ]);
  async function api(url, method = "GET", body) {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token.access_token}`,
        "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(60000),
    });
    ensure(response.ok, `Staging API HTTP ${response.status}`);
    return response.json();
  }
  const config = await api(
    `https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/asia-south1/functions/queueWelcomeEmails`,
  );
  ensure(
    config.name.startsWith(`projects/${project}/`) &&
      config.serviceConfig.environmentVariables.EMAIL_DELIVERY_DISABLED === "true",
    "Staging email guard missing",
  );
  const app = initializeApp(
    {
      projectId: project,
      credential: {
        getAccessToken: async () => ({ access_token: token.access_token, expires_in: 3600 }),
      },
    },
    "staging-admin-assignment",
  );
  try {
    const auth = getAuth(app);
    const user = await auth.getUserByEmail(email);
    ensure(
      user.email === email && user.emailVerified && !user.disabled,
      "A verified, active staging account is required",
    );
    const claims = { ...user.customClaims, role: "super_admin", roles: ["super_admin"] };
    await auth.setCustomUserClaims(user.uid, claims);
    const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
    const now = new Date().toISOString();
    const fields = {
      role: { stringValue: "super_admin" },
      accountCategory: { stringValue: "staff" },
      updatedAt: { timestampValue: now },
      staffProvisionedAt: { timestampValue: now },
    };
    await api(
      `${base}/users/${encodeURIComponent(user.uid)}?${Object.keys(fields)
        .map((key) => `updateMask.fieldPaths=${key}`)
        .join("&")}`,
      "PATCH",
      { fields },
    );
    await api(`${base}/auditLogs`, "POST", {
      fields: {
        action: { stringValue: "staging_super_admin_assignment" },
        targetId: { stringValue: user.uid },
        role: { stringValue: "super_admin" },
        source: { stringValue: "explicit_user_request" },
        createdAt: { timestampValue: now },
      },
    });
    const verified = await auth.getUser(user.uid);
    const profile = await api(`${base}/users/${encodeURIComponent(user.uid)}`);
    ensure(
      verified.customClaims?.role === "super_admin" &&
        profile.fields.role.stringValue === "super_admin",
      "Role verification failed",
    );
    console.log(
      JSON.stringify({
        project,
        uid: user.uid,
        role: "super_admin",
        verified: true,
        emailDeliveryDisabled: true,
      }),
    );
  } finally {
    await deleteApp(app);
  }
}
main().catch((error) => {
  console.error(
    error.code === "auth/user-not-found"
      ? "Account is not registered in staging. Sign in with Google once first."
      : error.message,
  );
  process.exitCode = 1;
});
