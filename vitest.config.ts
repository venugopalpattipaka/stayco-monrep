import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname ?? ".", "src") } },
  test: {
    testTimeout: 30000,
    maxWorkers: 4,
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "functions/tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      reportsDirectory: path.join(process.env.TEMP ?? ".test-artifacts", "stayo-coverage"),
    },
  },
});
