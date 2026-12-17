import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

const artifacts = fileURLToPath(new URL(`../../temps/canvas-vitest-${process.pid}/`, import.meta.url))

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  optimizeDeps: {
    include: [
      "react-aria-components/Button",
      "react-aria-components/Checkbox",
      "react-aria-components/ColorArea",
      "react-aria-components/ColorField",
      "react-aria-components/ColorPicker",
      "react-aria-components/ColorSlider",
      "react-aria-components/ColorSwatchPicker",
      "react-aria-components/Dialog",
      "react-aria-components/Input",
      "react-aria-components/Label",
      "react-aria-components/Popover",
      "react-aria-components/TextField",
      "react-aria-components/ToggleButton",
      "react-aria-components/ToggleButtonGroup",
    ],
  },
  test: {
    attachmentsDir: artifacts,
    projects: [
      {
        extends: true,
        test: { name: "unit", include: ["tests/unit/**/*.test.ts"] },
      },
      {
        extends: true,
        test: { name: "model", include: ["tests/integration/model/**/*.test.ts"] },
      },
      {
        extends: true,
        test: { name: "dom", environment: "jsdom", include: ["tests/integration/dom/**/*.test.tsx"] },
      },
      {
        extends: true,
        test: {
          name: "components",
          include: ["tests/integration/components/**/*.test.tsx"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            screenshotDirectory: artifacts,
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
})
