import { fileURLToPath } from "node:url"
import boundaries from "@boundaries/eslint-plugin"
import { defineConfig, globalIgnores } from "eslint/config"
import imports from "eslint-plugin-import"
import hooks from "eslint-plugin-react-hooks"
import tseslint from "typescript-eslint"

const sourceFiles = ["src/**/*.{ts,tsx}"]
const wheelZoomFiles = ["src/shared/input/wheel-zoom.ts"]
const testFiles = ["tests/**/*.{ts,tsx}"]
const testConfigFiles = [
  "vitest.shared.ts",
  "vitest.setup.dom.ts",
  "vitest.*.config.ts",
  "playwright.shared.ts",
  "playwright.*.config.ts",
]
const layers = ["app", "pages", "widgets", "features", "entities", "shared"]
const publicEntry = "index.{ts,tsx}"
const tsconfig = fileURLToPath(new URL("./tsconfig.json", import.meta.url))
const testTsconfig = fileURLToPath(new URL("./tsconfig.test.json", import.meta.url))

const restrictedTypes = {
  object: "Define the required fields or validate unknown input.",
}

const restrictedDomSyntax = [
  {
    selector: "CallExpression[callee.property.name='stopPropagation'], OptionalCallExpression[callee.property.name='stopPropagation']",
    message: "Do not call stopPropagation(); distinguish elements via event.target.",
  },
  {
    selector: "MemberExpression[property.name='getBoundingClientRect']",
    message: "Do not call getBoundingClientRect(); use ResizeObserver or IntersectionObserver.",
  },
]

const restrictedPreventDefaultSyntax = {
  selector: "CallExpression[callee.property.name='preventDefault'], OptionalCallExpression[callee.property.name='preventDefault']",
  message: "Do not call preventDefault() outside src/shared/input/wheel-zoom.ts.",
}

const restrictedTestSyntax = [
  {
    selector: "MemberExpression[object.name=/^(test|it|describe)$/][property.name='only'], MemberExpression[object.property.name='describe'][property.name='only']",
    message: "Do not leave .only in test files.",
  },
]

const elements = layers.map((type) => ({
  type,
  pattern: type === "app" || type === "shared" ? `src/${type}` : `src/${type}/*`,
  partialMatch: false,
}))

const testElements = [
  ...elements,
  { type: "test-support", pattern: "tests/support", partialMatch: false },
  { type: "test", pattern: "tests", partialMatch: false },
]

const testBrowserLegacyFiles = [
  { category: "test-browser-legacy", pattern: "tests/integration/browser/{context,editor-scene}.ts" },
]

const publicSourceTargets = layers.map((target) => ({
  element: {
    type: target,
    fileInternalPath: target === "shared" ? [`**/${publicEntry}`, "styles/index.css"] : publicEntry,
  },
}))

const lowerLayerPolicies = layers.slice(0, -1).map((type, index) => ({
  from: { element: { type } },
  allow: {
    to: layers.slice(index + 1).map((target) => ({
      element: {
        type: target,
        fileInternalPath: target === "shared" ? [`**/${publicEntry}`, "styles/index.css"] : publicEntry,
      },
    })),
  },
}))

export default defineConfig([
  globalIgnores(["dist/**"]),
  {
    files: sourceFiles,
    extends: [tseslint.configs.recommended],
    plugins: { boundaries, import: imports, "react-hooks": hooks },
    settings: {
      "boundaries/root-path": import.meta.dirname,
      "boundaries/legacy-templates": false,
      "boundaries/elements": elements,
      "import/resolver": { typescript: { project: tsconfig } },
    },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      "react-hooks/set-state-in-effect": "error",
      "react-hooks/static-components": "error",
      "@typescript-eslint/no-restricted-types": ["error", { types: restrictedTypes }],
      "boundaries/dependencies": ["error", {
        default: "disallow",
        checkInternals: true,
        policies: [
          {
            dependency: { relationship: { to: "internal" } },
            allow: { to: { element: { type: "*" } } },
          },
          {
            from: { element: { type: "app", fileInternalPath: "composition/**" } },
            allow: { to: { element: { type: ["features", "widgets"], fileInternalPath: "composition.{ts,tsx}" } } },
          },
          ...lowerLayerPolicies,
        ],
      }],
      "boundaries/no-unknown-files": "error",
      "boundaries/no-unknown-dependencies": "error",
      "boundaries/no-ignored-dependencies": "error",
      "import/no-cycle": ["error", { ignoreExternal: true }],
      "import/no-self-import": "error",
      "no-restricted-syntax": ["error", ...restrictedDomSyntax, restrictedPreventDefaultSyntax],
    },
  },
  {
    files: wheelZoomFiles,
    rules: {
      "no-restricted-syntax": ["error", ...restrictedDomSyntax],
    },
  },
  {
    files: sourceFiles,
    ignores: ["src/app/composition/**"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: [
          { name: "@zip.js/zip.js", message: "Use the archive operation provided by app composition." },
          { name: "idb", message: "Use the storage operation provided by app composition." },
        ],
        patterns: [
          { group: ["@zip.js/zip.js/**"], message: "Use the archive operation provided by app composition." },
          { group: ["idb/**"], message: "Use the storage operation provided by app composition." },
        ],
      }],
    },
  },
  {
    files: testFiles,
    extends: [tseslint.configs.recommended],
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: "error",
    },
    plugins: { boundaries, import: imports },
    settings: {
      "boundaries/root-path": import.meta.dirname,
      "boundaries/legacy-templates": false,
      "boundaries/elements": testElements,
      "boundaries/files": testBrowserLegacyFiles,
      "import/resolver": { typescript: { project: testTsconfig } },
    },
    rules: {
      "@typescript-eslint/no-restricted-types": ["error", { types: restrictedTypes }],
      "boundaries/dependencies": ["error", {
        default: "disallow",
        checkInternals: true,
        policies: [
          {
            from: { element: { type: "test-support" } },
            dependency: { relationship: { to: "internal" } },
            allow: { to: { element: { type: "test-support" } } },
          },
          {
            from: { element: { type: ["test", "test-support"] } },
            allow: { to: publicSourceTargets },
          },
          {
            from: { element: { type: "test" } },
            allow: {
              to: [
                { element: { type: "test-support" } },
                { file: { categories: "test-browser-legacy" } },
              ],
            },
          },
        ],
      }],
      "import/no-cycle": ["error", { ignoreExternal: true }],
      "import/no-self-import": "error",
      "no-restricted-syntax": ["error", ...restrictedTestSyntax],
    },
  },
  {
    files: testConfigFiles,
    extends: [tseslint.configs.recommended],
    settings: {
      "import/resolver": { typescript: { project: testTsconfig } },
    },
    rules: {
      "@typescript-eslint/no-restricted-types": ["error", { types: restrictedTypes }],
    },
  },
])
