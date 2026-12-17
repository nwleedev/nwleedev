import { fileURLToPath } from "node:url"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig, mergeConfig } from "vitest/config"
import { vitestBaseConfig } from "./vitest.shared.ts"

export default mergeConfig(
  vitestBaseConfig,
  defineConfig({
    test: {
      name: "components",
      include: ["tests/integration/components/**/*.test.tsx"],
      browser: {
        enabled: true,
        headless: true,
        provider: playwright({ contextOptions: { locale: "ko-KR", timezoneId: "Asia/Seoul" } }),
        screenshotDirectory: fileURLToPath(new URL("../../temps/canvas-vitest-components/", import.meta.url)),
        instances: [{ browser: "chromium" }],
      },
    },
  }),
)
