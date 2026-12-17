import { createPlaywrightConfig } from "./playwright.shared.ts"

export default createPlaywrightConfig({
  testDir: "./tests/integration/browser",
  outputName: "browser-results",
  reportName: "browser-report",
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
})
