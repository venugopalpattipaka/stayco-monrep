#!/usr/bin/env node
/**
 * Syncs Capacitor Android with a live-reload URL pointing to the local Vite dev server
 * (`pnpm dev` on port 8443), and optionally builds the staging debug APK.
 *
 * Usage:
 *   pnpm run android:live             # syncs capacitor.config.json to LAN http://<IP>:8443
 *   pnpm run android:live:apk         # syncs AND builds app-staging-debug.apk for phone install
 *   node scripts/setup-android-live.mjs --url=http://localhost:8443 --apk  (for USB adb reverse)
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function getArg(name) {
  const prefix = `--${name}=`;
  const match = process.argv.slice(2).find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : "";
}

function hasFlag(name) {
  return process.argv.slice(2).includes(`--${name}`);
}

function detectLanIp() {
  const interfaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    const isVirtual = /vEthernet|WSL|Hyper-V|VMware|VirtualBox|Loopback|ZeroTier|Tailscale/i.test(
      name,
    );
    for (const info of entries) {
      if (info.family === "IPv4" && !info.internal) {
        candidates.push({ name, address: info.address, isVirtual });
      }
    }
  }
  candidates.sort((a, b) => Number(a.isVirtual) - Number(b.isVirtual));
  return candidates[0]?.address ?? "";
}

function main() {
  const appArg = (getArg("app") || "guest").toLowerCase();
  const VALID_APPS = ["guest", "host", "admin", "support"];
  if (!VALID_APPS.includes(appArg)) {
    throw new Error(`Unsupported --app='${appArg}'. Expected one of: ${VALID_APPS.join(", ")}.`);
  }
  const port = getArg("port") || process.env.PORT || "8443";
  let serverUrl = getArg("url") || process.env.CAPACITOR_SERVER_URL || "";
  if (!serverUrl) {
    const ip = detectLanIp();
    if (!ip) {
      throw new Error(
        "Could not detect LAN IPv4 address. Pass --url=http://<YOUR_PC_IP>:8443 explicitly.",
      );
    }
    serverUrl = `http://${ip}:${port}`;
  }

  console.log(`\nConfiguring Capacitor Android live-reload (${appArg}) -> ${serverUrl}`);
  const capCli = path.resolve(process.cwd(), "node_modules/@capacitor/cli/bin/capacitor");
  const childEnv = {
    ...process.env,
    STAYCO_MOBILE_APP: appArg,
    VITE_APP_ROLE: appArg,
    CAPACITOR_SERVER_URL: serverUrl,
  };

  if (fs.existsSync(capCli)) {
    execFileSync(process.execPath, [capCli, "sync", "android"], {
      stdio: "inherit",
      env: childEnv,
    });
  } else {
    execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["cap", "sync", "android"], {
      stdio: "inherit",
      env: childEnv,
    });
  }

  const capitalApp = appArg.charAt(0).toUpperCase() + appArg.slice(1);
  const gradleTask = `assemble${capitalApp}StagingDebug`;
  const apkFlavorDir = `${appArg}Staging`;
  const apkFileName = `app-${appArg}-staging-debug.apk`;

  if (hasFlag("apk")) {
    const androidDir = path.resolve(process.cwd(), "android");
    const gradleBin = process.platform === "win32" ? "cmd.exe" : "./gradlew";
    const gradleArgs =
      process.platform === "win32"
        ? ["/c", "gradlew.bat", gradleTask, "--no-daemon"]
        : [gradleTask, "--no-daemon"];
    console.log(`\nBuilding live-reload ${apkFileName}...`);
    execFileSync(gradleBin, gradleArgs, {
      cwd: androidDir,
      stdio: "inherit",
      env: childEnv,
    });
    console.log(
      `\nLive-reload APK ready: android\\app\\build\\outputs\\apk\\${apkFlavorDir}\\debug\\${apkFileName}`,
    );
  }

  console.log("\nNext steps:");
  console.log("  1. Keep 'pnpm dev' running on this PC (same Wi-Fi as your phone).");
  console.log("  2. Install the APK on your phone once; edits in src/ will auto-reload!");
  console.log(
    `  3. Run 'pnpm build:${appArg}:mobile:staging' later to switch back to standalone APK mode.\n`,
  );
}

main();
