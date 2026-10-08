import { defineConfig, devices } from "@playwright/test";

const PORT = 3200;

// Dev-mode checks (React/Next dev-only warnings); run with `npm run test:e2e:dev`.
export default defineConfig({
  testDir: "./e2e",
  testMatch: "dev-warnings.spec.ts",
  timeout: 240_000,
  fullyParallel: true,
  workers: 2,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: `node node_modules/next/dist/bin/next dev -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
