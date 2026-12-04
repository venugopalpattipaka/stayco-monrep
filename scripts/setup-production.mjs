#!/usr/bin/env node
/**
 * One-time helper to populate gitignored `.env.production` (and Android `google-services.json`
 * when registered) from Firebase project `stayco-37344` + your live Razorpay key.
 *
 * Usage:
 *   pnpm setup:production
 *   pnpm setup:production --razorpay-key=rzp_live_XXXXXXXXXXXX
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { stdin as input, stdout as output } from "node:process";
import readline from "node:readline/promises";

const PROJECT_ID = "stayco-37344";
const ANDROID_APP_ID = "app.stayco.mobile";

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

function getCliArg(name) {
  const prefix = `--${name}=`;
  const match = process.argv.slice(2).find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : "";
}

function fetchFirebaseWebSdkConfig() {
  const { bin, prefixArgs } = getFirebaseInvocation();
  let raw = "";
  try {
    raw = execFileSync(
      bin,
      [...prefixArgs, "apps:sdkconfig", "web", "--project", PROJECT_ID, "--json"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
  } catch (err) {
    const stdout = typeof err?.stdout === "string" ? err.stdout.trim() : "";
    if (!stdout.startsWith("{")) throw err;
    raw = stdout;
  }
  const parsed = JSON.parse(raw);
  const sdk = parsed?.result?.sdkConfig ?? parsed?.sdkConfig;
  if (!sdk?.apiKey || !sdk?.appId || !sdk?.projectId) {
    throw new Error(
      `Could not parse web SDK config for ${PROJECT_ID}. Run 'npx firebase login' first and confirm a Web App exists in ${PROJECT_ID}.`,
    );
  }
  return sdk;
}

function tryFetchAndroidGoogleServices() {
  const target = path.resolve(process.cwd(), "android/app/src/production/google-services.json");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const { bin, prefixArgs } = getFirebaseInvocation();
  try {
    const rawList = execFileSync(
      bin,
      [...prefixArgs, "apps:list", "ANDROID", "--project", PROJECT_ID, "--json"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
    const parsedList = JSON.parse(rawList);
    const apps = parsedList?.result ?? [];
    const matched = apps.find((app) => app.packageName === ANDROID_APP_ID) ?? apps[0];
    if (!matched?.appId) {
      return false;
    }
    let rawSdk = "";
    try {
      rawSdk = execFileSync(
        bin,
        [...prefixArgs, "apps:sdkconfig", "android", matched.appId, "--project", PROJECT_ID, "--json"],
        { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
      );
    } catch (err) {
      const stdout = typeof err?.stdout === "string" ? err.stdout.trim() : "";
      if (!stdout.startsWith("{")) throw err;
      rawSdk = stdout;
    }
    const sdkParsed = JSON.parse(rawSdk);
    const fileContents = sdkParsed?.result?.fileContents;
    if (!fileContents) return false;
    fs.writeFileSync(target, fileContents, "utf8");
    return true;
  } catch {
    return false;
  }
}

async function main() {
  console.log(`\nFetching Firebase Web SDK config for ${PROJECT_ID}...`);
  const sdk = fetchFirebaseWebSdkConfig();

  let razorpayKey = getCliArg("razorpay-key");
  if (!razorpayKey) {
    const rl = readline.createInterface({ input, output });
    try {
      razorpayKey = (await rl.question("Enter live Razorpay Public Key (rzp_live_...): ")).trim();
    } finally {
      rl.close();
    }
  }

  if (!/^rzp_live_[A-Za-z0-9]+$/.test(razorpayKey)) {
    throw new Error("Invalid Razorpay live key. Expected format: rzp_live_<alphanumeric>.");
  }

  const envContent = [
    `# Live Production configuration for ${PROJECT_ID} (gitignored)`,
    `VITE_FIREBASE_API_KEY=${sdk.apiKey}`,
    `VITE_FIREBASE_AUTH_DOMAIN=${sdk.authDomain || `${PROJECT_ID}.firebaseapp.com`}`,
    `VITE_FIREBASE_PROJECT_ID=${sdk.projectId}`,
    `VITE_FIREBASE_STORAGE_BUCKET=${sdk.storageBucket || `${PROJECT_ID}.firebasestorage.app`}`,
    `VITE_FIREBASE_MESSAGING_SENDER_ID=${sdk.messagingSenderId || ""}`,
    `VITE_FIREBASE_APP_ID=${sdk.appId}`,
    "VITE_FIREBASE_GOOGLE_AUTH_ENABLED=true",
    "VITE_FIREBASE_PHONE_AUTH_ENABLED=true",
    "VITE_USE_FIREBASE_EMULATORS=false",
    "",
    `VITE_MEDIA_UPLOAD_URL=https://asia-south1-${PROJECT_ID}.cloudfunctions.net/mediaUpload`,
    "VITE_MEDIA_BASE_URL=https://media.stayco.app",
    `VITE_RAZORPAY_KEY_ID=${razorpayKey}`,
    "VITE_PUBLIC_SITE_URL=https://stayco.app",
    "VITE_PUBLIC_BUSINESS_NAME=StayCo",
    "VITE_PUBLIC_SUPPORT_EMAIL=support@staycationinfra.com",
    "",
  ].join("\n");

  fs.writeFileSync(path.resolve(process.cwd(), ".env.production"), envContent, "utf8");
  console.log("Wrote live .env.production cleanly.");

  const androidOk = tryFetchAndroidGoogleServices();
  if (androidOk) {
    console.log("Downloaded android/app/src/production/google-services.json.");
  } else {
    console.log(
      `\nNote: Could not auto-download google-services.json for '${ANDROID_APP_ID}' in ${PROJECT_ID}. Register it in Firebase Console and save to android/app/src/production/google-services.json.`,
    );
  }

  console.log("\nSetup complete! Now run:\n  pnpm build:mobile:production\n");
}

main().catch((err) => {
  console.error(`\n[setup:production failed] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
