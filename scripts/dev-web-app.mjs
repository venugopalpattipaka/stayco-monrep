import { spawn } from "node:child_process";
import path from "node:path";

const VALID_APPS = ["guest-web", "host-web", "admin-web", "support-web"];
const DEFAULT_PORTS = {
  "guest-web": "8443",
  "host-web": "8444",
  "admin-web": "8445",
  "support-web": "8446",
};
const ROLE_BY_TARGET = {
  "guest-web": "guest",
  "host-web": "host",
  "admin-web": "admin",
  "support-web": "support",
};

const appArg = process.argv[2];
if (!appArg || !VALID_APPS.includes(appArg)) {
  console.error(`Usage: node scripts/dev-web-app.mjs <${VALID_APPS.join("|")}> [port]`);
  process.exit(1);
}

const port = process.env.PORT?.trim() || process.argv[3] || DEFAULT_PORTS[appArg];
const viteBin = path.resolve("node_modules", "vite", "bin", "vite.js");

console.log(`Starting ${appArg} dev server on http://localhost:${port}`);

const child = spawn(process.execPath, [viteBin, "--host", "0.0.0.0", "--port", port], {
  stdio: "inherit",
  env: {
    ...process.env,
    STAYCO_WEB_APP: appArg,
    VITE_APP_ROLE: ROLE_BY_TARGET[appArg],
    PORT: port,
  },
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
