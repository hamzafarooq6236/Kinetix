import { defineConfig } from "@playwright/test";

process.loadEnvFile?.(".env");
const PORT = 3100;
export default defineConfig({
  testDir: "tests/e2e", workers: 1, fullyParallel: false, timeout: 60_000, reporter: [["list"], ["html", { open: "never" }]],
  use: { channel: "msedge", baseURL: `http://localhost:${PORT}`, viewport: { width: 1366, height: 900 }, trace: "retain-on-failure" },
  // The journey runs against the test database and the offline AI provider, never the demonstration data.
  webServer: { command: `npx next start -p ${PORT}`, url: `http://localhost:${PORT}/signin`, timeout: 120_000, reuseExistingServer: false,
    env: { ...process.env as Record<string, string>, DATABASE_URL: process.env.TEST_DATABASE_URL!, MAIL_OUTBOX: "1", AI_API_KEY: "", APP_URL: `http://localhost:${PORT}`, STORAGE_DIR: "storage-test" } },
  globalSetup: "./tests/global-setup.ts",
});
