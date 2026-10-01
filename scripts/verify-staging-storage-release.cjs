const fs = require("node:fs");
const crypto = require("node:crypto");
const auth = require("firebase-tools/lib/auth");

async function main() {
  const project = "stayo-staging";
  const account = auth.getProjectDefaultAccount(process.cwd());
  const token = await auth.getAccessToken(account.tokens.refresh_token, [
    "https://www.googleapis.com/auth/cloud-platform",
  ]);
  async function get(path) {
    if (!path.startsWith(`projects/${project}/`)) throw new Error("Non-staging resource refused");
    const r = await fetch(`https://firebaserules.googleapis.com/v1/${path}`, {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    if (!r.ok) throw new Error(`Rules metadata HTTP ${r.status}`);
    return r.json();
  }
  const release = await get(
    `projects/${project}/releases/firebase.storage/${project}.firebasestorage.app`,
  );
  const ruleset = await get(release.rulesetName);
  const files = ruleset.source?.files ?? [];
  const local = fs.readFileSync("storage.rules", "utf8");
  if (files.length !== 1 || files[0].content !== local)
    throw new Error("Deployed rules differ from the reviewed source");
  console.log(
    JSON.stringify(
      {
        release: release.name,
        ruleset: release.rulesetName,
        updatedAt: release.updateTime,
        exactSourceMatch: true,
        sha256: crypto.createHash("sha256").update(local).digest("hex"),
      },
      null,
      2,
    ),
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
