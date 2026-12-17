import { rm } from "node:fs/promises"
import {
  test as base,
  webkit,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test"

export type OpenContext = (options?: BrowserContextOptions) => Promise<BrowserContext>

export type RuntimeErrorTracker = {
  errors: string[]
  allowConsoleError: (pattern: RegExp) => void
  allowPageError: (pattern: RegExp) => void
}

const trackerConsolePatterns = new WeakMap<RuntimeErrorTracker, RegExp[]>()
const trackerPagePatterns = new WeakMap<RuntimeErrorTracker, RegExp[]>()
const trackedPages = new WeakSet<Page>()

function attachRuntimeErrorListeners(
  page: Page,
  errors: string[],
  allowedConsolePatterns: RegExp[],
  allowedPagePatterns: RegExp[],
) {
  if (trackedPages.has(page)) return
  trackedPages.add(page)
  page.on("pageerror", (error) => {
    if (allowedPagePatterns.some((pattern) => pattern.test(error.message))) return
    errors.push(`pageerror: ${error.message}`)
  })
  page.on("console", (message) => {
    if (message.type() !== "error") return
    const text = message.text()
    if (allowedConsolePatterns.some((pattern) => pattern.test(text))) return
    errors.push(`console.error: ${text}`)
  })
}

function attachTracker(page: Page, tracker: RuntimeErrorTracker) {
  const allowedConsolePatterns = trackerConsolePatterns.get(tracker) ?? []
  const allowedPagePatterns = trackerPagePatterns.get(tracker) ?? []
  attachRuntimeErrorListeners(page, tracker.errors, allowedConsolePatterns, allowedPagePatterns)
}

export const test = base.extend<{
  openContext: OpenContext
  runtimeErrors: RuntimeErrorTracker
}>({
  runtimeErrors: [
    async ({}, use) => {
      const errors: string[] = []
      const allowedConsolePatterns: RegExp[] = []
      const allowedPagePatterns: RegExp[] = []
      const tracker: RuntimeErrorTracker = {
        errors,
        allowConsoleError: (pattern) => {
          allowedConsolePatterns.push(pattern)
        },
        allowPageError: (pattern) => {
          allowedPagePatterns.push(pattern)
        },
      }
      trackerConsolePatterns.set(tracker, allowedConsolePatterns)
      trackerPagePatterns.set(tracker, allowedPagePatterns)
      try {
        await use(tracker)
      } finally {
        if (errors.length > 0) {
          throw new Error(`Unhandled browser runtime errors:\n${errors.join("\n")}`)
        }
      }
    },
    { auto: true },
  ],
  page: async ({ page, runtimeErrors }, use) => {
    attachTracker(page, runtimeErrors)
    await use(page)
  },
  openContext: async ({ browser, baseURL, locale, timezoneId, runtimeErrors }, use) => {
    const contexts: BrowserContext[] = []

    async function openContext(options?: BrowserContextOptions) {
      const context = await browser.newContext({ baseURL, locale, timezoneId, ...options })
      context.on("page", (createdPage) => {
        attachTracker(createdPage, runtimeErrors)
      })
      contexts.push(context)
      return context
    }

    try {
      await use(openContext)
    } finally {
      await Promise.all(contexts.map((context) => context.close()))
    }
  },
})

export const e2eTest = test.extend({
  context: async ({ browserName, context, baseURL, locale, timezoneId, runtimeErrors }, use, testInfo) => {
    if (browserName !== "webkit") {
      await use(context)
      return
    }

    const profile = testInfo.outputPath("webkit-profile")
    const persistent = await webkit.launchPersistentContext(profile, {
      baseURL,
      acceptDownloads: true,
      locale,
      timezoneId,
    })
    for (const existingPage of persistent.pages()) {
      attachTracker(existingPage, runtimeErrors)
    }
    persistent.on("page", (createdPage) => {
      attachTracker(createdPage, runtimeErrors)
    })
    try {
      await use(persistent)
    } finally {
      try {
        await persistent.close()
      } finally {
        await rm(profile, { recursive: true, force: true })
      }
    }
  },
})

export { expect } from "@playwright/test"
