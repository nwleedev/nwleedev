import { defineConfig, mergeConfig } from "vitest/config"
import { vitestBaseConfig } from "./vitest.shared.ts"

export default mergeConfig(
  vitestBaseConfig,
  defineConfig({
    test: {
      name: "model",
      environment: "node",
      include: ["tests/integration/model/**/*.test.ts"],
    },
  }),
)
