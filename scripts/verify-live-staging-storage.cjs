// Explicitly authorized temporary fixtures only; never invoke application Functions.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { createRequire } = require("node:module");
const isolated = createRequire("C:/Temp/stayo-phase3-verify/package.json");
const adminRequire = createRequire("C:/Temp/stayo-phase3-verify/functions/package.json");
const cliAuth = isolated("firebase-tools/lib/auth");
const { initializeApp, deleteApp } = adminRequire("firebase-admin/app");
const { getAuth } = adminRequire("firebase-admin/auth");
const project = "stayo-staging";
const bucket = "stayo-staging.firebasestorage.app";
const runId = `storage-test-${crypto.randomUUID()}`;
const report = {
  project,
  bucket,
  runId,
  startedAt: new Date().toISOString(),
  users: [],
  tests: [],
  cleanup: [],
};
const reportPath = path.resolve("docs", "STAGING_STORAGE_LIVE_RESULTS.json");
function save() {
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
}
function ensure(condition, message) {
  if (!condition) throw new Error(message);
}
async function main() {
  ensure(
    process.argv.includes("--execute-stayo-staging-storage-only"),
    "Explicit staging execution flag required",
  );
  ensure(
    !process.env.FIREBASE_AUTH_EMULATOR_HOST && !process.env.FIREBASE_STORAGE_EMULATOR_HOST,
    "Live checks refuse emulator overrides",
  );
  const account = cliAuth.getProjectDefaultAccount(process.cwd());
  ensure(account?.tokens?.refresh_token, "CLI authentication required");
  const access = await cliAuth.getAccessToken(account.tokens.refresh_token, [
    "https://www.googleapis.com/auth/cloud-platform",
  ]);
  const headers = { Authorization: `Bearer ${access.access_token}` };
  async function metadata(url) {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
    ensure(r.ok, `Staging metadata HTTP ${r.status}`);
    return r.json();
  }
  const b = await metadata(`https://storage.googleapis.com/storage/v1/b/${bucket}`);
  ensure(
    b.name === bucket && String(b.projectNumber) === "280797930818",
    "Bucket ownership mismatch",
  );
  const apps = await metadata(
    `https://firebase.googleapis.com/v1beta1/projects/${project}/webApps`,
  );
  const webApp = apps.apps?.find((a) => a.name.startsWith(`projects/${project}/webApps/`));
  ensure(webApp, "Staging Web App unavailable");
  const config = await metadata(`https://firebase.googleapis.com/v1beta1/${webApp.name}/config`);
  ensure(
    config.projectId === project && config.storageBucket === bucket && config.apiKey,
    "Staging SDK configuration mismatch",
  );
  const app = initializeApp(
    {
      projectId: project,
      storageBucket: bucket,
      credential: {
        getAccessToken: async () => ({ access_token: access.access_token, expires_in: 3600 }),
      },
    },
    runId,
  );
  const auth = getAuth(app);
  const identities = [
    { email: "staging-guest@example.invalid", role: "guest" },
    { email: "staging-host@example.invalid", role: "owner" },
    { email: "staging-admin@example.invalid", role: "super_admin" },
  ].map((u) => ({
    ...u,
    uid: `${runId}-${u.role}`,
    password: crypto.randomBytes(32).toString("base64url"),
  }));
  const created = [];
  const attemptedPaths = new Set();
  try {
    for (const u of identities) {
      let exists = false;
      try {
        await auth.getUserByEmail(u.email);
        exists = true;
      } catch (e) {
        if (e.code !== "auth/user-not-found") throw new Error("Fixture existence lookup failed");
      }
      ensure(!exists, "Existing synthetic account found; refusing to modify it");
    }
    for (const u of identities) {
      // Track the requested UID before creation so cleanup covers ambiguous responses.
      created.push(u);
      report.users.push({ uid: u.uid, role: u.role });
      save();
      await auth.createUser({
        uid: u.uid,
        email: u.email,
        password: u.password,
        emailVerified: false,
      });
      await auth.setCustomUserClaims(u.uid, { role: u.role });
      const response = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(config.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: u.email, password: u.password, returnSecureToken: true }),
          signal: AbortSignal.timeout(30000),
        },
      );
      ensure(response.ok, `Synthetic sign-in HTTP ${response.status}`);
      const session = await response.json();
      const verified = await auth.verifyIdToken(session.idToken);
      ensure(
        verified.aud === project && verified.uid === u.uid && verified.role === u.role,
        "Synthetic token target or role mismatch",
      );
      u.token = session.idToken;
    }
    const [guest, owner, admin] = identities;
    async function request(method, object, user, data, type = "application/octet-stream") {
      const url = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o`;
      const h = user ? { Authorization: `Firebase ${user.token}` } : {};
      if (method === "POST") {
        h["Content-Type"] = type;
        attemptedPaths.add(object);
      }
      return fetch(
        method === "POST"
          ? `${url}?uploadType=media&name=${encodeURIComponent(object)}`
          : `${url}/${encodeURIComponent(object)}?alt=media`,
        {
          method,
          headers: h,
          ...(data ? { body: data } : {}),
          signal: AbortSignal.timeout(60000),
        },
      );
    }
    async function check(name, method, object, user, expected, data, type, expectedBody) {
      const r = await request(method, object, user, data, type);
      const body = await r.arrayBuffer();
      const pass =
        r.status === expected && (!expectedBody || Buffer.from(body).equals(expectedBody));
      report.tests.push({ name, status: r.status, expected, pass });
      save();
      console.log(`${pass ? "PASS" : "FAIL"} ${name}: HTTP ${r.status}`);
      return pass;
    }
    const privatePath = `user-uploads/${owner.uid}/${runId}.txt`;
    const content = Buffer.from("Synthetic staging Storage fixture only.");
    const uploaded = await check(
      "Valid owner private upload",
      "POST",
      privatePath,
      owner,
      200,
      content,
      "text/plain",
    );
    ensure(uploaded, "Valid upload failed; dependent read checks stopped");
    await check(
      "Owner reads own private file",
      "GET",
      privatePath,
      owner,
      200,
      undefined,
      undefined,
      content,
    );
    await check("Anonymous private read denied", "GET", privatePath, null, 403);
    await check("Cross-user private read denied", "GET", privatePath, guest, 403);
    await check("Unauthorized super-admin private read denied", "GET", privatePath, admin, 403);
    await check(
      "Oversized private upload rejected",
      "POST",
      `user-uploads/${owner.uid}/${runId}-oversized.bin`,
      owner,
      403,
      Buffer.alloc(5 * 1024 * 1024 + 1),
    );
    const publicPath = `property-images/${owner.uid}/${runId}/public.png`;
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII=",
      "base64",
    );
    const publicUploaded = await check(
      "Valid owner public-image upload",
      "POST",
      publicPath,
      owner,
      200,
      png,
      "image/png",
    );
    if (publicUploaded)
      await check(
        "Anonymous public-image read unchanged",
        "GET",
        publicPath,
        null,
        200,
        undefined,
        undefined,
        png,
      );
    const unknown = `__staging_storage_test__/${runId}/denied.txt`;
    await check("Default deny anonymous read", "GET", unknown, null, 403);
    await check("Default deny owner read", "GET", unknown, owner, 403);
    await check("Default deny admin write", "POST", unknown, admin, 403, content, "text/plain");
  } finally {
    // Privileged deletion is cleanup only, never evidence of rules enforcement.
    for (const object of attemptedPaths) {
      try {
        ensure(object.includes(runId), "Cleanup scope mismatch");
        const url = `https://storage.googleapis.com/storage/v1/b/${bucket}/o/${encodeURIComponent(object)}`;
        const r = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
        if (r.status === 404) {
          report.cleanup.push({ kind: "object", status: "absent" });
          continue;
        }
        ensure(r.ok, "Cleanup object metadata failed");
        const m = await r.json();
        const d = await fetch(`${url}?ifGenerationMatch=${m.generation}`, {
          method: "DELETE",
          headers,
          signal: AbortSignal.timeout(30000),
        });
        ensure(d.ok, "Cleanup object delete failed");
        const verify = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
        ensure(verify.status === 404, "Cleanup object absence not verified");
        report.cleanup.push({ kind: "object", status: "deleted-and-verified" });
      } catch {
        report.cleanup.push({ kind: "object", path: object, status: "FAILED" });
      }
      save();
    }
    for (const u of created) {
      try {
        const found = await auth.getUser(u.uid);
        ensure(found.email === u.email, "Cleanup identity mismatch");
        await auth.deleteUser(u.uid);
        try {
          await auth.getUser(u.uid);
          throw new Error("User remains");
        } catch (e) {
          ensure(e.code === "auth/user-not-found", "User cleanup verification failed");
        }
        report.cleanup.push({ kind: "user", uid: u.uid, status: "deleted-and-verified" });
      } catch (e) {
        report.cleanup.push({
          kind: "user",
          uid: u.uid,
          status: e.code === "auth/user-not-found" ? "absent" : "FAILED",
        });
      }
      save();
    }
    await deleteApp(app);
    report.finishedAt = new Date().toISOString();
    save();
  }
  ensure(
    report.tests.length === 11 &&
      report.tests.every((t) => t.pass) &&
      report.cleanup.every((c) => c.status !== "FAILED"),
    "Live checks or cleanup incomplete",
  );
  console.log("PASS All 11 live Storage assertions; temporary users and files cleaned up.");
}
main().catch(() => {
  report.failed = true;
  save();
  console.error(
    "Live staging verification stopped; inspect sanitized results. Error details withheld to protect credentials.",
  );
  process.exitCode = 1;
});
