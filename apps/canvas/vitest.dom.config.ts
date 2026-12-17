import { fileURLToPath } from "node:url"
import { defineConfig, mergeConfig } from "vitest/config"
import { vitestBaseConfig } from "./vitest.shared.ts"

export default mergeConfig(
  vitestBaseConfig,
  defineConfig({
    test: {
      name: "dom",
      environment: "jsdom",
      setupFiles: [fileURLToPath(new URL("./vitest.setup.dom.ts", import.meta.url))],
      include: ["tests/integration/dom/**/*.test.tsx"],
    },
  }),
)
