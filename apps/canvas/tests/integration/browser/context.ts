import { test as base, type BrowserContext, type BrowserContextOptions } from "@playwright/test"

export type OpenContext = (options?: BrowserContextOptions) => Promise<BrowserContext>

export const test = base.extend<{ openContext: OpenContext }>({
  openContext: async ({ browser, baseURL }, use) => {
    const contexts: BrowserContext[] = []

    async function openContext(options?: BrowserContextOptions) {
      const context = await browser.newContext({ baseURL, ...options })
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
