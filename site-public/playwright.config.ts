import { defineConfig } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL || "http://127.0.0.1:3100";
const externalServer = !!process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 12_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    locale: "fr-FR",
    timezoneId: "Africa/Casablanca",
    viewport: { width: 1440, height: 1000 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
      args: process.env.PLAYWRIGHT_LAUNCH_ARGS
        ? JSON.parse(process.env.PLAYWRIGHT_LAUNCH_ARGS)
        : [],
    },
  },
  webServer: externalServer
    ? undefined
    : {
        command: "npx next dev --hostname 0.0.0.0 --port 3100",
        url: baseURL,
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
          DATABASE_URL: "",
          DIRECT_URL: "",
          RESEND_API_KEY: "",
          WHATSAPP_TOKEN: "",
        },
      },
});
