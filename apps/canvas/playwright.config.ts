import { defineConfig } from "@playwright/test"

export default defineConfig({
  testDir: "./tests",
  outputDir: `../../temps/canvas-playwright-${process.pid}`,
  preserveOutput: "failures-only",
  workers: 3,
  timeout: 45_000,
  use: {
    baseURL: "http://127.0.0.1:5173",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "pnpm build && pnpm preview",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    {
      name: "browser",
      testMatch: "**/integration/browser/**/*.test.ts",
      use: { browserName: "chromium" },
    },
    ...(["chromium", "firefox", "webkit"] as const).map((browserName) => ({
      name: `e2e-${browserName}`,
      testMatch: "**/e2e/**/*.test.ts",
      use: { browserName },
    })),
  ],
})
