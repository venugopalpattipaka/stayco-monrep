import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const VALID_APPS = ["guest", "host", "admin", "support"];
const VALID_MODES = ["staging", "production", "development"];
const VALID_PLATFORMS = ["all", "android", "ios"];

const appArg = (process.argv[2] || "").trim().toLowerCase();
const modeArg = (process.argv[3] || process.env.STAYCO_BUILD_MODE || "staging")
  .trim()
  .toLowerCase();
const platformArg = (process.argv[4] || "all").trim().toLowerCase();

if (
  !VALID_APPS.includes(appArg) ||
  !VALID_MODES.includes(modeArg) ||
  !VALID_PLATFORMS.includes(platformArg)
) {
  console.error(
    "Usage: node scripts/build-mobile-app.mjs <guest|host|admin|support> [staging|production|development] [all|android|ios]",
  );
  process.exit(1);
}

const webTarget = `${appArg}-web`;
const buildScript = path.resolve("scripts", "build-web-app.mjs");
const capCli = path.resolve("node_modules", "@capacitor", "cli", "bin", "capacitor");
const env = {
  ...process.env,
  STAYCO_MOBILE_APP: appArg,
  STAYCO_WEB_APP: webTarget,
  VITE_APP_ROLE: appArg,
};

console.log(`\n=== Building StayCo ${appArg} mobile bundle (mode=${modeArg}) ===`);
execFileSync(process.execPath, [buildScript, webTarget, modeArg], {
  stdio: "inherit",
  env,
});

const syncArgs = platformArg === "all" ? ["sync"] : ["sync", platformArg];
console.log(`\n=== Syncing Capacitor (${appArg}, platform=${platformArg}) ===`);
if (fs.existsSync(capCli)) {
  execFileSync(process.execPath, [capCli, ...syncArgs], {
    stdio: "inherit",
    env,
  });
} else {
  execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["cap", ...syncArgs], {
    stdio: "inherit",
    env,
  });
}
