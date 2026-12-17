import { createPlaywrightConfig } from "./playwright.shared.ts"

export default createPlaywrightConfig({
  testDir: "./tests/e2e",
  outputName: "e2e-results",
  reportName: "e2e-report",
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
    {
      name: "firefox",
      use: { browserName: "firefox" },
    },
    {
      name: "webkit",
      use: { browserName: "webkit" },
    },
  ],
})
