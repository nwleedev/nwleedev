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
    selector: "MemberExpression[property.name='only'][object.name=/^(test|it|describe|e2eTest)$/], MemberExpression[property.name='only'][object.property.name=/^(describe|concurrent|sequential|serial|parallel)$/], MemberExpression[computed=true][property.value='only'][object.name=/^(test|it|describe|e2eTest)$/]",
    message: "Do not leave .only in test files.",
  },
  {
    selector: "CallExpression[callee.property.name=/^(locator|querySelector|querySelectorAll|matches)$/][arguments.0.type='Literal'][arguments.0.value=/(?:^|[\\s>+~,(])(?:[a-zA-Z][a-zA-Z0-9-]*)?\\.[A-Za-z_-]|\\]\\.[A-Za-z_-]/]",
    message: "Do not query elements by internal CSS class selectors; use accessible roles, labels, or visible text.",
  },
  {
    selector: "CallExpression[callee.property.name=/^(locator|querySelector|querySelectorAll|matches)$/] > TemplateLiteral.arguments:first-child > TemplateElement[value.raw=/(?:^|[\\s>+~,(])(?:[a-zA-Z][a-zA-Z0-9-]*)?\\.[A-Za-z_-]|\\]\\.[A-Za-z_-]/]",
    message: "Do not query elements by internal CSS class selectors; use accessible roles, labels, or visible text.",
  },
  {
    selector: "CallExpression[callee.property.name='getElementsByClassName']",
    message: "Do not call getElementsByClassName(); query by accessible roles, labels, or visible text.",
  },
  {
    selector: "CallExpression[callee.property.name='locator'][arguments.0.type='Literal'][arguments.0.value=/(?:^\\.\\.(?:\\/|$)|^xpath=|ancestor::|parent::)/i]",
    message: "Do not traverse parent or XPath locators in tests; query elements directly by accessible semantics.",
  },
  {
    selector: "CallExpression[callee.property.name='locator'] > TemplateLiteral.arguments:first-child > TemplateElement[value.raw=/(?:^\\.\\.(?:\\/|$)|^xpath=|ancestor::|parent::)/i]",
    message: "Do not traverse parent or XPath locators in tests; query elements directly by accessible semantics.",
  },
  {
    selector: "MemberExpression[property.name=/^(parentElement|parentNode)$/], MemberExpression[computed=true][property.value=/^(parentElement|parentNode)$/]",
    message: "Do not traverse parentElement or parentNode in tests.",
  },
  {
    selector: "CallExpression[callee.property.name='closest']",
    message: "Do not call closest() in tests; query target elements directly by accessible semantics.",
  },
  {
    selector: "Identifier[name='readEditorScene'], MemberExpression[computed=true][property.value='readEditorScene']",
    message: "Do not use readEditorScene in tests; assert user-visible behavior instead.",
  },
  {
    selector: "Literal[value=/(?:127\\.0\\.0\\.1|localhost):5173/], TemplateElement[value.raw=/(?:127\\.0\\.0\\.1|localhost):5173/]",
    message: "Do not hardcode 127.0.0.1:5173 or localhost:5173 in tests; use Playwright baseURL.",
  },
  {
    selector: "CallExpression[callee.property.name='getByTestId'], Literal[value=/data-test(id)?/i], TemplateElement[value.raw=/data-test(id)?/i]",
    message: "Do not use getByTestId, data-test, or data-testid in tests; query by accessible roles, labels, or visible text.",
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
            allow: { to: { element: { type: "test-support" } } },
          },
        ],
      }],
      "boundaries/no-unknown-files": "error",
      "boundaries/no-unknown-dependencies": "error",
      "boundaries/no-ignored-dependencies": "error",
      "import/no-cycle": ["error", { ignoreExternal: true }],
      "import/no-self-import": "error",
      "no-restricted-syntax": ["error", ...restrictedTestSyntax],
    },
  },
  {
    files: testConfigFiles,
    extends: [tseslint.configs.recommended],
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: "error",
    },
    settings: {
      "import/resolver": { typescript: { project: testTsconfig } },
    },
    rules: {
      "@typescript-eslint/no-restricted-types": ["error", { types: restrictedTypes }],
    },
  },
])
