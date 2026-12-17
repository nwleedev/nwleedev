import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

export const vitestBaseConfig = defineConfig({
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
      "react-aria-components/Slider",
      "react-aria-components/TextArea",
      "react-aria-components/TextField",
      "react-aria-components/ToggleButton",
      "react-aria-components/ToggleButtonGroup",
      "react-aria-components/Tooltip",
    ],
  },
  test: {
    allowOnly: !process.env.CI,
    attachmentsDir: fileURLToPath(new URL("../../temps/canvas-vitest-artifacts/", import.meta.url)),
    restoreMocks: true,
    clearMocks: true,
    unstubGlobals: true,
    env: { TZ: "UTC" },
  },
})
