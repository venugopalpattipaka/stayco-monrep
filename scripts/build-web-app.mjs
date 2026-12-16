import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const VALID_APPS = ["guest-web", "host-web", "admin-web", "support-web"];
const appArg = process.argv[2];
const modeArg = process.argv[3] || process.env.STAYCO_BUILD_MODE || "staging";

const targets = appArg === "all" ? VALID_APPS : [appArg];
if (!appArg || targets.some((t) => !VALID_APPS.includes(t))) {
  console.error(
    `Usage: node scripts/build-web-app.mjs <${VALID_APPS.join("|")}|all> [staging|production|development]`,
  );
  process.exit(1);
}

const viteBin = path.resolve("node_modules", "vite", "bin", "vite.js");
const roleByTarget = {
  "guest-web": "guest",
  "host-web": "host",
  "admin-web": "admin",
  "support-web": "support",
};

function syncTargetWellKnown(target) {
  const outWellKnownDir = path.resolve("dist", target, ".well-known");
  const appWellKnownSrc = path.resolve("apps", target, "well-known");
  fs.rmSync(outWellKnownDir, { recursive: true, force: true });
  if (fs.existsSync(appWellKnownSrc)) {
    fs.mkdirSync(outWellKnownDir, { recursive: true });
    for (const file of fs.readdirSync(appWellKnownSrc)) {
      fs.copyFileSync(path.join(appWellKnownSrc, file), path.join(outWellKnownDir, file));
    }
  }
}

for (const target of targets) {
  console.log(`\n=== Building ${target} (mode=${modeArg}) ===`);
  const res = spawnSync(process.execPath, [viteBin, "build", "--mode", modeArg], {
    stdio: "inherit",
    env: {
      ...process.env,
      STAYCO_WEB_APP: target,
      VITE_APP_ROLE: roleByTarget[target],
    },
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
  syncTargetWellKnown(target);
}
