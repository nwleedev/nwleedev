import { defineConfig, mergeConfig } from "vitest/config"
import { vitestBaseConfig } from "./vitest.shared.ts"

export default mergeConfig(
  vitestBaseConfig,
  defineConfig({
    test: {
      name: "unit",
      environment: "node",
      include: ["tests/unit/**/*.test.ts"],
    },
  }),
)
