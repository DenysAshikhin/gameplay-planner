import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  testIgnore: "dev-warnings.spec.ts",
  timeout: 120_000,
  expect: { timeout: 30_000 },
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: [["list"]],
  snapshotPathTemplate: "{testDir}/__snapshots__/{testFilePath}/{arg}{ext}",
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["Desktop Chrome"],
    // Snapshots show local times of the fixed test clock; pin the zone so they match on every machine.
    timezoneId: "America/Toronto",
  },
  // Tests run against the packaged site (dist/), the same files the VPS runs.
  // CI builds and packages in earlier steps; locally the test run does it.
  webServer: {
    command: process.env.CI ? "node dist/server.js" : "npm run build && npm run package && node dist/server.js",
    env: { PORT: String(PORT), HOSTNAME: "127.0.0.1" },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 600_000,
  },
});
