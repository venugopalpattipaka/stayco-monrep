#!/usr/bin/env node
/**
 * Automates Firebase Android app registration, debug SHA-1/SHA-256 upload,
 * and google-services.json download into android/app/src/<env>/google-services.json.
 *
 * Usage:
 *   pnpm run android:firebase:staging
 *   pnpm run android:firebase:production
 *   pnpm run android:firebase:host:staging
 *   pnpm run android:firebase:host:production
 *   node scripts/setup-android-firebase.mjs --env=staging --app=admin
 *   node scripts/setup-android-firebase.mjs --env=staging --app=support
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ENV_MAP = {
  "guest:staging": {
    projectId: "stayo-staging",
    packageName: "app.stayco.mobile.staging",
    displayName: "StayCo Guest Staging Android",
    output: "android/app/src/guestStaging/google-services.json",
  },
  "guest:production": {
    projectId: "stayco-37344",
    packageName: "app.stayco.mobile",
    displayName: "StayCo Guest Production Android",
    output: "android/app/src/guestProduction/google-services.json",
  },
  "host:staging": {
    projectId: "stayo-staging",
    packageName: "app.stayco.host.staging",
    displayName: "StayCo Host Staging Android",
    output: "android/app/src/hostStaging/google-services.json",
  },
  "host:production": {
    projectId: "stayco-37344",
    packageName: "app.stayco.host",
    displayName: "StayCo Host Production Android",
    output: "android/app/src/hostProduction/google-services.json",
  },
  "admin:staging": {
    projectId: "stayo-staging",
    packageName: "app.stayco.admin.staging",
    displayName: "StayCo Admin Staging Android",
    output: "android/app/src/adminStaging/google-services.json",
  },
  "admin:production": {
    projectId: "stayco-37344",
    packageName: "app.stayco.admin",
    displayName: "StayCo Admin Production Android",
    output: "android/app/src/adminProduction/google-services.json",
  },
  "support:staging": {
    projectId: "stayo-staging",
    packageName: "app.stayco.support.staging",
    displayName: "StayCo Support Staging Android",
    output: "android/app/src/supportStaging/google-services.json",
  },
  "support:production": {
    projectId: "stayco-37344",
    packageName: "app.stayco.support",
    displayName: "StayCo Support Production Android",
    output: "android/app/src/supportProduction/google-services.json",
  },
};

function getEnvArg() {
  const envArg = process.argv.slice(2).find((item) => item.startsWith("--env="));
  const appArg = process.argv.slice(2).find((item) => item.startsWith("--app="));
  const envName = envArg ? envArg.slice("--env=".length).trim() : "staging";
  const appName = appArg ? appArg.slice("--app=".length).trim() : "guest";
  const key = `${appName}:${envName}`;
  if (!(key in ENV_MAP)) {
    throw new Error(
      `Unsupported target '${key}'. Expected app in [guest, host, admin, support] and env in [staging, production].`,
    );
  }
  return ENV_MAP[key];
}

function getFirebaseInvocation() {
  const jsEntry = path.resolve(process.cwd(), "node_modules/firebase-tools/lib/bin/firebase.js");
  if (fs.existsSync(jsEntry)) {
    return { bin: process.execPath, prefixArgs: [jsEntry] };
  }
  return {
    bin: process.platform === "win32" ? "npx.cmd" : "npx",
    prefixArgs: ["firebase"],
  };
}

function runFirebaseJson(args) {
  const { bin, prefixArgs } = getFirebaseInvocation();
  try {
    const raw = execFileSync(bin, [...prefixArgs, ...args, "--json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return JSON.parse(raw);
  } catch (err) {
    // Firebase CLI on Node 24/Windows sometimes aborts on spinner cleanup AFTER writing valid JSON to stdout.
    const stdout = typeof err?.stdout === "string" ? err.stdout.trim() : "";
    if (stdout.startsWith("{")) {
      const parsed = JSON.parse(stdout);
      if (parsed?.status === "success") {
        return parsed;
      }
    }
    throw err;
  }
}

function getDebugKeystoreShas() {
  const androidDir = path.join(os.homedir(), ".android");
  const keystorePath = path.join(androidDir, "debug.keystore");
  if (!fs.existsSync(keystorePath)) {
    fs.mkdirSync(androidDir, { recursive: true });
    console.log("Creating standard Android debug.keystore for SHA-1 / SHA-256...");
    execFileSync(
      "keytool",
      [
        "-genkeypair",
        "-v",
        "-keystore",
        keystorePath,
        "-storepass",
        "android",
        "-alias",
        "androiddebugkey",
        "-keypass",
        "android",
        "-keyalg",
        "RSA",
        "-keysize",
        "2048",
        "-validity",
        "10000",
        "-dname",
        "CN=Android Debug,O=Android,C=US",
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
  }
  const output = execFileSync(
    "keytool",
    [
      "-list",
      "-v",
      "-keystore",
      keystorePath,
      "-alias",
      "androiddebugkey",
      "-storepass",
      "android",
      "-keypass",
      "android",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  const sha1 = output.match(/SHA1:\s*([0-9A-F:]+)/i)?.[1]?.trim();
  const sha256 = output.match(/SHA256:\s*([0-9A-F:]+)/i)?.[1]?.trim();
  return [sha1, sha256].filter(Boolean);
}

function main() {
  const cfg = getEnvArg();
  console.log(`\nChecking Android apps in Firebase project '${cfg.projectId}'...`);

  const listRes = runFirebaseJson(["apps:list", "ANDROID", "--project", cfg.projectId]);
  const existingApps = listRes?.result ?? [];
  let app = existingApps.find((entry) => entry.packageName === cfg.packageName);

  if (!app) {
    console.log(`Creating Firebase Android app '${cfg.packageName}'...`);
    const createRes = runFirebaseJson([
      "apps:create",
      "ANDROID",
      cfg.displayName,
      "--package-name",
      cfg.packageName,
      "--project",
      cfg.projectId,
    ]);
    app = createRes?.result;
  } else {
    console.log(`Found existing Firebase Android app: ${app.appId} (${app.packageName})`);
  }

  if (!app?.appId) {
    throw new Error(`Could not resolve Firebase Android App ID for ${cfg.packageName}.`);
  }

  const debugShas = getDebugKeystoreShas();
  if (debugShas.length > 0) {
    const existingShaRes = runFirebaseJson([
      "apps:android:sha:list",
      app.appId,
      "--project",
      cfg.projectId,
    ]);
    const existingSet = new Set(
      (existingShaRes?.result ?? []).map((item) =>
        String(item.shaHash || "")
          .replace(/:/g, "")
          .toLowerCase(),
      ),
    );
    for (const sha of debugShas) {
      const normalized = sha.replace(/:/g, "").toLowerCase();
      if (existingSet.has(normalized)) {
        console.log(`SHA already registered: ${sha}`);
        continue;
      }
      console.log(`Registering debug SHA: ${sha}`);
      runFirebaseJson(["apps:android:sha:create", app.appId, sha, "--project", cfg.projectId]);
    }
  } else {
    console.log(
      "Note: No ~/.android/debug.keystore found yet. Open Android Studio / run a debug build once, then re-run this script to upload SHA-1/SHA-256.",
    );
  }

  const targetPath = path.resolve(process.cwd(), cfg.output);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const sdkRes = runFirebaseJson([
    "apps:sdkconfig",
    "ANDROID",
    app.appId,
    "--project",
    cfg.projectId,
  ]);
  const fileContents = sdkRes?.result?.fileContents;
  if (!fileContents) {
    throw new Error(`Firebase sdkconfig did not return fileContents for ${app.appId}.`);
  }
  fs.writeFileSync(targetPath, fileContents, "utf8");
  console.log(`\nSaved ${cfg.output} successfully.`);
}

main();
