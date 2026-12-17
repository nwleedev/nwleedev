import { fileURLToPath } from "node:url"
import { defineConfig, type PlaywrightTestConfig } from "@playwright/test"

export interface PlaywrightSuiteOptions {
  testDir: string
  outputName: string
  reportName: string
  projects: NonNullable<PlaywrightTestConfig["projects"]>
}

export function createPlaywrightConfig(
  options: PlaywrightSuiteOptions,
): PlaywrightTestConfig {
  return defineConfig({
    testDir: options.testDir,
    outputDir: fileURLToPath(
      new URL(`../../temps/canvas-playwright-${options.outputName}`, import.meta.url),
    ),
    preserveOutput: "failures-only",
    forbidOnly: Boolean(process.env.CI),
    retries: process.env.CI ? 2 : 0,
    workers: 3,
    timeout: 45_000,
    expect: {
      timeout: 10_000,
    },
    reporter: process.env.CI
      ? [
          ["list"],
          [
            "html",
            {
              open: "never",
              outputFolder: fileURLToPath(
                new URL(
                  `../../temps/canvas-playwright-${options.reportName}`,
                  import.meta.url,
                ),
              ),
            },
          ],
        ]
      : [["list"]],
    use: {
      baseURL: "http://127.0.0.1:5173",
      locale: "ko-KR",
      timezoneId: "Asia/Seoul",
      actionTimeout: 10_000,
      screenshot: "only-on-failure",
      trace: "retain-on-failure",
    },
    webServer: {
      command: process.env.PLAYWRIGHT_SKIP_BUILD
        ? "pnpm preview"
        : "pnpm build && pnpm preview",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    projects: options.projects,
  })
}
