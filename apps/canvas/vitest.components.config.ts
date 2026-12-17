import { fileURLToPath } from "node:url"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig, mergeConfig } from "vitest/config"
import { vitestBaseConfig } from "./vitest.shared.ts"

export default mergeConfig(
  vitestBaseConfig,
  defineConfig({
    optimizeDeps: {
      include: [
        "react-aria-components/Button",
        "react-aria-components/Dialog",
        "react-aria-components/Focusable",
        "react-aria-components/Label",
        "react-aria-components/ListBox",
        "react-aria-components/Modal",
        "react-aria-components/Popover",
        "react-aria-components/RadioGroup",
        "react-aria-components/Select",
        "react-aria-components/Slider",
        "react-aria-components/Toast",
        "react-aria-components/Tooltip",
      ],
    },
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
