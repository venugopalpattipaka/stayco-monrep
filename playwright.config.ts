import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

export default defineConfig({
  testDir: "./e2e",
  outputDir: path.join(process.env.TEMP ?? ".test-artifacts", `stayco-playwright-${Date.now()}`),
  timeout: 45_000,
  expect: {
    timeout: 12_000,
  },
  use: { baseURL: "http://127.0.0.1:4173", trace: "retain-on-failure" },
  webServer: {
    command: 'cmd /c "set STAYCO_E2E=true&& pnpm exec vite --host 127.0.0.1 --port 4173"',
    url: "http://127.0.0.1:4173",
    reuseExistingServer: true,
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], browserName: "chromium" },
    },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], browserName: "chromium" },
    },
  ],
});
