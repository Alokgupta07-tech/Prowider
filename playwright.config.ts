import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const target = new URL(process.env.TEST_DATABASE_URL || "");
if (!target.pathname.endsWith("_test"))
  throw Error("Use a dedicated *_test database");
const baseURL = "http://localhost:3210";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  expect: { timeout: 12000 },
  timeout: 150000,
  workers: 1,
  use: {
    baseURL,
    launchOptions: {
      executablePath: process.env.CHROME_PATH,
      args: ["--disable-dev-shm-usage"],
    },
  },
  webServer: {
    gracefulShutdown: { signal: "SIGTERM", timeout: 10000 },
    command: "node tests/server.mjs",
    url: baseURL + "/api/health",
    reuseExistingServer: false,
    env: {
      APP_URL: baseURL,
      DATABASE_URL: target.href,
      DATABASE_DIRECT_URL: target.href,
      SESSION_SECRET: randomUUID(),
      WEBHOOK_SECRET: randomUUID(),
      TEST_ADMIN_PASSWORD: "local-only-playwright",
    },
  },
});
